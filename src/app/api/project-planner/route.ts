import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { parseDescription } from '@/engine/parser';
import {
    inferHiddenDependencies,
    generateTasksFromFeatures,
    DEFAULT_TEMPLATES,
} from '@/engine/inference';
import { attachAmbiguityFlags, scoreOverallAmbiguity } from '@/engine/ambiguity';
import { detectContradictions } from '@/engine/contradiction';
import {
    buildGraph,
    detectCycles,
    suggestCycleBreaks,
    computeCriticalPath,
    findParallelizableTasks,
    cyclesToValidationErrors,
} from '@/engine/graph';
import { computeFeasibility, generateStructuralWarnings } from '@/engine/feasibility';
import { generateClarifyingQuestions } from '@/engine/clarify';
import { ProjectPlannerInput, ProjectPlannerConstraints, Warning, ProjectPlannerOutput } from '@/types';
import ProjectPlannerResult from '@/models/ProjectPlannerResult';
import Template from '@/models/Template';

export async function POST(req: NextRequest) {
    try {
        await connectDB();
        const body = await req.json() as ProjectPlannerInput;
        const { description, constraints: explicitConstraints = {} } = body;

        // ── Input validation ──────────────────────────────────────────────────────
        if (!description || typeof description !== 'string') {
            return NextResponse.json({
                error: 'MISSING_DESCRIPTION',
                message: '`description` is required and must be a string.',
            }, { status: 400 });
        }
        if (description.trim().length < 3) {
            return NextResponse.json({
                error: 'DESCRIPTION_TOO_SHORT',
                message: 'Description must be at least 3 characters.',
            }, { status: 400 });
        }

        // ── Step 1: Parse ─────────────────────────────────────────────────────────
        const parsed = parseDescription(description);

        // Merge inline constraints with explicit ones (explicit takes precedence)
        const constraints: ProjectPlannerConstraints = {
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
                dbTemplates = dbDocs.map((doc: any) => ({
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
            await ProjectPlannerResult.create({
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

        // ── Output ──────────────────────────────────────────────────────────────
        return NextResponse.json({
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
        console.error('[/api/project-planner] error:', err);
        return NextResponse.json({
            error: 'INTERNAL_ERROR',
            message,
        }, { status: 500 });
    }
}
