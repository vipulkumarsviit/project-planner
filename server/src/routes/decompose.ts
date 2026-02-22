import { Router, Request, Response } from 'express';
import { parseDescription, extractInlineConstraints } from '../engine/parser';
import {
    inferHiddenDependencies,
    generateTasksFromFeatures,
    DEFAULT_TEMPLATES,
} from '../engine/inference';
import { attachAmbiguityFlags, scoreOverallAmbiguity } from '../engine/ambiguity';
import { detectContradictions } from '../engine/contradiction';
import {
    buildGraph,
    detectCycles,
    suggestCycleBreaks,
    computeCriticalPath,
    findParallelizableTasks,
    cyclesToValidationErrors,
} from '../engine/graph';
import { computeFeasibility, generateStructuralWarnings } from '../engine/feasibility';
import { generateClarifyingQuestions } from '../engine/clarify';
import { DecomposeInput, DecomposeConstraints, Warning, Task } from '../types';
import DecompositionResult from '../models/DecompositionResult';
import Template from '../models/Template';

const router = Router();

/**
 * POST /api/decompose
 *
 * Full pipeline:
 *   parse → infer features → add hidden deps → generate tasks →
 *   attach ambiguity flags → detect contradictions →
 *   build graph → compute critical path + parallelism →
 *   compute feasibility → return structured output
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { description, constraints: explicitConstraints = {} } = req.body as DecomposeInput;

        // ── Input validation ──────────────────────────────────────────────────────
        if (!description || typeof description !== 'string') {
            return res.status(400).json({
                error: 'MISSING_DESCRIPTION',
                message: '`description` is required and must be a string.',
            });
        }
        if (description.trim().length < 3) {
            return res.status(400).json({
                error: 'DESCRIPTION_TOO_SHORT',
                message: 'Description must be at least 3 characters.',
            });
        }

        // ── Step 1: Parse ─────────────────────────────────────────────────────────
        const parsed = parseDescription(description);

        // Merge inline constraints with explicit ones (explicit takes precedence)
        const constraints: DecomposeConstraints = {
            ...parsed.inlineConstraints,
            ...explicitConstraints,
        };

        // ── Step 2: Infer features (including hidden dependencies) ────────────────
        const { expandedFeatures, inferredFeatures } = inferHiddenDependencies(parsed.features);

        // ── Step 3: Load DB templates (best-effort; fall back to defaults) ─────────
        let dbTemplates = DEFAULT_TEMPLATES;
        try {
            const dbDocs = await Template.find({ feature: { $in: expandedFeatures } }).lean();
            if (dbDocs.length > 0) {
                dbTemplates = dbDocs.map((doc) => ({
                    feature: doc.feature,
                    tasks: doc.tasks,
                }));
            }
        } catch (_dbErr) {
            // DB unavailable — silently use defaults. Logged at connection time.
        }

        // ── Step 4: Generate tasks ─────────────────────────────────────────────────
        let tasks = generateTasksFromFeatures(expandedFeatures, dbTemplates);

        // ── Step 5: Cap tasks at maxTasks (keep highest priority) ─────────────────
        const originalTaskCount = tasks.length;
        if (constraints.maxTasks !== undefined && tasks.length > constraints.maxTasks) {
            // Sort by priority ascending (1 = highest), then slice
            tasks = tasks
                .sort((a, b) => a.priority - b.priority)
                .slice(0, constraints.maxTasks);
        }

        // ── Step 6: Attach ambiguity flags ────────────────────────────────────────
        tasks = attachAmbiguityFlags(tasks, description);

        // ── Step 7: Detect contradictions ─────────────────────────────────────────
        const conflicts = detectContradictions(description, expandedFeatures);

        // ── Step 8: Build dependency graph ────────────────────────────────────────
        const { graph, referenceErrors } = buildGraph(tasks);
        const cycles = detectCycles(graph);
        const cycleSuggestions = suggestCycleBreaks(cycles, tasks);

        // Add cycle conflicts to the conflict list
        const cycleErrors = cyclesToValidationErrors(cycles, tasks, cycleSuggestions);
        for (const cycleErr of cycleErrors) {
            conflicts.push({
                type: 'dependency-cycle',
                description: cycleErr.message,
                suggestion: cycleErr.detail ?? 'Remove the circular dependency.',
                affectedFeatures: [],
            });
        }

        // ── Step 9: Compute critical path and parallelism ─────────────────────────
        const criticalPathResult = computeCriticalPath(tasks, graph);
        const parallelizableGroups = findParallelizableTasks(tasks, graph);

        const criticalPathHours = criticalPathResult.totalHours;
        const criticalPathDays =
            constraints.hoursPerDay && constraints.hoursPerDay > 0
                ? parseFloat((criticalPathHours / constraints.hoursPerDay).toFixed(2))
                : null;

        // ── Step 10: Compute feasibility ──────────────────────────────────────────
        const taskHours = tasks.map((t) => t.estimatedHours);
        const feasibility = computeFeasibility(taskHours, criticalPathHours, constraints);

        // ── Step 11: Gather all warnings ──────────────────────────────────────────
        const structuralWarnings = generateStructuralWarnings(
            originalTaskCount,
            constraints.maxTasks,
            inferredFeatures.length
        );

        // Reference errors from graph building (dangling dep IDs)
        const refWarnings: Warning[] = referenceErrors.map((e) => ({
            code: 'SCOPE_TOO_LARGE' as const,
            message: e.message,
            severity: 'medium' as const,
        }));

        const allWarnings: Warning[] = [
            ...feasibility.warnings,
            ...structuralWarnings,
            ...refWarnings,
        ];

        // ── Step 12: Clarifying questions if ambiguity is high ───────────────────
        const overallAmbiguity = scoreOverallAmbiguity(description);
        let clarifyingQuestions = undefined;
        if (overallAmbiguity < 0.5 || conflicts.length > 1) {
            clarifyingQuestions = generateClarifyingQuestions(
                description,
                constraints,
                expandedFeatures,
                overallAmbiguity
            );
        }

        // ── Step 13: Persist result (best-effort) ─────────────────────────────────
        try {
            await DecompositionResult.create({
                inputDescription: description,
                inputConstraints: constraints,
                tasks,
                conflicts,
                feasibilityScore: feasibility.score,
                warnings: allWarnings,
                meta: {
                    detectedFeatures: expandedFeatures,
                    totalEstimatedHours: feasibility.totalEffortHours,
                    criticalPathHours,
                    parallelizableGroups,
                    availableCapacityHours: feasibility.availableCapacityHours,
                    inferredConstraints: parsed.inlineConstraints,
                },
            });
        } catch (_saveErr) {
            // Non-fatal: result still returned even if save fails
        }

        // ── Response ──────────────────────────────────────────────────────────────
        return res.status(200).json({
            tasks,
            conflicts,
            feasibilityScore: feasibility.score,
            warnings: allWarnings,
            clarifyingQuestions,
            meta: {
                detectedFeatures: expandedFeatures,
                inferredFeatures,
                totalEstimatedHours: feasibility.totalEffortHours,
                criticalPathHours,
                criticalPathDays,
                parallelizableGroups,
                availableCapacityHours: feasibility.availableCapacityHours,
                marginOfFailure: feasibility.marginOfFailure,
                overallAmbiguityScore: overallAmbiguity,
                inferredConstraints: parsed.inlineConstraints,
            },
        });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[/api/decompose] error:', err);
        return res.status(500).json({
            error: 'INTERNAL_ERROR',
            message,
        });
    }
});

export default router;
