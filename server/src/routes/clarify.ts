import { Router, Request, Response } from 'express';
import { parseDescription } from '../engine/parser';
import { inferHiddenDependencies } from '../engine/inference';
import { scoreOverallAmbiguity } from '../engine/ambiguity';
import { detectContradictions } from '../engine/contradiction';
import { generateClarifyingQuestions } from '../engine/clarify';
import { ClarifyInput, ClarifyOutput } from '../types';

const router = Router();

/**
 * POST /api/clarify
 *
 * Given a project description, returns ranked clarifying questions
 * that would resolve ambiguities. Questions are specific to the domain,
 * context-aware, and ranked by impact on feasibility and scope.
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { description, constraints = {} } = req.body as ClarifyInput;

        if (!description || typeof description !== 'string') {
            return res.status(400).json({
                error: 'MISSING_DESCRIPTION',
                message: '`description` is required and must be a string.',
            });
        }

        // Parse and detect features
        const parsed = parseDescription(description);
        const { expandedFeatures } = inferHiddenDependencies(parsed.features);

        // Score overall ambiguity
        const overallAmbiguityScore = scoreOverallAmbiguity(description);

        // Detect contradictions (some questions are triggered by them)
        const conflicts = detectContradictions(description, expandedFeatures);

        // Generate ranked questions (merging constraints with inline ones)
        const mergedConstraints = { ...parsed.inlineConstraints, ...constraints };
        const questions = generateClarifyingQuestions(
            description,
            mergedConstraints,
            expandedFeatures,
            overallAmbiguityScore
        );

        // Build a human-readable summary
        const ambiguityLabel =
            overallAmbiguityScore >= 0.7
                ? 'relatively clear'
                : overallAmbiguityScore >= 0.4
                    ? 'moderately ambiguous'
                    : 'highly ambiguous';

        const conflictSummary =
            conflicts.length > 0
                ? ` ${conflicts.length} contradiction(s) detected.`
                : '';

        const summary =
            `This description is ${ambiguityLabel} (score: ${overallAmbiguityScore}).${conflictSummary} ` +
            `${questions.length} clarifying question(s) were generated. ` +
            (questions.length > 0
                ? `Start with: "${questions[0].text.slice(0, 80)}..."`
                : 'No clarification needed for now.');

        const output: ClarifyOutput = {
            questions,
            overallAmbiguityScore,
            summary,
        };

        return res.status(200).json(output);
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[/api/clarify] error:', err);
        return res.status(500).json({
            error: 'INTERNAL_ERROR',
            message,
        });
    }
});

export default router;
