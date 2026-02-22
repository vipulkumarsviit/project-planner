/**
 * feasibility.ts
 *
 * Computes project feasibility given team capacity vs task effort.
 *
 * Philosophy:
 *   Be pessimistic. Overconfidence is a bug.
 *   Real projects run 30–50% over estimate. We bake that in.
 *
 * Key numbers (with rationale):
 *   - COMPLEXITY_BUFFER = 1.3 → tasks take 30% longer than estimated (common in practice)
 *   - CAPACITY_EFFICIENCY = 0.7 → engineers are productive ~70% of the day (meetings, reviews, context-switch)
 *   - MINIMUM_SCORE_THRESHOLD = 0.25 → below this, the project is practically infeasible
 */

import { ProjectPlannerConstraints, FeasibilityResult, Warning } from '@/types/index';
import { parseDeadlineToDays } from './parser';

// ---------------------------------------------------------------------------
// Constants (each has a named constant so they're traceable and testable)
// ---------------------------------------------------------------------------

/** Multiplier for task effort to account for real-world complexity. */
const COMPLEXITY_BUFFER = 1.3;

/** Fraction of the working day engineers are actually productive (non-meeting time). */
const CAPACITY_EFFICIENCY = 0.7;

/** Comfortable buffer margin — project should have this % slack to be considered feasible. */
const COMFORTABLE_MARGIN_FRACTION = 0.2;

/** At this score or below, we emit a TIMELINE_INFEASIBLE warning. */
const INFEASIBLE_THRESHOLD = 0.3;

/** Default hours/day assumption when not provided. Conservative: 6 hours. */
const DEFAULT_HOURS_PER_DAY = 6;

/** Default team size when not provided. */
const DEFAULT_TEAM_SIZE = 1;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Compute total estimated effort with complexity buffer applied.
 * Returns raw total and buffered total separately.
 */
export function computeTotalEffort(taskHours: number[]): {
    rawHours: number;
    bufferedHours: number;
} {
    const rawHours = taskHours.reduce((sum, h) => sum + h, 0);
    const bufferedHours = parseFloat((rawHours * COMPLEXITY_BUFFER).toFixed(2));
    return { rawHours, bufferedHours };
}

/**
 * Compute available team capacity in total person-hours.
 * Applies efficiency factor to account for non-productive time.
 *
 * Returns null if deadline is not inferrable.
 */
export function computeCapacity(
    constraints: ProjectPlannerConstraints
): { capacityHours: number | null; deadlineDays: number | null } {
    const teamSize = constraints.teamSize ?? DEFAULT_TEAM_SIZE;
    const hoursPerDay = constraints.hoursPerDay ?? DEFAULT_HOURS_PER_DAY;
    const deadlineDays = constraints.deadline ? parseDeadlineToDays(constraints.deadline) : null;

    if (deadlineDays === null || deadlineDays <= 0) {
        return { capacityHours: null, deadlineDays };
    }

    // Effective capacity: team × hours/day × days × efficiency
    const capacityHours = parseFloat(
        (teamSize * hoursPerDay * deadlineDays * CAPACITY_EFFICIENCY).toFixed(2)
    );

    return { capacityHours, deadlineDays };
}

/**
 * Compute the feasibility score (0–1) and detailed breakdown.
 *
 * Score formula:
 *   - Start at 1.0
 *   - If we have capacity data: score = capacity / bufferedEffort (capped at 1.0)
 *   - Penalize for critical path exceeding deadline
 *   - Further reduce if score < comfortable margin
 *   - Without capacity data: score based on task complexity signal alone
 *
 * Returns a FeasibilityResult with score, margin, and warnings.
 */
