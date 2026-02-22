import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import { errorHandler, notFoundHandler, requestLogger } from './middleware/errorHandler';
import decomposeRouter from './routes/decompose';
import validateRouter from './routes/validate';
import clarifyRouter from './routes/clarify';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT ?? '5000', 10);

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({
    origin: process.env.CLIENT_ORIGIN ?? '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/decompose', decomposeRouter);
app.use('/api/validate', validateRouter);
app.use('/api/clarify', clarifyRouter);

// ── Error handling (must be last) ─────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
async function main(): Promise<void> {
    await connectDB();
    app.listen(PORT, () => {
        console.log(`[Server] Running on http://localhost:${PORT}`);
        console.log(`[Server] Environment: ${process.env.NODE_ENV ?? 'development'}`);
    });
}

main().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
});

export default app;
