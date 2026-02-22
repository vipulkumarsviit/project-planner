/**
 * parser.ts
 *
 * Responsible for:
 * 1. Normalizing raw free-text input
 * 2. Tokenizing into meaningful terms
 * 3. Detecting feature group keywords
 * 4. Extracting inline constraints from prose ("2 weeks", "team of 3")
 *
 * No inference happens here. Pure signal extraction.
 */

import { ProjectPlannerConstraints, ParsedInput } from '@/types/index';

// ---------------------------------------------------------------------------
// Feature keyword dictionary
// Maps feature group name → list of trigger keywords/phrases
// ---------------------------------------------------------------------------
const FEATURE_KEYWORD_MAP: Record<string, string[]> = {
    auth: [
        'auth', 'authentication', 'login', 'logout', 'register', 'signup',
        'sign-up', 'sign up', 'password', 'jwt', 'oauth', 'session', 'token',
        'credentials', 'user account', 'user auth', 'forgot password', 'reset password',
    ],
    userModel: [
        'user model', 'user profile', 'user management', 'account settings',
        'profile page', 'user data', 'user schema', 'users collection',
    ],
    database: [
        'database', 'db', 'mongodb', 'postgres', 'mysql', 'schema', 'data model',
        'models', 'migrations', 'data store', 'persistence', 'storage',
    ],
    payments: [
        'payment', 'payments', 'stripe', 'checkout', 'billing', 'subscription',
        'invoice', 'order payment', 'pay', 'purchase', 'transaction', 'credit card',
        'paypal', 'razorpay',
    ],
    productCatalog: [
        'product', 'products', 'catalog', 'catalogue', 'inventory', 'listings',
        'items', 'sku', 'merchandise', 'product list', 'product page',
    ],
    shoppingCart: [
        'cart', 'shopping cart', 'basket', 'add to cart', 'wishlist', 'checkout flow',
    ],
    orderHistory: [
        'order history', 'orders', 'order tracking', 'order management',
        'past orders', 'order status', 'purchase history',
    ],
    notifications: [
        'notification', 'notifications', 'email', 'sms', 'push notification',
        'alert', 'reminder', 'webhook',
    ],
    search: [
        'search', 'filter', 'sort', 'search bar', 'full-text search', 'fuzzy search',
        'elasticsearch', 'search functionality',
    ],
    admin: [
        'admin', 'administration', 'dashboard', 'admin panel', 'cms', 'backoffice',
        'management panel', 'admin interface',
    ],
    api: [
        'api', 'rest api', 'restful', 'endpoints', 'graphql', 'swagger',
        'api documentation', 'openapi',
    ],
    frontend: [
        'frontend', 'ui', 'interface', 'react', 'vue', 'angular', 'web app',
        'single page', 'spa', 'landing page', 'pages',
    ],
    mobileFirst: [
        'mobile', 'mobile-first', 'responsive', 'ios', 'android', 'app', 'pwa',
        'progressive web app',
    ],
    desktopHeavy: [
        'desktop', 'desktop app', 'electron', 'dashboard', 'analytics', 'admin panel',
        'data table', 'grid', 'charts', 'reporting', 'export csv',
    ],
    testing: [
        'test', 'tests', 'testing', 'unit test', 'integration test', 'e2e', 'jest',
        'cypress', 'playwright', 'tdd', 'bdd', 'qa',
    ],
    deployment: [
        'deploy', 'deployment', 'ci/cd', 'docker', 'kubernetes', 'aws', 'gcp',
        'azure', 'heroku', 'vercel', 'netlify', 'railway', 'render',
    ],
    analytics: [
        'analytics', 'tracking', 'metrics', 'reporting', 'dashboard', 'insights',
        'google analytics', 'mixpanel',
    ],
    fileUpload: [
        'upload', 'file upload', 'image upload', 'media', 's3', 'cloudinary',
        'attachments', 'documents', 'storage',
    ],
    chat: [
        'chat', 'messaging', 'real-time', 'websocket', 'socket.io', 'live chat',
        'instant messaging',
    ],
    reviews: [
        'review', 'reviews', 'rating', 'ratings', 'feedback', 'comments',
        'testimonials', 'star rating',
    ],
    recommendations: [
        'recommend', 'recommendations', 'suggested', 'personalization', 'related products',
    ],
    social: [
        'social', 'share', 'follow', 'feed', 'likes', 'comments', 'social media',
    ],
};

