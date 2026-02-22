/**
 * clarify.ts
 *
 * Generates ranked clarifying questions for vague/conflicting requirements.
 *
 * Design principles:
 * - Questions are SPECIFIC: they reference the project domain and the exact issue
 * - Questions are RANKED by their impact on feasibility (scope, timeline, resources)
 * - Questions are NOT generic ("Can you clarify?" is rejected)
 * - Each question has a rationale explaining why it matters
 */

import { v4 as uuidv4 } from 'uuid';
import { ClarifyingQuestion, QuestionCategory, ProjectPlannerConstraints } from '@/types/index';
import { VAGUE_WORDS } from './parser';

// ---------------------------------------------------------------------------
// Question template types
// ---------------------------------------------------------------------------
interface QuestionTemplate {
    id: string;
    // Conditions under which this question is relevant
    triggerKeywords?: string[]; // fires if any of these appear in description
    triggerFeatures?: string[]; // fires if any of these features were detected
    triggerCondition?: (desc: string, constraints: ProjectPlannerConstraints, features: string[]) => boolean;
    category: QuestionCategory;
    baseImpact: number; // 0–1
    // Generate the actual question text (contextualized, not generic)
    generateText: (desc: string, features: string[]) => string;
    rationale: string;
    affectedAreas: string[];
}

