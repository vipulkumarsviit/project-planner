/**
 * contradiction.ts
 *
 * Detects conflicting requirements and returns structured Conflict objects.
 *
 * Each rule specifies:
 *   - Two trigger keyword sets (if BOTH match → conflict exists)
 *   - The conflict type
 *   - A human-readable explanation of WHY it's a conflict
 *   - A pragmatic engineering compromise suggestion
 *
 * Note: contradictions are not necessarily bugs in requirements — they are
 * common real-world tensions that need explicit resolution. We surface
 * them so engineers can make informed decisions rather than silent trade-offs.
 */

import { Conflict, ConflictType } from '@/types/index';

// ---------------------------------------------------------------------------
// Contradiction rule table
// ---------------------------------------------------------------------------
interface ContradictionRule {
    id: string;
    type: ConflictType;
    // Both sideA AND sideB must trigger for the contradiction to fire
    sideA: { keywords: string[]; label: string };
    sideB: { keywords: string[]; label: string };
    description: string; // why it's a conflict
    suggestion: string;  // pragmatic compromise
    // Features (from feature list) that this conflict might touch
    affectedFeatureGroups: string[][];
}

const CONTRADICTION_RULES: ContradictionRule[] = [
    // --- Iron Triangle ---
    {
        id: 'iron-triangle-fast-premium',
        type: 'iron-triangle',
        sideA: {
            keywords: ['fast', 'quick', 'quickly', 'asap', 'rush', 'immediately', '2 weeks', '1 week', 'few days', '3 days'],
            label: 'Fast delivery',
        },
        sideB: {
            keywords: ['premium', 'high quality', 'world-class', 'best', 'stunning', 'state-of-the-art', 'cutting-edge', 'top-notch'],
            label: 'Premium quality',
        },
        description:
            'Fast delivery and premium quality are mutually constraining without a large team or increased budget. ' +
            'The Iron Triangle: Fast + Quality + Cheap — pick two. At current constraints you can achieve two of three.',
        suggestion:
            'Define a two-phase plan: MVP (functional, not polished) in Phase 1 to hit the deadline, then a polish sprint in Phase 2. ' +
            'Lock the MVP feature scope ruthlessly — premium UX is not an MVP concern.',
        affectedFeatureGroups: [['frontend', 'design'], ['mobileFirst']],
    },
    {
        id: 'iron-triangle-fast-budget',
        type: 'iron-triangle',
        sideA: {
            keywords: ['fast', 'quick', 'asap', '2 weeks', '1 week', 'few days', '3 days', 'immediately'],
            label: 'Fast delivery',
        },
        sideB: {
            keywords: ['tight budget', 'budget is tight', 'low budget', 'cheap', 'low cost', 'minimal cost', 'shoestring'],
            label: 'Tight budget',
        },
        description:
            '"Fast + cheap" is achievable only by cutting scope. Without more people or time, ' +
            'the number of features must decrease proportionally.',
        suggestion:
            'Prioritize features by business value. Cut the bottom 30%. Use open-source tooling and hosted services (Render, Supabase) ' +
            'instead of custom infrastructure to reduce engineering time.',
        affectedFeatureGroups: [['deployment', 'devops'], ['testing']],
    },
    {
        id: 'iron-triangle-quality-budget',
        type: 'iron-triangle',
        sideA: {
            keywords: ['premium', 'high quality', 'robust', 'scalable', 'well-tested', 'production-ready'],
            label: 'High quality / robustness',
        },
        sideB: {
            keywords: ['tight budget', 'budget is tight', 'low budget', 'cheap', 'minimal cost'],
            label: 'Tight budget',
        },
        description:
            'Quality (robustness, testing, scalability) requires engineering time which costs money. ' +
            'A tight budget directly limits the engineering hours available for quality work.',
        suggestion:
            'Choose a minimum acceptable quality floor: e.g. "covers core flows with integration tests, no unit tests on utilities." ' +
            'Document what is NOT production-ready to set expectations.',
        affectedFeatureGroups: [['testing'], ['deployment']],
    },

    // --- Simplicity vs Premium ---
    {
        id: 'simplicity-vs-premium',
        type: 'simplicity-vs-premium',
        sideA: {
            keywords: ['simple', 'minimal', 'basic', 'straightforward', 'plain', 'keep it simple', 'lightweight', 'lean'],
            label: 'Simple / minimal',
        },
        sideB: {
            keywords: ['premium', 'luxury', 'beautiful', 'stunning', 'high-end', 'world-class', 'looks amazing', 'looks great', 'look premium', 'pop'],
            label: 'Premium / polished appearance',
        },
        description:
            '"Simple" in engineering usually means fewer components, less polish, faster delivery. ' +
            '"Premium" implies visual complexity, micro-animations, design system investment, and UX review cycles. ' +
            'These are not inherently incompatible but they require different priorities: simple code can produce premium UX, ' +
            'but it requires intentional design — not an afterthought.',
        suggestion:
            'Resolve by defining "simple" as architectural simplicity (not visual). Use good typography (a premium Google Font), ' +
            'a consistent color palette (3 colors), and generous whitespace. Premium perception does not require feature complexity.',
        affectedFeatureGroups: [['frontend', 'design'], ['mobileFirst']],
    },

    // --- Mobile-first vs Desktop-heavy features ---
    {
        id: 'mobile-vs-desktop-heavy',
        type: 'mobile-vs-desktop',
        sideA: {
            keywords: ['mobile-first', 'mobile first', 'mobile friendly', 'mobile app', 'responsive', 'ios', 'android'],
            label: 'Mobile-first',
        },
        sideB: {
            keywords: ['admin panel', 'admin dashboard', 'analytics dashboard', 'data table', 'export csv', 'charts', 'reporting', 'dashboard'],
            label: 'Desktop-heavy admin/analytics features',
        },
        description:
            'Admin dashboards and data-heavy analytics UIs are notoriously difficult to adapt for mobile without a complete redesign. ' +
            'Mobile-first development means starting with the mobile layout — but complex data grids, charts, and tables ' +
            'do not compress to small screens without significant additional engineering.',
        suggestion:
            'Decouple: build the customer-facing product mobile-first. Make the admin/analytics interface desktop-only ' +
            'with a visible "desktop required" notice on mobile. This is a common, acceptable engineering decision.',
        affectedFeatureGroups: [['admin', 'analytics'], ['mobileFirst']],
    },
    {
        id: 'mobile-vs-feature-complexity',
        type: 'mobile-vs-desktop',
        sideA: {
            keywords: ['mobile-first', 'mobile first', 'mobile friendly', 'ios', 'android'],
            label: 'Mobile-first requirement',
        },
        sideB: {
            keywords: ['file upload', 'drag and drop', 'rich text editor', 'webrtc', 'video call', 'desktop notification', 'drag-and-drop'],
            label: 'Desktop-native feature patterns',
        },
        description:
            'Drag-and-drop, rich text editors, desktop notifications, and WebRTC are significantly harder to implement on mobile ' +
            'and often require separate mobile-specific implementations.',
        suggestion:
            'Provide a simplified mobile UX for complex interactions: e.g. tap-to-upload instead of drag-drop, ' +
            'a plain textarea instead of a rich text editor. Flag as two separate tasks (desktop + mobile variant).',
        affectedFeatureGroups: [['fileUpload', 'chat'], ['mobileFirst']],
    },

    // --- Scope vs Timeline ---
    {
        id: 'scope-timeline',
        type: 'timeline-scope',
        sideA: {
            keywords: [
                'full e-commerce', 'netflix clone', 'youtube clone', 'social network', 'full platform',
                'everything', 'complete', 'full stack', 'full-featured',
            ],
            label: 'Large / ambitious scope',
        },
        sideB: {
            keywords: ['2 weeks', '1 week', '3 days', '48 hours', '24 hours', 'weekend', 'asap', 'overnight'],
            label: 'Very short timeline',
        },
        description:
            'Full-featured platform ("Netflix clone", "complete e-commerce") requires months of engineering time. ' +
            'A timeline measured in days is fundamentally incompatible with this scope.',
        suggestion:
            'Scope down to a single core user journey: "A user can browse products, add one to cart, and pay." ' +
            'Everything else is v2. Ship a walking skeleton first.',
        affectedFeatureGroups: [[], []],
    },

    // --- Real-time vs Low Budget ---
    {
        id: 'realtime-low-budget',
        type: 'budget-scope',
        sideA: {
            keywords: ['real-time', 'realtime', 'live', 'websocket', 'socket.io', 'instant', 'live chat', 'live updates'],
            label: 'Real-time functionality',
        },
        sideB: {
            keywords: ['tight budget', 'budget is tight', 'low budget', 'cheap', 'minimal cost', 'simple hosting'],
            label: 'Tight budget / simple hosting',
        },
        description:
            'Real-time features (WebSockets, SSE) require persistent server connections, which conflict with serverless/simple hosting ' +
            'models that are common in budget setups. These features also increase infrastructure cost and engineering complexity.',
        suggestion:
            'Consider long-polling or periodic polling as a cheaper real-time approximation. ' +
            'Or use a managed real-time service (Pusher, Ably) with a generous free tier to avoid infrastructure complexity.',
        affectedFeatureGroups: [['chat'], ['deployment']],
    },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Detect contradictions in the project description and feature list.
 * Returns a list of Conflict objects with human-readable explanations.
 */
export function detectContradictions(
    description: string,
    detectedFeatures: string[]
): Conflict[] {
    const lower = description.toLowerCase();
    const conflicts: Conflict[] = [];
    const firedRuleIds = new Set<string>(); // avoid duplicate conflicts

    for (const rule of CONTRADICTION_RULES) {
        if (firedRuleIds.has(rule.id)) continue;

        const sideAHit = rule.sideA.keywords.some((kw) => lower.includes(kw.toLowerCase()));
        const sideBHit = rule.sideB.keywords.some((kw) => lower.includes(kw.toLowerCase()));

        if (!sideAHit || !sideBHit) continue;

        // Determine which features from both sides are actually present
        const affectedFeatures: string[] = [];
        for (const group of rule.affectedFeatureGroups) {
            for (const f of group) {
                if (detectedFeatures.includes(f)) affectedFeatures.push(f);
            }
        }

        conflicts.push({
            type: rule.type,
            description: `"${rule.sideA.label}" conflicts with "${rule.sideB.label}": ${rule.description}`,
            suggestion: rule.suggestion,
            affectedFeatures: [...new Set(affectedFeatures)],
        });

        firedRuleIds.add(rule.id);
    }

    return conflicts;
}

/**
 * Generate a brief one-line conflict summary for warnings.
 * Used in the warnings array when conflicts exist.
 */
export function summarizeConflicts(conflicts: Conflict[]): string[] {
    return conflicts.map((c) => {
        const typeLabel: Record<string, string> = {
            'iron-triangle': '⚠️ Iron Triangle conflict',
            'budget-scope': '⚠️ Budget-scope tension',
            'simplicity-vs-premium': '⚠️ Simplicity vs. premium conflict',
            'mobile-vs-desktop': '⚠️ Mobile-first vs. desktop-features conflict',
            'timeline-scope': '⚠️ Timeline-scope mismatch',
            'dependency-cycle': '🔴 Dependency cycle detected',
            contradiction: '⚠️ Contradictory requirements',
        };
        const label = typeLabel[c.type] ?? '⚠️ Conflict';
        return `${label}: ${c.description.substring(0, 120)}...`;
    });
}
