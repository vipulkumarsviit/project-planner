// All shared TypeScript interfaces for the decomposition engine

export interface Task {
    id: string;
    title: string;
    description: string;
    estimatedHours: number;
    priority: number; // 1 = highest
    dependencies: string[]; // task ids
    category: TaskCategory;
    ambiguityFlags: AmbiguityFlag[];
    layer?: number; // topological layer (for parallelism display)
}

export type TaskCategory =
    | 'setup'
    | 'backend'
    | 'frontend'
    | 'database'
    | 'auth'
    | 'infrastructure'
    | 'testing'
    | 'devops'
    | 'design'
    | 'integration'
    | 'unknown';

export interface AmbiguityFlag {
    field: string; // which part of the task is ambiguous
    reason: string; // human-readable explanation
    severity: 'low' | 'medium' | 'high';
}

export interface Conflict {
    type: ConflictType | string;
    description: string; // why it's a conflict
    suggestion: string; // pragmatic engineering compromise
    affectedFeatures: string[];
}

export type ConflictType =
    | 'contradiction'
    | 'iron-triangle'
    | 'budget-scope'
    | 'simplicity-vs-premium'
    | 'mobile-vs-desktop'
    | 'timeline-scope'
    | 'dependency-cycle';

export interface Warning {
    code: WarningCode | string;
    message: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    detail?: string;
}

export type WarningCode =
    | 'TIMELINE_INFEASIBLE'
    | 'SCOPE_TOO_LARGE'
    | 'TEAM_UNDERRESOURCED'
    | 'HIGH_AMBIGUITY'
    | 'IMPLICIT_DEPENDENCIES_ADDED'
    | 'TASKS_CAPPED'
    | 'NO_DEADLINE_PROVIDED'
    | 'DEADLINE_WEEKEND_ONLY'
    | 'CRITICAL_PATH_EXCEEDS_DEADLINE';

export interface ProjectPlannerInput {
    description: string;
    constraints?: ProjectPlannerConstraints;
}

export interface ProjectPlannerConstraints {
    maxTasks?: number;
    teamSize?: number;
    hoursPerDay?: number;
    deadline?: string; // ISO date string or human-readable like "3 days", "2 weeks"
    [key: string]: any; // Allow arbitrary constraints for persistence
}

export interface ProjectPlannerOutput {
    tasks: Task[];
    conflicts: Conflict[];
    feasibilityScore: number; // 0–1
    warnings: Warning[];
    clarifyingQuestions?: ClarifyingQuestion[];
    meta: ProjectPlannerMeta;
}

export interface ProjectPlannerMeta {
    detectedFeatures: string[];
    inferredFeatures: string[];
    totalEstimatedHours: number;
    criticalPathHours: number;
    criticalPathDays: number | null;
    parallelizableGroups: string[][];
    availableCapacityHours: number | null;
    marginOfFailure: number;
    overallAmbiguityScore: number;
    inferredConstraints: Partial<ProjectPlannerConstraints>;
}

// --- Validate types ---

export interface ValidateInput {
    tasks: Task[];
    constraints?: ProjectPlannerConstraints;
}

export interface ValidationError {
    code: string;
    message: string;
    affectedTaskIds: string[];
    detail?: string;
}

export interface ValidateOutput {
    isValid: boolean;
    errors: ValidationError[];
    criticalPath: CriticalPathResult;
    parallelizableGroups: string[][];
    feasibility: FeasibilityResult;
}

export interface CriticalPathResult {
    taskIds: string[];
    totalHours: number;
    estimatedDays: number | null; // null if no hoursPerDay provided
}

export interface FeasibilityResult {
    score: number;
    totalEffortHours: number;
    availableCapacityHours: number | null;
    marginOfFailure: number; // positive = over capacity (bad)
    warnings: Warning[];
}

// --- Clarify types ---

export interface ClarifyInput {
    description: string;
    constraints?: ProjectPlannerConstraints;
}

export interface ClarifyingQuestion {
    id: string;
    text: string;
    category: QuestionCategory | string;
    impactScore: number; // 0–1, higher = more important
    rationale: string; // why this question matters
    affectedAreas: string[];
}

export type QuestionCategory =
    | 'scope'
    | 'timeline'
    | 'quality'
    | 'resources'
    | 'technical'
    | 'business'
    | 'ux';

export interface ClarifyOutput {
    questions: ClarifyingQuestion[];
    overallAmbiguityScore: number; // 0–1, lower = more vague
    summary: string;
}

// --- Template types (MongoDB) ---

export interface TaskTemplate {
    feature: string; // e.g. "auth", "payments"
    tasks: TemplateTask[];
}

export interface TemplateTask {
    title: string;
    description: string;
    estimatedHours: number;
    category: TaskCategory;
    dependsOnFeatures: string[]; // feature names this task's feature needs
    intraFeatureDeps: string[]; // titles of other tasks in same feature this depends on
    priority: number;
}

// --- Internal engine types ---

export interface ParsedInput {
    features: string[];
    rawTokens: string[];
    inlineConstraints: Partial<ProjectPlannerConstraints>;
    ambiguousPhrasesMap: Map<string, number>; // phrase → ambiguity score
}

export interface GraphNode {
    id: string;
    deps: string[];
    estimatedHours: number;
}