// ---------------------------------------------------------------------------
// Question template library
// ---------------------------------------------------------------------------
const QUESTION_TEMPLATES: QuestionTemplate[] = [
    // --- Scope & Timeline ---
    {
        id: 'q-deadline-specificity',
        triggerCondition: (_, c) => !c.deadline,
        category: 'timeline',
        baseImpact: 0.95,
        generateText: () =>
            'What is the specific deadline for this project? A "launch in 2 weeks" constraint has a very different engineering plan than "launch in 3 months."',
        rationale: 'Without a deadline, feasibility cannot be computed and task prioritization is arbitrary.',
        affectedAreas: ['feasibility', 'task prioritization', 'MVP scoping'],
    },
    {
        id: 'q-mvp-definition',
        triggerKeywords: ['launch', 'ship', 'release', 'go live', 'production', 'deadline'],
        category: 'scope',
        baseImpact: 0.9,
        generateText: () =>
            'What constitutes a "launched" product for this deadline? Specifically: which features must work on day one, and which can be deferred to a v1.1?',
        rationale: 'MVP vs full-scope is the most impactful scoping decision. Without it, the team will optimize for completeness over delivery.',
        affectedAreas: ['scope', 'timeline', 'feature prioritization'],
    },
    {
        id: 'q-team-size',
        triggerCondition: (_, c) => !c.teamSize,
        category: 'resources',
        baseImpact: 0.9,
        generateText: () =>
            'How many engineers will work on this? A solo developer building an e-commerce platform has a fundamentally different plan than a team of 4.',
        rationale: 'Team size is the primary lever on capacity. Without it, effort estimates are meaningless.',
        affectedAreas: ['feasibility', 'parallel execution', 'critical path'],
    },

    // --- Technical decisions ---
    {
        id: 'q-tech-stack',
        triggerKeywords: ['build', 'create', 'develop', 'make'],
        category: 'technical',
        baseImpact: 0.7,
        generateText: () =>
            'Is the technology stack decided? Specifically: frontend framework (React/Vue/Next.js?), database (MongoDB/PostgreSQL?), and hosting (Render/AWS/Vercel?). Each choice changes the task list significantly.',
        rationale: 'Stack changes cascade into different tasks, dependencies, and team skill requirements.',
        affectedAreas: ['setup', 'infrastructure', 'deployment', 'task estimates'],
    },
    {
        id: 'q-auth-providers',
        triggerFeatures: ['auth'],
        category: 'technical',
        baseImpact: 0.75,
        generateText: () =>
            'For user authentication: is email + password sufficient, or are OAuth providers required (Google, GitHub, Apple)? OAuth adds 4–6 hours per provider.',
        rationale: 'OAuth implementation is 3–5x more work than email/password. This decision directly affects the auth task estimate.',
        affectedAreas: ['auth', 'estimates', 'user model'],
    },
    {
        id: 'q-payment-provider',
        triggerFeatures: ['payments'],
        category: 'technical',
        baseImpact: 0.8,
        generateText: () =>
            'Which payment gateway will be used (Stripe, Razorpay, PayPal)? And will you need subscriptions/recurring billing, one-time payments, or both? Each combination has different webhook complexity.',
        rationale: 'Payment integration time varies 2–3x based on provider APIs and billing model complexity.',
        affectedAreas: ['payments', 'order model', 'estimates'],
    },

    // --- Performance & Scalability (vague words) ---
    {
        id: 'q-performance-criteria',
        triggerKeywords: ['fast', 'quick', 'performance', 'speed', 'slow', 'snappy'],
        category: 'quality',
        baseImpact: 0.65,
        generateText: (desc) =>
            `"Fast" appears in the description ("${extractSentenceContaining(desc, ['fast', 'quick', 'snappy', 'speed'])}"). What does fast mean here? Specific acceptable targets: page load < X seconds? API response < Y ms? Concurrent users > Z?`,
        rationale: 'Without measurable performance targets, there is no way to know when performance is "good enough" — leading to over-engineering or under-engineering.',
        affectedAreas: ['infrastructure', 'backend', 'database indexes', 'caching'],
    },
    {
        id: 'q-scale-expectations',
        triggerKeywords: ['scalable', 'scale', 'grow', 'millions', 'thousands', 'users'],
        category: 'technical',
        baseImpact: 0.7,
        generateText: () =>
            'What is the expected user volume at launch, and at 6 months? "Scalable" means different architectures for 100 vs 100,000 users.',
        rationale: 'Premature scaling is expensive. Under-engineering for real scale is a rewrite. The answer determines whether simple hosting or distributed infrastructure is needed.',
        affectedAreas: ['infrastructure', 'database', 'caching', 'deployment'],
    },

    // --- Design & UX ---
    {
        id: 'q-design-assets',
        triggerKeywords: ['premium', 'beautiful', 'stunning', 'design', 'ui', 'look', 'feel', 'aesthetic'],
        category: 'ux',
        baseImpact: 0.6,
        generateText: (desc) =>
            `You mentioned "${extractSentenceContaining(desc, ['premium', 'beautiful', 'stunning', 'look', 'design', 'feel'])}". Do you have: (a) a Figma design or wireframes, (b) a style guide or brand colors, or (c) a reference site to match? Without these, "premium" must be interpreted subjectively.`,
        rationale: 'Visual polish without design assets requires engineers to make aesthetic decisions — this leads to rework cycles.',
        affectedAreas: ['frontend', 'design', 'estimates'],
    },
    {
        id: 'q-mobile-scope',
        triggerFeatures: ['mobileFirst'],
        category: 'technical',
        baseImpact: 0.65,
        generateText: () =>
            'Is "mobile" a responsive web app (works in mobile browser) or a native iOS/Android app? These are entirely different stacks. If web: what minimum viewport width should be supported?',
        rationale: 'Native mobile vs responsive web is a multi-week difference in scope. This assumption must be made explicit.',
        affectedAreas: ['frontend', 'mobileFirst', 'estimates', 'devops'],
    },

    // --- Security & Compliance ---
    {
        id: 'q-data-security',
        triggerFeatures: ['auth', 'payments', 'userModel'],
        category: 'technical',
        baseImpact: 0.7,
        generateText: () =>
            'Are there data privacy regulations that apply (GDPR, HIPAA, PCI-DSS)? Compliance adds significant engineering work: audit logs, data deletion flows, encryption at rest, and legal review.',
        rationale: 'Compliance is not incremental — it must be designed in from the start. Retrofitting GDPR is expensive.',
        affectedAreas: ['auth', 'database', 'devops', 'legal'],
    },
    {
        id: 'q-admin-scope',
        triggerFeatures: ['admin'],
        category: 'scope',
        baseImpact: 0.65,
        generateText: () =>
            'What does the admin panel need to do specifically? "Admin dashboard" can mean anything from "view user list" (2h) to "full CMS with role management and analytics" (40h+). Please list the 3 most critical admin actions.',
        rationale: 'Admin scope is one of the most frequently underestimated parts of a project.',
        affectedAreas: ['admin', 'auth', 'estimates'],
    },

    // --- Testing & Quality ---
    {
        id: 'q-test-requirements',
        triggerFeatures: ['testing'],
        category: 'quality',
        baseImpact: 0.5,
        generateText: () =>
            'What is the minimum acceptable test coverage, and for which layers? Example: "80% unit test coverage on business logic, integration tests on all API endpoints, no e2e required." This determines 10–30% of total engineering time.',
        rationale: 'Testing scope directly affects delivery time. Undefined testing requirements lead to either over-testing (slow) or zero tests (fragile).',
        affectedAreas: ['testing', 'estimates', 'deployment'],
    },

    // --- Integration ---
    {
        id: 'q-third-party-apis',
        triggerKeywords: ['integrate', 'third-party', 'external', 'api', 'webhook', 'connect'],
        category: 'technical',
        baseImpact: 0.6,
        generateText: () =>
            'Which third-party services require integration (beyond payment and email)? Each external API integration adds: API key management, error handling, retry logic, and potentially a sandbox/production environment distinction.',
        rationale: 'External integrations are unpredictable — APIs change, rate limits exist, sandbox behavior differs from production.',
        affectedAreas: ['integration', 'estimates', 'devops'],
    },

    // --- Vague catch-all for extremely sparse descriptions ---
    {
        id: 'q-feature-list',
        triggerCondition: (desc) => desc.split(/\s+/).length < 15,
        category: 'scope',
        baseImpact: 0.95,
        generateText: () =>
            "The description is very brief. Please list the 5 features a user must be able to do on day one. Format: 'As a [user], I can [action] so that [goal].' This is the minimum input for a meaningful task decomposition.",
        rationale: 'Without at least a minimal feature list, all generated tasks are speculative and unreliable.',
        affectedAreas: ['scope', 'all features'],
    },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate ranked clarifying questions for a project description.
 * Questions are triggered by keywords, features, and structural conditions.
 */
export function generateClarifyingQuestions(
    description: string,
    constraints: ProjectPlannerConstraints,
    detectedFeatures: string[],
    overallAmbiguityScore: number
): ClarifyingQuestion[] {
    const lower = description.toLowerCase();
    const questions: ClarifyingQuestion[] = [];
    const firedIds = new Set<string>();

    for (const template of QUESTION_TEMPLATES) {
        if (firedIds.has(template.id)) continue;

        let triggered = false;

        // Check keyword triggers
        if (template.triggerKeywords) {
            triggered = template.triggerKeywords.some((kw) => lower.includes(kw.toLowerCase()));
        }

        // Check feature triggers
        if (!triggered && template.triggerFeatures) {
            triggered = template.triggerFeatures.some((f) => detectedFeatures.includes(f));
        }

        // Check condition trigger
        if (!triggered && template.triggerCondition) {
            triggered = template.triggerCondition(description, constraints, detectedFeatures);
        }

        if (!triggered) continue;

        // Compute final impact score: base score adjusted by overall ambiguity
        // More ambiguous overall → questions are more impactful
        const ambiguityBoost = (1 - overallAmbiguityScore) * 0.2;
        const impactScore = Math.min(0.99, parseFloat((template.baseImpact + ambiguityBoost).toFixed(2)));

        questions.push({
            id: `q-${uuidv4().slice(0, 8)}`,
            text: template.generateText(description, detectedFeatures),
            category: template.category,
            impactScore,
            rationale: template.rationale,
            affectedAreas: template.affectedAreas,
        });

        firedIds.add(template.id);
    }

    // Also generate questions for every vague word found in description
    const vagueWordsFound = [...new Set(
        lower.split(/\s+/)
            .map((w) => w.replace(/[^a-z-]/g, ''))
            .filter((w) => VAGUE_WORDS.has(w))
    )];

    for (const vagueWord of vagueWordsFound.slice(0, 3)) { // cap at 3 vague-word questions
        const sentence = extractSentenceContaining(description, [vagueWord]);
        if (!sentence) continue;

        questions.push({
            id: `q-${uuidv4().slice(0, 8)}`,
            text: generateVagueWordQuestion(vagueWord, sentence),
            category: 'quality',
            impactScore: 0.45,
            rationale: `"${vagueWord}" is a subjective term that engineers will interpret differently. Without a measurable definition, this becomes a source of rework.`,
            affectedAreas: ['scope', 'acceptance criteria'],
        });
    }

    // Sort by impactScore descending (most impactful first)
    return questions
        .sort((a, b) => b.impactScore - a.impactScore)
        .slice(0, 15); // cap at 15 questions
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract the first sentence from the description that contains any of the given keywords.
 */
function extractSentenceContaining(description: string, keywords: string[]): string {
    const sentences = description.split(/[.!?]+/).map((s) => s.trim());
    for (const sentence of sentences) {
        const lower = sentence.toLowerCase();
        if (keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
            return sentence.slice(0, 100); // truncate for readability
        }
    }
    return '';
}

/**
 * Generate a specific (not generic) question for a vague adjective found in the text.
 */
function generateVagueWordQuestion(vagueWord: string, sentenceContext: string): string {
    const VAGUE_QUESTION_MAP: Record<string, string> = {
        fast: `In the context of "${sentenceContext}", what does "fast" mean? For example: API responses < 200ms? Page load < 2s on a mobile 4G connection? Please provide a specific number.`,
        premium: `You used "premium" — what does that look like concretely? Is it: high-quality imagery, a specific font, animations, or a visual reference site to match?`,
        simple: `"Simple" to a developer might mean minimal features; to a designer it might mean clean visual hierarchy. Which do you mean? Should we minimize features, or minimize visual complexity?`,
        clean: `"Clean" is subjective. Do you mean: no clutter (minimal components), clean code (architecture), or a specific visual aesthetic? Please provide an example of a "clean" site you admire.`,
        modern: `What does "modern" mean here — specific UI patterns (flat design, glassmorphism, dark mode), a technology choice, or does it mean "not legacy/outdated"?`,
        intuitive: `"Intuitive" means different things for different users. Who is the primary user, and what experience level do they have with similar products? This determines whether intuitive means "zero onboarding" or "standard conventions."`,
        robust: `"Robust" implies error handling and resilience. What failure scenarios are in scope? (e.g., payment failures, network timeouts, database downtime) What is the acceptable downtime target?`,
        scalable: `"Scalable" spans a wide range. What user volume must this support at launch? At 6 months? At peak traffic season? Each order of magnitude changes the architecture.`,
        pop: `"Pop" is highly subjective. Can you point to a website or app whose visual impact you want to match? Alternatively: does "pop" refer to color vibrancy, motion/animation, or visual contrast?`,
        seamless: `"Seamless" typically refers to reducing friction in a specific user flow. Which flow specifically? Checkout? Onboarding? Uploading a file? Reducing friction in one flow may add it to another.`,
    };

    return (
        VAGUE_QUESTION_MAP[vagueWord] ??
        `You used "${vagueWord}" in: "${sentenceContext}". This is subjective — can you provide a specific, measurable definition or a reference example?`
    );
}