// ---------------------------------------------------------------------------
// Vague adjectives / phrases that reduce ambiguity score
// ---------------------------------------------------------------------------
export const VAGUE_WORDS = new Set([
    'fast', 'quick', 'slow', 'premium', 'simple', 'clean', 'nice', 'beautiful',
    'modern', 'sleek', 'intuitive', 'seamless', 'robust', 'scalable', 'best',
    'world-class', 'awesome', 'great', 'good', 'better', 'pop', 'stunning',
    'amazing', 'easy', 'user-friendly', 'efficient', 'smart', 'powerful',
    'dynamic', 'flexible', 'advanced', 'professional', 'innovative',
    'cutting-edge', 'state-of-the-art', 'top-notch', 'high-quality', 'excellent',
]);

// Pattern to detect measurable constraints (increases ambiguity score)
const MEASURABLE_PATTERN = /\b(\d+(\.\d+)?)\s*(ms|s|seconds?|minutes?|hours?|days?|weeks?|months?|%|users?|requests?|rpm|rps|gb|mb|kb)\b/gi;

// ---------------------------------------------------------------------------
// Inline constraint extraction regexes
// ---------------------------------------------------------------------------
const DEADLINE_PATTERNS = [
    /\bin\s+(\d+)\s+(day|days|week|weeks|month|months)\b/i,
    /\blaunch\s+(in|within)\s+(\d+)\s+(day|days|week|weeks)\b/i,
    /\bdeadline[:\s]+(\d{4}-\d{2}-\d{2})\b/i,
    /\bby\s+(\w+\s+\d+)\b/i,
];

const TEAM_SIZE_PATTERNS = [
    /\bteam\s+of\s+(\d+)\b/i,
    /\b(\d+)\s+developers?\b/i,
    /\b(\d+)\s+engineers?\b/i,
    /\bteam\s*size\s*[:\s]+(\d+)\b/i,
    /\bjust\s+me\b/i, // solo developer
    /\bsolo\b/i,
];

const HOURS_PER_DAY_PATTERNS = [
    /\b(\d+)\s+hours?\s*(\/|per)\s*day\b/i,
    /\b(\d+)h(rs?)?\s*\/\s*day\b/i,
    /\bwork\s+(\d+)\s+hours?\b/i,
];

const MAX_TASKS_PATTERNS = [/\bmax\s+(\d+)\s+tasks?\b/i, /\bup\s+to\s+(\d+)\s+tasks?\b/i];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Main entry point: parse a raw project description into structured signals.
 */
export function parseDescription(rawText: string): ParsedInput {
    if (!rawText || typeof rawText !== 'string') {
        return {
            features: [],
            rawTokens: [],
            inlineConstraints: {},
            ambiguousPhrasesMap: new Map(),
        };
    }

    const normalized = normalizeText(rawText);
    const rawTokens = tokenize(normalized);
    const features = extractKeywords(normalized);
    const inlineConstraints = extractInlineConstraints(rawText); // raw for regex accuracy
    const ambiguousPhrasesMap = buildAmbiguousPhraseMap(rawText);

    return { features, rawTokens, inlineConstraints, ambiguousPhrasesMap };
}

/**
 * Normalize text: lowercase, collapse whitespace, clean punctuation lightly.
 * We preserve numbers and units so regex patterns can still find them.
 */
function normalizeText(text: string): string {
    return text
        .toLowerCase()
        .replace(/[""'']/g, '"') // normalize quotes
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Tokenize into words (split on non-alphanumeric, keep hyphens within words).
 */
function tokenize(text: string): string[] {
    return text
        .split(/[\s,\.;:?!()[\]{}]+/)
        .filter((t) => t.length > 1); // drop single chars
}

/**
 * Scan normalized text for feature group keywords.
 * Returns deduplicated list of detected feature group names.
 */
export function extractKeywords(normalizedText: string): string[] {
    const detected = new Set<string>();

    for (const [feature, keywords] of Object.entries(FEATURE_KEYWORD_MAP)) {
        for (const kw of keywords) {
            // Use word-boundary-aware search (some keywords are multi-word)
            const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`\\b${escaped}\\b`, 'i');
            if (regex.test(normalizedText)) {
                detected.add(feature);
                break; // one match per feature is enough
            }
        }
    }

    return Array.from(detected);
}

