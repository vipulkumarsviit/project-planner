/**
 * seed.ts
 *
 * Seeds MongoDB with decomposition templates and pattern mappings.
 * Run with: ts-node data/seed.ts
 * Safe to re-run — uses upsert to avoid duplicates.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Template from '../src/models/Template';
import { DEFAULT_TEMPLATES } from '../src/engine/inference';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/decompose';

async function seed(): Promise<void> {
    console.log('[Seed] Connecting to MongoDB:', MONGODB_URI);
    await mongoose.connect(MONGODB_URI);
    console.log('[Seed] Connected.');

    let upserted = 0;
    let skipped = 0;

    for (const template of DEFAULT_TEMPLATES) {
        try {
            const result = await Template.findOneAndUpdate(
                { feature: template.feature },
                {
                    $set: {
                        feature: template.feature,
                        displayName: capitalize(template.feature),
                        keywords: [], // populated per feature if needed
                        tasks: template.tasks,
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`[Seed] Upserted template: ${result.feature} (${result.tasks.length} tasks)`);
            upserted++;
        } catch (err) {
            console.error(`[Seed] Failed to upsert "${template.feature}":`, err);
            skipped++;
        }
    }

    console.log(`\n[Seed] Done. ${upserted} upserted, ${skipped} skipped.`);
    await mongoose.disconnect();
}

function capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
}

seed().catch((err) => {
    console.error('[Seed] Fatal error:', err);
    process.exit(1);
});
