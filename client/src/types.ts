// Shared TypeScript types for the frontend
// Mirror of backend types (subset of what the UI needs)

export interface Task {
    id: string;
    title: string;
    description: string;
    estimatedHours: number;
    priority: number;
    dependencies: string[];
    category: string;
    ambiguityFlags: AmbiguityFlag[];
    layer?: number;
}

export interface AmbiguityFlag {
    field: string;
    reason: string;
    severity: 'low' | 'medium' | 'high';
}

export interface Conflict {
    type: string;
    description: string;
    suggestion: string;
    affectedFeatures: string[];
}

export interface Warning {
    code: string;
    message: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    detail?: string;
}

export interface DecomposeMeta {
    detectedFeatures: string[];
    inferredFeatures: string[];
    totalEstimatedHours: number;
    criticalPathHours: number;
    criticalPathDays: number | null;
    parallelizableGroups: string[][];
    availableCapacityHours: number | null;
    marginOfFailure: number;
    overallAmbiguityScore: number;
    inferredConstraints: Record<string, unknown>;
}

export interface DecomposeResponse {
    tasks: Task[];
    conflicts: Conflict[];
    feasibilityScore: number;
    warnings: Warning[];
    clarifyingQuestions?: ClarifyingQuestion[];
    meta: DecomposeMeta;
}

export interface ValidationError {
    code: string;
    message: string;
    affectedTaskIds: string[];
    detail?: string;
}

export interface ValidateResponse {
    isValid: boolean;
    errors: ValidationError[];
    criticalPath: {
        taskIds: string[];
        totalHours: number;
        estimatedDays: number | null;
    };
    parallelizableGroups: string[][];
    feasibility: {
        score: number;
        totalEffortHours: number;
        availableCapacityHours: number | null;
        marginOfFailure: number;
        warnings: Warning[];
    };
}

export interface ClarifyingQuestion {
    id: string;
    text: string;
    category: string;
    impactScore: number;
    rationale: string;
    affectedAreas: string[];
}

export interface ClarifyResponse {
    questions: ClarifyingQuestion[];
    overallAmbiguityScore: number;
    summary: string;
}