/**
 * Extract timeline, team size, hours/day from prose text.
 * Returns partial constraints; caller merges with explicit constraints.
 */
export function extractInlineConstraints(rawText: string): Partial<ProjectPlannerConstraints> {
    const result: Partial<ProjectPlannerConstraints> = {};

    // Deadline
    for (const pattern of DEADLINE_PATTERNS) {
        const match = pattern.exec(rawText);
        if (match) {
            // Reconstruct as normalized deadline string
            result.deadline = match[0].replace(/^(in|launch\s+in|by)\s+/i, '').trim();
            break;
        }
    }

    // Team size
    for (const pattern of TEAM_SIZE_PATTERNS) {
        const match = pattern.exec(rawText);
        if (match) {
            if (/just\s+me|solo/i.test(match[0])) {
                result.teamSize = 1;
            } else {
                const num = parseInt(match[1], 10);
                if (!isNaN(num) && num > 0 && num < 1000) {
                    result.teamSize = num;
                }
            }
            break;
        }
    }

    // Hours per day
    for (const pattern of HOURS_PER_DAY_PATTERNS) {
        const match = pattern.exec(rawText);
        if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > 0 && num <= 24) {
                result.hoursPerDay = num;
            }
            break;
        }
    }

    // Max tasks
    for (const pattern of MAX_TASKS_PATTERNS) {
        const match = pattern.exec(rawText);
        if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > 0) {
                result.maxTasks = num;
            }
            break;
        }
    }

    return result;
}

/**
 * Build a map of ambiguous phrases to their vagueness score.
 * Called by the ambiguity module, exposed here since parsing is where
 * we scan the full text for vague language.
 */
function buildAmbiguousPhraseMap(rawText: string): Map<string, number> {
    const map = new Map<string, number>();
    const words = rawText.toLowerCase().split(/\s+/);

    for (const word of words) {
        const clean = word.replace(/[^a-z-]/g, '');
        if (VAGUE_WORDS.has(clean)) {
            // Score: 0.1 = very vague (no measurable context nearby)
            // We check if there's a measurable pattern within ±30 chars
            const idx = rawText.toLowerCase().indexOf(clean);
            const context = rawText.slice(Math.max(0, idx - 30), idx + clean.length + 30);
            const hasMeasurable = MEASURABLE_PATTERN.test(context);
            MEASURABLE_PATTERN.lastIndex = 0;
            map.set(clean, hasMeasurable ? 0.4 : 0.1);
        }
    }

    // Boost score for phrases that ARE measurable
    const measurableMatches = rawText.matchAll(MEASURABLE_PATTERN);
    for (const m of measurableMatches) {
        map.set(m[0].trim().toLowerCase(), 0.9);
    }
    MEASURABLE_PATTERN.lastIndex = 0;

    return map;
}

/**
 * Parse a deadline string into a number of calendar days from now.
 * Returns null if unparseable.
 */
export function parseDeadlineToDays(deadline: string): number | null {
    if (!deadline) return null;

    // ISO date: 2024-12-31
    const isoMatch = /(\d{4})-(\d{2})-(\d{2})/.exec(deadline);
    if (isoMatch) {
        const target = new Date(deadline);
        const now = new Date();
        const diffMs = target.getTime() - now.getTime();
        return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    }

    // "3 days"
    const daysMatch = /(\d+)\s*days?/i.exec(deadline);
    if (daysMatch) return parseInt(daysMatch[1], 10);

    // "2 weeks"
    const weeksMatch = /(\d+)\s*weeks?/i.exec(deadline);
    if (weeksMatch) return parseInt(weeksMatch[1], 10) * 7;

    // "1 month"
    const monthsMatch = /(\d+)\s*months?/i.exec(deadline);
    if (monthsMatch) return parseInt(monthsMatch[1], 10) * 30;

    return null;
}
