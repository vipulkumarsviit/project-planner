/**
 * ambiguity.ts
 *
 * Scores the clarity of requirements on a 0–1 scale.
 * Attaches per-task ambiguity flags explaining what is unclear and why.
 *
 * Scoring heuristic:
 *   - Start at 0.8 (optimistic baseline)
 *   - Penalize for vague adjectives, missing measurables
 *   - Boost for measurable constraints (numbers + units)
 *   - Result clamped to [0.05, 0.95]
 */

import { Task, AmbiguityFlag } from '@/types/index';
import { VAGUE_WORDS } from './parser';

// ---------------------------------------------------------------------------
// Measurable pattern: any number + unit → increases clarity
// ---------------------------------------------------------------------------
const MEASURABLE_PATTERN = /\b\d+(\.\d+)?\s*(ms|s|seconds?|minutes?|hours?|days?|weeks?|months?|%|users?|requests?|rpm|rps|gb|mb|kb|px|rem|endpoints?)\b/gi;

// Vague superlatives that are especially harmful to clarity
const HIGH_SEVERITY_VAGUE = new Set([
    'world-class', 'state-of-the-art', 'cutting-edge', 'best', 'top-notch',
    'amazing', 'stunning', 'awesome',
]);

// Category-specific ambiguity flag messages
const CATEGORY_FLAGS: Record<string, string[]> = {
    setup: [
        'Project structure is not specified — monolith or microservices?',
        'Technology stack choices are unclear (e.g. CSS-in-JS vs plain CSS, ORM vs raw driver)',
    ],
    backend: [
        'API versioning strategy is not defined',
        'Authentication requirement for this endpoint is not specified',
        'Expected response time / SLA is not mentioned',
    ],
    frontend: [
        'No design system or visual specification provided',
        'Target browsers and minimum viewport sizes are unspecified',
        'Accessibility requirements (WCAG level) are not defined',
    ],
    database: [
        'Data volume and growth rate are not estimated',
        'Backup, retention, and GDPR/compliance requirements are unspecified',
        'Sharding or replication requirements are not defined',
    ],
    auth: [
        'OAuth providers are not specified (Google? GitHub? Facebook?)',
        'MFA/2FA requirement is unclear',
        'Session duration and refresh token policy are not stated',
    ],
    integration: [
        'Third-party service credentials and sandbox/production environments not specified',
        'Fallback behavior when external service is unavailable is not defined',
        'Rate limits and retry policy are not addressed',
    ],
    testing: [
        'Coverage targets are not defined',
        'Testing environments (CI, staging, prod parity) are not specified',
    ],
    devops: [
        'Scaling and traffic requirements are not defined',
        'Monitoring and alerting thresholds are not specified',
        'Rollback strategy is not addressed',
    ],
    design: [
        'No wireframes, mockups, or design system provided',
        '"Premium" or "beautiful" are subjective without a visual reference',
    ],
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Score the ambiguity of a free-text requirement phrase.
 * Returns 0–1 where 0 = completely vague, 1 = fully measurable.
 */
export function scoreAmbiguity(text: string): number {
    if (!text || text.trim().length === 0) return 0.1; // empty = maximally ambiguous

    let score = 0.7; // reasonable baseline

    const lower = text.toLowerCase();
    const words = lower.split(/\s+/);

    // Penalty per vague word
    for (const word of words) {
        const clean = word.replace(/[^a-z-]/g, '');
        if (HIGH_SEVERITY_VAGUE.has(clean)) {
            score -= 0.25; // very harsh for superlatives
        } else if (VAGUE_WORDS.has(clean)) {
            score -= 0.12;
        }
    }

    // Boost for measurable constraints
    const measurableMatches = text.match(MEASURABLE_PATTERN) ?? [];
    score += measurableMatches.length * 0.15;

    // Penalty for very short descriptions (< 10 words → likely underspecified)
    if (words.length < 5) score -= 0.15;

    // Boost for specific technology mentions (implies someone has thought it through)
    if (/\b(stripe|jwt|bcrypt|redis|postgres|mongodb|s3|cloudinary|sendgrid|twilio)\b/.test(lower)) {
        score += 0.1;
    }

    // Penalty for question marks in description (user is unsure themselves)
    if (text.includes('?')) score -= 0.2;

    // Clamp to [0.05, 0.95] — never fully certain or fully ambiguous
    return Math.max(0.05, Math.min(0.95, parseFloat(score.toFixed(2))));
}

/**
 * Compute the overall ambiguity score for an entire description.
 * Averages phrase-level scores with a penalty for low word count.
 */
export function scoreOverallAmbiguity(description: string): number {
    if (!description || description.trim().length < 10) return 0.05;

    const sentences = description
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 3);

    if (sentences.length === 0) return scoreAmbiguity(description);

    const scores = sentences.map(scoreAmbiguity);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;

    // Extra penalty if the entire description is very short (< 20 words)
    const wordCount = description.split(/\s+/).length;
    const brevityPenalty = wordCount < 20 ? 0.15 : 0;

    return Math.max(0.05, Math.min(0.95, parseFloat((mean - brevityPenalty).toFixed(2))));
}

