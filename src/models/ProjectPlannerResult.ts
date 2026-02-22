import mongoose, { Document, Schema, models, model } from 'mongoose';

export interface IProjectPlannerResult extends Document {
    inputDescription: string;
    inputConstraints: Record<string, unknown>;
    tasks: unknown[];
    conflicts: unknown[];
    feasibilityScore: number;
    warnings: unknown[];
    meta: Record<string, unknown>;
    createdAt: Date;
}

const decompositionResultSchema = new Schema<IProjectPlannerResult>(
    {
        inputDescription: { type: String, required: true },
        inputConstraints: { type: Schema.Types.Mixed, default: {} },
        tasks: [{ type: Schema.Types.Mixed }],
        conflicts: [{ type: Schema.Types.Mixed }],
        feasibilityScore: { type: Number, min: 0, max: 1 },
        warnings: [{ type: Schema.Types.Mixed }],
        meta: { type: Schema.Types.Mixed, default: {} },
    },
    { timestamps: true }
);

// Index for quick lookup by description (for caching similar requests)
decompositionResultSchema.index({ inputDescription: 'text' });

export default models.ProjectPlannerResult || model<IProjectPlannerResult>('ProjectPlannerResult', decompositionResultSchema);
