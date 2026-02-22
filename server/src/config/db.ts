import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/decompose';

export async function connectDB(): Promise<void> {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('[DB] Connected to MongoDB:', MONGODB_URI);
    } catch (error) {
        console.error('[DB] Connection failed:', error);
        // Do not crash on DB failure — templates fall back to in-memory defaults
        console.warn('[DB] Falling back to in-memory template store');
    }
}

// Graceful shutdown
process.on('SIGINT', async () => {
    await mongoose.connection.close();
    console.log('[DB] Connection closed on SIGINT');
    process.exit(0);
});