/**
 * Attach ambiguity flags to a list of tasks.
 * Each task gets flags explaining what specifically is unclear about it.
 */
export function attachAmbiguityFlags(tasks: Task[], originalDescription: string): Task[] {
    const lower = originalDescription.toLowerCase();

    // Detect vague adjectives present in the original description
    const vagueWordsFound: string[] = [];
    for (const word of lower.split(/\s+/)) {
        const clean = word.replace(/[^a-z-]/g, '');
        if (VAGUE_WORDS.has(clean)) vagueWordsFound.push(clean);
    }

    return tasks.map((task) => {
        const flags: AmbiguityFlag[] = [];
        const taskLower = task.title.toLowerCase() + ' ' + task.description.toLowerCase();

        // Flag 1: vague adjectives from description that touch this task's domain
        for (const vague of vagueWordsFound) {
            if (isVagueWordRelevantToTask(vague, task.category)) {
                const severity = HIGH_SEVERITY_VAGUE.has(vague) ? 'high' : 'medium';
                flags.push({
                    field: 'description',
                    reason: `Vague term "${vague}" in requirements affects this task — no measurable definition provided.`,
                    severity,
                });
                break; // one vague-word flag per task is enough
            }
        }

        // Flag 2: category-specific structural gaps
        const categoryFlagMessages = CATEGORY_FLAGS[task.category] ?? [];
        if (categoryFlagMessages.length > 0) {
            // Only add if description is genuinely sparse (< 2 measurable constraints)
            const measurableInDesc = (originalDescription.match(MEASURABLE_PATTERN) ?? []).length;
            if (measurableInDesc < 2) {
                flags.push({
                    field: 'category',
                    reason: categoryFlagMessages[0], // most impactful first
                    severity: 'medium',
                });
            }
        }

        // Flag 3: missing time estimate signal
        if (task.estimatedHours > 6 && !hasTimeContext(originalDescription)) {
            flags.push({
                field: 'estimatedHours',
                reason: `Complex task estimated at ${task.estimatedHours}h — no timeline constraint specified to validate this estimate.`,
                severity: 'low',
            });
        }

        // Flag 4: inferred / implicit task (not explicitly mentioned)
        if (isInferredTask(task, originalDescription)) {
            flags.push({
                field: 'title',
                reason: 'This task was inferred from hidden dependencies — it was not explicitly mentioned in the requirements.',
                severity: 'low',
            });
        }

        return { ...task, ambiguityFlags: flags };
    });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Determine whether a vague word is relevant to a specific task category.
 * This avoids flagging "fast" on a database migration task when the vague
 * word clearly referred to frontend load time.
 */
function isVagueWordRelevantToTask(vagueWord: string, category: string): boolean {
    const RELEVANCE: Record<string, string[]> = {
        fast: ['backend', 'frontend', 'database', 'integration', 'infrastructure'],
        premium: ['frontend', 'design'],
        simple: ['frontend', 'backend', 'setup'],
        clean: ['frontend', 'design', 'backend'],
        modern: ['frontend', 'design'],
        intuitive: ['frontend', 'design', 'ux'],
        scalable: ['backend', 'database', 'infrastructure', 'devops'],
        robust: ['backend', 'infrastructure', 'testing'],
        'user-friendly': ['frontend', 'design'],
        beautiful: ['frontend', 'design'],
        stunning: ['frontend', 'design'],
        nice: ['frontend', 'design'],
        pop: ['frontend', 'design'],
        seamless: ['frontend', 'integration'],
        powerful: ['backend', 'frontend'],
        advanced: ['backend', 'frontend', 'integration'],
    };

    const relevant = RELEVANCE[vagueWord];
    if (!relevant) return true; // unknown vague word → assume broadly relevant
    return relevant.includes(category);
}

function hasTimeContext(description: string): boolean {
    return /\b\d+\s*(hour|day|week|month|sprint)\b/i.test(description);
}

/**
 * A task is "inferred" if none of its key title words appear in the description.
 * This is a heuristic — imperfect by design. We flag it, not fail.
 */
function isInferredTask(task: Task, description: string): boolean {
    const lower = description.toLowerCase();
    // Extract significant words from task title (skip stop words)
    const stopWords = new Set(['implement', 'build', 'create', 'set', 'up', 'and', 'for', 'the', 'a', 'an', 'with', 'of']);
    const titleWords = task.title
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3 && !stopWords.has(w));

    if (titleWords.length === 0) return false;

    // If NONE of the significant words appear in the description, it's inferred
    return !titleWords.some((w) => lower.includes(w));
}
