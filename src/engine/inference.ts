/**
 * inference.ts
 *
 * Responsible for:
 * 1. Mapping detected features to task lists (from templates)
 * 2. Inferring hidden/implicit dependencies between features
 * 3. Assigning task categories and priorities
 * 4. Deduplicating tasks across features
 *
 * This is the "intelligence" layer — all rule-based heuristics.
 */

import { v4 as uuidv4 } from 'uuid';
import { Task, TaskCategory, TaskTemplate } from '@/types/index';

// ---------------------------------------------------------------------------
// Hidden dependency rule table
// Format: feature → features it implicitly requires
// These represent real-world engineering dependencies that humans often omit.
// ---------------------------------------------------------------------------
export const HIDDEN_DEPENDENCY_RULES: Record<string, string[]> = {
    payments: ['auth', 'userModel', 'database'],
    orderHistory: ['auth', 'userModel', 'database'],
    shoppingCart: ['auth', 'userModel', 'productCatalog', 'database'],
    admin: ['auth', 'userModel', 'database'],
    notifications: ['auth', 'userModel'],
    reviews: ['auth', 'userModel', 'productCatalog', 'database'],
    recommendations: ['database', 'productCatalog'],
    analytics: ['database'],
    fileUpload: ['auth'],
    chat: ['auth', 'userModel', 'database'],
    social: ['auth', 'userModel', 'database'],
    search: ['database'],
    // auth always needs a user model and database
    auth: ['userModel', 'database'],
    // API layer needs database
    api: ['database'],
};

