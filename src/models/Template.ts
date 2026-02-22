import mongoose, { Document, Schema, models, model } from 'mongoose';
import { TaskCategory } from '@/types/index';

// TemplateTask sub-schema
const templateTaskSchema = new Schema(
    {
        title: { type: String, required: true },
        description: { type: String, required: true },
        estimatedHours: { type: Number, required: true, min: 0.5 },
        category: {
            type: String,
            required: true,
            enum: [
                'setup', 'backend', 'frontend', 'database', 'auth',
                'infrastructure', 'testing', 'devops', 'design', 'integration', 'unknown'
            ],
        },
        dependsOnFeatures: [{ type: String }], // feature names
        intraFeatureDeps: [{ type: String }],  // titles within the same feature
        priority: { type: Number, required: true, min: 1 },
    },
    { _id: false }
);

export interface ITemplate extends Document {
    feature: string;
    displayName: string;
    keywords: string[]; // keywords that trigger this template
    tasks: {
        title: string;
        description: string;
        estimatedHours: number;
        category: TaskCategory;
        dependsOnFeatures: string[];
        intraFeatureDeps: string[];
        priority: number;
    }[];
    createdAt: Date;
    updatedAt: Date;
}

const templateSchema = new Schema<ITemplate>(
    {
        feature: { type: String, required: true, unique: true, index: true },
        displayName: { type: String, required: true },
        keywords: [{ type: String, lowercase: true }],
        tasks: [templateTaskSchema],
    },
    { timestamps: true }
);

export default models.Template || model<ITemplate>('Template', templateSchema);