export function computeFeasibility(
    taskHours: number[],
    criticalPathHours: number,
    constraints: ProjectPlannerConstraints
): FeasibilityResult {
    const { rawHours, bufferedHours } = computeTotalEffort(taskHours);
    const { capacityHours, deadlineDays } = computeCapacity(constraints);
    const hoursPerDay = constraints.hoursPerDay ?? DEFAULT_HOURS_PER_DAY;
    const teamSize = constraints.teamSize ?? DEFAULT_TEAM_SIZE;
    const warnings: Warning[] = [];

    let score: number;
    let marginOfFailure: number;

    if (capacityHours !== null && capacityHours > 0) {
        // We have full capacity information
        const rawScore = capacityHours / bufferedHours;
        score = Math.min(1.0, rawScore);

        // Margin of failure: positive = over capacity (bad), negative = slack (good)
        marginOfFailure = parseFloat((bufferedHours - capacityHours).toFixed(2));

        // Critical path accounts for sequential constraints even with parallel execution
        const criticalPathDays = criticalPathHours / (hoursPerDay * CAPACITY_EFFICIENCY);
        const availableDays = deadlineDays ?? 0;

        if (criticalPathDays > availableDays) {
            warnings.push({
                code: 'CRITICAL_PATH_EXCEEDS_DEADLINE',
                message: `Critical path (${criticalPathHours.toFixed(1)}h = ${criticalPathDays.toFixed(1)} days) exceeds deadline (${availableDays} days)`,
                severity: 'critical',
                detail: `Even with maximum parallelism, sequential task dependencies require ${criticalPathDays.toFixed(1)} days minimum. Cannot be compressed.`,
            });
            // Critical path overrun should reduce score further
            score = Math.min(score, availableDays / criticalPathDays);
        }

        if (score < INFEASIBLE_THRESHOLD) {
            warnings.push({
                code: 'TIMELINE_INFEASIBLE',
                message: `Project is infeasible at current scope and constraints (score: ${score.toFixed(2)})`,
                severity: 'critical',
                detail: `Required: ${bufferedHours}h (with ${((COMPLEXITY_BUFFER - 1) * 100).toFixed(0)}% buffer). Available: ${capacityHours}h for ${teamSize} person(s) × ${hoursPerDay}h/day × ${deadlineDays} days × ${(CAPACITY_EFFICIENCY * 100).toFixed(0)}% efficiency.`,
            });
        } else if (marginOfFailure > 0 && score < 1.0) {
            warnings.push({
                code: 'SCOPE_TOO_LARGE',
                message: `Scope exceeds estimated capacity by ${marginOfFailure.toFixed(1)} hours`,
                severity: score < 0.5 ? 'high' : 'medium',
                detail: `Buffer-adjusted effort: ${bufferedHours}h. Team capacity: ${capacityHours}h. Consider reducing scope or extending deadline.`,
            });
        }

        if (teamSize < 2 && rawHours > 40) {
            warnings.push({
                code: 'TEAM_UNDERRESOURCED',
                message: `Single developer for a ${rawHours.toFixed(0)}h project with a hard deadline`,
                severity: 'high',
                detail: 'Bus factor is 1. Any illness, blocker, or dependency delay has no recovery path.',
            });
        }
    } else {
        // No deadline — can only score relative to task complexity
        warnings.push({
            code: 'NO_DEADLINE_PROVIDED',
            message: 'No deadline provided — feasibility score is estimated from task complexity alone',
            severity: 'low',
            detail: 'Provide a deadline and team size for an accurate feasibility score.',
        });

        // Estimate score from raw effort + team size signal
        const effectiveTeam = teamSize;
        const naturalDuration = rawHours / (effectiveTeam * DEFAULT_HOURS_PER_DAY);
        // Arbitrary scale: < 5 days = easy (1.0), > 90 days = very large (0.3)
        if (naturalDuration < 5) score = 0.85;
        else if (naturalDuration < 15) score = 0.7;
        else if (naturalDuration < 30) score = 0.55;
        else if (naturalDuration < 60) score = 0.4;
        else score = 0.25;

        marginOfFailure = 0; // not computable without deadline
    }

    // Clamp to [0.05, 0.95]
    score = Math.max(0.05, Math.min(0.95, parseFloat(score.toFixed(2))));

    return {
        score,
        totalEffortHours: bufferedHours,
        availableCapacityHours: capacityHours,
        marginOfFailure,
        warnings,
    };
}

/**
 * Generate top-level warnings about the overall project.
 * Called after feasibility computation to add structural warnings.
 */
export function generateStructuralWarnings(
    totalTasks: number,
    maxTasks: number | undefined,
    inferredFeatureCount: number
): Warning[] {
    const warnings: Warning[] = [];

    if (maxTasks !== undefined && totalTasks > maxTasks) {
        warnings.push({
            code: 'TASKS_CAPPED',
            message: `Task list capped at ${maxTasks} (${totalTasks} total generated)`,
            severity: 'medium',
            detail: `Lowest-priority tasks were dropped. The scope implied by this description exceeds the maxTasks constraint.`,
        });
    }

    if (inferredFeatureCount > 3) {
        warnings.push({
            code: 'IMPLICIT_DEPENDENCIES_ADDED',
            message: `${inferredFeatureCount} feature(s) were inferred from hidden dependencies and added to the task list`,
            severity: 'medium',
            detail:
                'Inferred features represent real engineering work that your description did not explicitly mention. Review them carefully.',
        });
    }

    return warnings;
}