// ---------------------------------------------------------------------------
// Feature-to-task templates (in-memory fallback when DB is unavailable)
// These get merged with/overridden by MongoDB templates at runtime.
// ---------------------------------------------------------------------------
export const DEFAULT_TEMPLATES: TaskTemplate[] = [
    {
        feature: 'setup',
        tasks: [
            {
                title: 'Initialize project repository and folder structure',
                description: 'Create Git repo, set up monorepo or separate client/server directories, configure .gitignore, README skeleton.',
                estimatedHours: 1,
                category: 'setup',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Configure environment and tooling',
                description: 'Set up .env files, linting (ESLint), formatting (Prettier), TypeScript config, and build scripts.',
                estimatedHours: 1.5,
                category: 'setup',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Initialize project repository and folder structure'],
                priority: 2,
            },
        ],
    },
    {
        feature: 'database',
        tasks: [
            {
                title: 'Design and implement database schema',
                description: 'Define Mongoose schemas or SQL tables. Plan indexes, relationships, and data types based on feature requirements.',
                estimatedHours: 3,
                category: 'database',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Set up database connection and configuration',
                description: 'Configure MongoDB/PostgreSQL connection pooling, environment-based URI, and graceful shutdown handling.',
                estimatedHours: 1,
                category: 'database',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Create database seed data and migration scripts',
                description: 'Write seed scripts for development. Add at least one migration or reset script for clean environments.',
                estimatedHours: 2,
                category: 'database',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Design and implement database schema'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'userModel',
        tasks: [
            {
                title: 'Implement User model',
                description: 'Define User schema with fields: name, email, passwordHash, role, createdAt. Add validators and pre-save hooks.',
                estimatedHours: 2,
                category: 'database',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: [],
                priority: 1,
            },
        ],
    },
    {
        feature: 'auth',
        tasks: [
            {
                title: 'Implement user registration endpoint',
                description: 'POST /api/auth/register — validate input, hash password (bcrypt), create user, return JWT.',
                estimatedHours: 3,
                category: 'auth',
                dependsOnFeatures: ['userModel', 'database'],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Implement user login endpoint',
                description: 'POST /api/auth/login — validate credentials, compare hash, issue JWT with configurable expiry.',
                estimatedHours: 2,
                category: 'auth',
                dependsOnFeatures: ['userModel'],
                intraFeatureDeps: ['Implement user registration endpoint'],
                priority: 2,
            },
            {
                title: 'Implement JWT authentication middleware',
                description: 'Verify Bearer token on protected routes. Handle expiry, malformed tokens, and missing headers. Attach user to req.',
                estimatedHours: 2,
                category: 'auth',
                dependsOnFeatures: ['userModel'],
                intraFeatureDeps: ['Implement user login endpoint'],
                priority: 2,
            },
            {
                title: 'Implement password reset flow',
                description: 'Generate time-limited reset token (stored in DB or signed JWT), send email, validate token, update password.',
                estimatedHours: 3,
                category: 'auth',
                dependsOnFeatures: ['userModel', 'notifications'],
                intraFeatureDeps: ['Implement JWT authentication middleware'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'productCatalog',
        tasks: [
            {
                title: 'Implement Product model',
                description: 'Define Product schema: name, description, price, images, category, stock, SKU. Add text indexes for search.',
                estimatedHours: 2.5,
                category: 'database',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Build product listing API (with pagination)',
                description: 'GET /api/products — support limit/offset pagination, category filter, sort by price/date. Return total count.',
                estimatedHours: 3,
                category: 'backend',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: ['Implement Product model'],
                priority: 2,
            },
            {
                title: 'Build product detail API',
                description: 'GET /api/products/:id — return single product. Handle 404 for missing products.',
                estimatedHours: 1,
                category: 'backend',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: ['Implement Product model'],
                priority: 2,
            },
            {
                title: 'Build product management APIs (CRUD)',
                description: 'POST/PUT/DELETE /api/products — admin-only. Validate all fields, handle image references, sanitize inputs.',
                estimatedHours: 3,
                category: 'backend',
                dependsOnFeatures: ['auth', 'database'],
                intraFeatureDeps: ['Implement Product model', 'Build product listing API (with pagination)'],
                priority: 3,
            },
            {
                title: 'Build product catalog frontend pages',
                description: 'Product listing page with grid layout, product detail page, basic filter/sort UI. Use responsive design.',
                estimatedHours: 5,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: ['Build product listing API (with pagination)', 'Build product detail API'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'shoppingCart',
        tasks: [
            {
                title: 'Implement Cart model (server-side)',
                description: 'Cart schema: userId, items (productId, quantity, price snapshot), updatedAt. Use server-side cart for auth users.',
                estimatedHours: 2,
                category: 'database',
                dependsOnFeatures: ['database', 'auth', 'productCatalog'],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Build cart management API',
                description: 'GET/POST/PUT/DELETE /api/cart — add item, update quantity, remove item, clear cart. Validate stock availability.',
                estimatedHours: 4,
                category: 'backend',
                dependsOnFeatures: ['auth', 'productCatalog'],
                intraFeatureDeps: ['Implement Cart model (server-side)'],
                priority: 2,
            },
            {
                title: 'Build cart and checkout frontend',
                description: 'Cart sidebar/page with item list, quantity controls, price totals. Checkout flow with address/payment step.',
                estimatedHours: 5,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: ['Build cart management API'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'payments',
        tasks: [
            {
                title: 'Implement Order model',
                description: 'Order schema: userId, items, totalAmount, paymentStatus, shippingAddress, createdAt. Link to cart and user.',
                estimatedHours: 2,
                category: 'database',
                dependsOnFeatures: ['database', 'auth', 'userModel'],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Integrate payment gateway (Stripe/Razorpay)',
                description: 'Set up payment intent creation, webhook handler for payment confirmation/failure. Never store raw card data.',
                estimatedHours: 6,
                category: 'integration',
                dependsOnFeatures: ['auth', 'database'],
                intraFeatureDeps: ['Implement Order model'],
                priority: 2,
            },
            {
                title: 'Implement order creation and confirmation flow',
                description: 'POST /api/orders — validate cart, create order, trigger payment. Handle idempotency to avoid duplicate charges.',
                estimatedHours: 4,
                category: 'backend',
                dependsOnFeatures: ['auth', 'shoppingCart'],
                intraFeatureDeps: ['Implement Order model', 'Integrate payment gateway (Stripe/Razorpay)'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'orderHistory',
        tasks: [
            {
                title: 'Build order history API',
                description: 'GET /api/orders — paginated list for authenticated user. GET /api/orders/:id for detail. Include item snapshots.',
                estimatedHours: 2.5,
                category: 'backend',
                dependsOnFeatures: ['auth', 'database', 'payments'],
                intraFeatureDeps: [],
                priority: 2,
            },
            {
                title: 'Build order history frontend page',
                description: 'Order list page showing status, date, total. Order detail page with item list and tracking info.',
                estimatedHours: 3,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: ['Build order history API'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'frontend',
        tasks: [
            {
                title: 'Initialize frontend application',
                description: 'Create React/Next.js project. Configure routing, global state management, API client (axios/fetch wrapper).',
                estimatedHours: 2,
                category: 'setup',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Implement design system and base components',
                description: 'Define color palette, typography, spacing. Create reusable: Button, Input, Card, Modal, Toast components.',
                estimatedHours: 4,
                category: 'frontend',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Initialize frontend application'],
                priority: 2,
            },
            {
                title: 'Implement navigation and layout',
                description: 'Header with nav, footer, sidebar (if applicable), mobile hamburger menu. Handle auth-aware nav items.',
                estimatedHours: 3,
                category: 'frontend',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Implement design system and base components'],
                priority: 2,
            },
        ],
    },
    {
        feature: 'mobileFirst',
        tasks: [
            {
                title: 'Implement responsive CSS/layout system',
                description: 'Define breakpoints (mobile: 320-767, tablet: 768-1023, desktop: 1024+). Ensure all components work at each.',
                estimatedHours: 3,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: [],
                priority: 2,
            },
            {
                title: 'Mobile UX audit and touch optimization',
                description: 'Test tap targets (min 44px), swipe gestures, viewport meta, font sizes. Fix overflow issues.',
                estimatedHours: 2,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: ['Implement responsive CSS/layout system'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'admin',
        tasks: [
            {
                title: 'Implement role-based access control (RBAC)',
                description: 'Add role field to User model (user/admin/superadmin). Middleware to enforce role on admin routes.',
                estimatedHours: 3,
                category: 'auth',
                dependsOnFeatures: ['auth', 'userModel'],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Build admin dashboard',
                description: 'Admin-only section with user management, content management, and site statistics. Protected by RBAC.',
                estimatedHours: 8,
                category: 'frontend',
                dependsOnFeatures: ['auth', 'frontend'],
                intraFeatureDeps: ['Implement role-based access control (RBAC)'],
                priority: 2,
            },
        ],
    },
    {
        feature: 'notifications',
        tasks: [
            {
                title: 'Set up email notification service',
                description: 'Configure transactional email (Nodemailer + SMTP or SendGrid). Create email templates for key events.',
                estimatedHours: 3,
                category: 'integration',
                dependsOnFeatures: ['auth'],
                intraFeatureDeps: [],
                priority: 2,
            },
        ],
    },
    {
        feature: 'search',
        tasks: [
            {
                title: 'Implement product/content search API',
                description: 'GET /api/search?q=term — use MongoDB text indexes or regex for basic search. Return ranked results.',
                estimatedHours: 3,
                category: 'backend',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: [],
                priority: 2,
            },
            {
                title: 'Build search frontend component',
                description: 'Search bar with debounced input, loading state, result dropdown, and full results page.',
                estimatedHours: 3,
                category: 'frontend',
                dependsOnFeatures: ['frontend'],
                intraFeatureDeps: ['Implement product/content search API'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'testing',
        tasks: [
            {
                title: 'Write unit tests for core business logic',
                description: 'Cover models, service functions, and utilities. Target ≥70% coverage of critical paths. Use Jest.',
                estimatedHours: 6,
                category: 'testing',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 3,
            },
            {
                title: 'Write API integration tests',
                description: 'Test all endpoints with supertest (Node) or similar. Cover happy paths + error cases + auth boundaries.',
                estimatedHours: 5,
                category: 'testing',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Write unit tests for core business logic'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'deployment',
        tasks: [
            {
                title: 'Configure CI/CD pipeline',
                description: 'GitHub Actions or equivalent. Run tests on PR, build on merge to main, deploy to staging automatically.',
                estimatedHours: 4,
                category: 'devops',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 3,
            },
            {
                title: 'Set up production hosting and environment',
                description: 'Deploy to Render/Railway/AWS. Configure env vars, MongoDB Atlas, domain, SSL, and health check endpoint.',
                estimatedHours: 3,
                category: 'devops',
                dependsOnFeatures: [],
                intraFeatureDeps: ['Configure CI/CD pipeline'],
                priority: 3,
            },
        ],
    },
    {
        feature: 'api',
        tasks: [
            {
                title: 'Design and document API contracts',
                description: 'Define request/response shapes for all endpoints. Write OpenAPI/Swagger spec or at minimum a README section.',
                estimatedHours: 2,
                category: 'backend',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
            {
                title: 'Implement global error handling and validation middleware',
                description: 'Centralized error handler with structured JSON errors. Input validation (Joi/Zod). Rate limiting on auth routes.',
                estimatedHours: 2,
                category: 'backend',
                dependsOnFeatures: [],
                intraFeatureDeps: [],
                priority: 1,
            },
        ],
    },
    {
        feature: 'fileUpload',
        tasks: [
            {
                title: 'Implement file upload service',
                description: 'Use Multer for multipart handling. Store files in S3 or Cloudinary. Return signed URLs. Validate file type/size.',
                estimatedHours: 4,
                category: 'integration',
                dependsOnFeatures: ['auth'],
                intraFeatureDeps: [],
                priority: 2,
            },
        ],
    },
    {
        feature: 'analytics',
        tasks: [
            {
                title: 'Implement analytics event tracking',
                description: 'Track key user events (page view, purchase, signup). Store in DB or forward to analytics service.',
                estimatedHours: 3,
                category: 'backend',
                dependsOnFeatures: ['database'],
                intraFeatureDeps: [],
                priority: 3,
            },
        ],
    },
    {
        feature: 'reviews',
        tasks: [
            {
                title: 'Implement Review model and API',
                description: 'Review schema: userId, productId, rating (1-5), text, createdAt. CRUD endpoints. One review per user per product.',
                estimatedHours: 4,
                category: 'backend',
                dependsOnFeatures: ['auth', 'productCatalog', 'database'],
                intraFeatureDeps: [],
                priority: 2,
            },
        ],
    },
];

// ---------------------------------------------------------------------------
// Feature ordering for a sane default (infrastructure first)
// ---------------------------------------------------------------------------
const FEATURE_BUILD_ORDER: string[] = [
    'setup', 'database', 'userModel', 'auth', 'api', 'productCatalog',
    'fileUpload', 'shoppingCart', 'payments', 'orderHistory', 'notifications',
    'reviews', 'recommendations', 'search', 'admin', 'analytics', 'chat',
    'social', 'frontend', 'mobileFirst', 'desktopHeavy', 'testing', 'deployment',
];

/**
 * Expand detected features to include all implicit hidden dependencies.
 * Returns augmented feature list, and also the set of inferred features.
 */
export function inferHiddenDependencies(features: string[]): {
    expandedFeatures: string[];
    inferredFeatures: string[];
} {
    const featureSet = new Set(features);
    const inferredFeatures: string[] = [];

    // Always add setup as the foundation
    if (!featureSet.has('setup')) {
        featureSet.add('setup');
        inferredFeatures.push('setup');
    }

    // Saturate: keep expanding until no new features are added
    let changed = true;
    while (changed) {
        changed = false;
        for (const feature of Array.from(featureSet)) {
            const deps = HIDDEN_DEPENDENCY_RULES[feature] ?? [];
            for (const dep of deps) {
                if (!featureSet.has(dep)) {
                    featureSet.add(dep);
                    inferredFeatures.push(dep);
                    changed = true;
                }
            }
        }
    }

    // Sort according to build order
    const expandedFeatures = Array.from(featureSet).sort((a, b) => {
        const ai = FEATURE_BUILD_ORDER.indexOf(a);
        const bi = FEATURE_BUILD_ORDER.indexOf(b);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    });

    return { expandedFeatures, inferredFeatures };
}

/**
 * Generate a flat list of Task objects from the expanded feature list.
 * Templates can be overridden by DB templates (merged in by the caller).
 */
export function generateTasksFromFeatures(
    expandedFeatures: string[],
    dbTemplates: TaskTemplate[] = []
): Task[] {
    // Build template map: feature → tasks (DB takes precedence over defaults)
    const templateMap = new Map<string, TaskTemplate>();
    for (const t of DEFAULT_TEMPLATES) {
        templateMap.set(t.feature, t);
    }
    for (const t of dbTemplates) {
        templateMap.set(t.feature, t);
    }

    // Collect all template tasks, preserving feature order
    const allTemplateTasks: Array<{ featureName: string; task: TaskTemplate['tasks'][number]; globalIndex: number }> = [];
    let globalIndex = 0;

    for (const feature of expandedFeatures) {
        const template = templateMap.get(feature);
        if (!template) continue;
        for (const task of template.tasks) {
            allTemplateTasks.push({ featureName: feature, task, globalIndex: globalIndex++ });
        }
    }

    // Build title → generated-id lookup for dependency resolution
    const titleToId = new Map<string, string>();
    const taskObjects: Task[] = [];

    // First pass: assign IDs
    for (const { task } of allTemplateTasks) {
        const id = `task-${uuidv4().slice(0, 8)}`;
        titleToId.set(task.title, id);
        taskObjects.push({
            id,
            title: task.title,
            description: task.description,
            estimatedHours: task.estimatedHours,
            priority: task.priority,
            dependencies: [], // filled in second pass
            category: task.category,
            ambiguityFlags: [], // filled in by ambiguity module
        });
    }

    // Second pass: resolve intraFeatureDeps to task IDs
    for (let i = 0; i < allTemplateTasks.length; i++) {
        const { task } = allTemplateTasks[i];
        const deps: string[] = [];

        for (const depTitle of task.intraFeatureDeps) {
            const depId = titleToId.get(depTitle);
            if (depId) deps.push(depId);
            // If dep title not found (e.g. template mismatch), silently skip.
            // This is intentional: degraded output > crash.
        }

        taskObjects[i].dependencies = deps;
    }

    return deduplicateTasks(taskObjects);
}

/**
 * Remove duplicate tasks (same title). Keep the first occurrence.
 * This can happen when multiple features share infrastructure tasks.
 */
function deduplicateTasks(tasks: Task[]): Task[] {
    const seen = new Set<string>();
    return tasks.filter((t) => {
        const key = t.title.toLowerCase().trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Infer task category from title using keyword matching.
 * Used when a template doesn't specify a category.
 */
export function inferCategory(title: string): TaskCategory {
    const lower = title.toLowerCase();
    if (/\b(init|setup|scaffold|bootstrap|project structure|configure|environment)\b/.test(lower)) return 'setup';
    if (/\b(model|schema|migration|seed|database|db|collection|index)\b/.test(lower)) return 'database';
    if (/\b(auth|login|register|jwt|password|session|token|oauth)\b/.test(lower)) return 'auth';
    if (/\b(api|endpoint|route|controller|service|handler|middleware)\b/.test(lower)) return 'backend';
    if (/\b(page|component|ui|ux|frontend|react|view|layout|design|responsive|mobile)\b/.test(lower)) return 'frontend';
    if (/\b(deploy|ci|cd|docker|kubernetes|k8s|pipeline|cloud|aws|hosting)\b/.test(lower)) return 'devops';
    if (/\b(test|spec|jest|cypress|coverage|tdd|e2e|unit|integration)\b/.test(lower)) return 'testing';
    if (/\b(stripe|sendgrid|cloudinary|s3|twilio|third.party|integration|webhook)\b/.test(lower)) return 'integration';
    if (/\b(infra|infrastructure|server|nginx|ssl|ssl|loadbalancer)\b/.test(lower)) return 'infrastructure';
    return 'unknown';
}
