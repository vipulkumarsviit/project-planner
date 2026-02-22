import { Router, Request, Response } from 'express';
import {
    buildGraph,
    detectCycles,
    suggestCycleBreaks,
    computeCriticalPath,
    findParallelizableTasks,
    cyclesToValidationErrors,
} from '../engine/graph';
import { computeFeasibility } from '../engine/feasibility';
import { ValidateInput, ValidateOutput, ValidationError } from '../types';

const router = Router();

/**
 * POST /api/validate
 *
 * Validates a provided task list for:
 * - Circular dependencies (DFS cycle detection)
 * - Critical path computation
 * - Parallelizable task groups
 * - Timeline feasibility against constraints
 *
 * Returns structured ValidationError objects, not plain text.
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { tasks, constraints = {} } = req.body as ValidateInput;

        // ── Input validation ──────────────────────────────────────────────────────
        if (!Array.isArray(tasks)) {
            return res.status(400).json({
                error: 'MISSING_TASKS',
                message: '`tasks` must be an array of task objects.',
            });
        }

        if (tasks.length === 0) {
            return res.status(200).json({
                isValid: true,
                errors: [],
                criticalPath: { taskIds: [], totalHours: 0, estimatedDays: null },
                parallelizableGroups: [],
                feasibility: {
                    score: 1.0,
                    totalEffortHours: 0,
                    availableCapacityHours: null,
                    marginOfFailure: 0,
                    warnings: [],
                },
            } as ValidateOutput);
        }

        // ── Validate task structure ───────────────────────────────────────────────
        const structureErrors: ValidationError[] = [];
        const taskIds = new Set<string>();

        for (const task of tasks) {
            if (!task.id || typeof task.id !== 'string') {
                structureErrors.push({
                    code: 'INVALID_TASK_STRUCTURE',
                    message: 'Each task must have a string `id` field.',
                    affectedTaskIds: [],
                });
                continue;
            }

            if (taskIds.has(task.id)) {
                structureErrors.push({
                    code: 'DUPLICATE_TASK_ID',
                    message: `Duplicate task ID: "${task.id}"`,
                    affectedTaskIds: [task.id],
                });
            }
            taskIds.add(task.id);

            if (typeof task.estimatedHours !== 'number' || task.estimatedHours < 0) {
                structureErrors.push({
                    code: 'INVALID_HOURS',
                    message: `Task "${task.id}" has invalid estimatedHours: ${task.estimatedHours}`,
                    affectedTaskIds: [task.id],
                    detail: 'estimatedHours must be a non-negative number.',
                });
            }

            if (!Array.isArray(task.dependencies)) {
                structureErrors.push({
                    code: 'INVALID_DEPENDENCIES',
                    message: `Task "${task.id}" has invalid dependencies: must be an array.`,
                    affectedTaskIds: [task.id],
                });
            }
        }

        // If structural errors prevent graph building, return early
        if (structureErrors.some((e) => e.code === 'INVALID_TASK_STRUCTURE')) {
            return res.status(400).json({
                isValid: false,
                errors: structureErrors,
                criticalPath: { taskIds: [], totalHours: 0, estimatedDays: null },
                parallelizableGroups: [],
                feasibility: {
                    score: 0,
                    totalEffortHours: 0,
                    availableCapacityHours: null,
                    marginOfFailure: 0,
                    warnings: [],
                },
            });
        }

        // ── Build graph ───────────────────────────────────────────────────────────
        const { graph, referenceErrors } = buildGraph(tasks);
        const allErrors: ValidationError[] = [...structureErrors, ...referenceErrors];

        // ── Cycle detection ───────────────────────────────────────────────────────
        const cycles = detectCycles(graph);
        const cycleSuggestions = suggestCycleBreaks(cycles, tasks);
        const cycleErrors = cyclesToValidationErrors(cycles, tasks, cycleSuggestions);
        allErrors.push(...cycleErrors);

        // ── Critical path ─────────────────────────────────────────────────────────
        const criticalPathResult = computeCriticalPath(tasks, graph);
        const hoursPerDay = constraints.hoursPerDay;
        const criticalPathDays =
            hoursPerDay && hoursPerDay > 0
                ? parseFloat((criticalPathResult.totalHours / hoursPerDay).toFixed(2))
                : null;

        // ── Parallelizable groups ─────────────────────────────────────────────────
        const parallelizableGroups = findParallelizableTasks(tasks, graph);

        // Warn if critical path days exceeds deadline
        if (criticalPathDays !== null && constraints.deadline) {
            // deadline expected as number of days here for simplicity
            const deadlineDays =
                typeof constraints.deadline === 'string' ? parseDeadlineStr(constraints.deadline) : null;
            if (deadlineDays !== null && criticalPathDays > deadlineDays) {
                allErrors.push({
                    code: 'CRITICAL_PATH_EXCEEDS_DEADLINE',
                    message: `Critical path (${criticalPathDays} days) exceeds deadline (${deadlineDays} days).`,
                    affectedTaskIds: criticalPathResult.taskIds,
                    detail: 'The sequential task chain cannot be parallelized below this minimum.',
                });
            }
        }

        // ── Feasibility ───────────────────────────────────────────────────────────
        const taskHours = tasks.map((t) => t.estimatedHours ?? 0);
        const feasibility = computeFeasibility(taskHours, criticalPathResult.totalHours, constraints);

        // ── Response ──────────────────────────────────────────────────────────────
        const output: ValidateOutput = {
            isValid: allErrors.length === 0,
            errors: allErrors,
            criticalPath: {
                taskIds: criticalPathResult.taskIds,
                totalHours: criticalPathResult.totalHours,
                estimatedDays: criticalPathDays,
            },
            parallelizableGroups,
            feasibility,
        };

        return res.status(200).json(output);
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[/api/validate] error:', err);
        return res.status(500).json({
            error: 'INTERNAL_ERROR',
            message,
        });
    }
});

function parseDeadlineStr(s: string): number | null {
    const daysMatch = /(\d+)\s*d/i.exec(s);
    if (daysMatch) return parseInt(daysMatch[1], 10);
    const weeksMatch = /(\d+)\s*w/i.exec(s);
    if (weeksMatch) return parseInt(weeksMatch[1], 10) * 7;
    const num = parseInt(s, 10);
    return isNaN(num) ? null : num;
}

export default router;
