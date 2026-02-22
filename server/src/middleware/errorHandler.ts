import { Request, Response, NextFunction } from 'express';

/**
 * Global error handler middleware.
 * Must be registered AFTER all routes.
 * Returns structured JSON errors — never plain text.
 */
export function errorHandler(
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    const isDev = process.env.NODE_ENV !== 'production';

    if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({
            error: 'MALFORMED_JSON',
            message: 'Request body contains invalid JSON.',
        });
        return;
    }

    const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
    const stack = isDev && err instanceof Error ? err.stack : undefined;

    console.error('[GlobalErrorHandler]', err);

    res.status(500).json({
        error: 'INTERNAL_ERROR',
        message,
        ...(stack ? { stack } : {}),
    });
}

/**
 * 404 handler for unknown routes.
 */
export function notFoundHandler(req: Request, res: Response): void {
    res.status(404).json({
        error: 'NOT_FOUND',
        message: `Route ${req.method} ${req.path} does not exist.`,
    });
}

/**
 * Request logger middleware.
 */
export function requestLogger(req: Request, _res: Response, next: NextFunction): void {
    const ts = new Date().toISOString();
    console.log(`[${ts}] ${req.method} ${req.path}`);
    next();
}
