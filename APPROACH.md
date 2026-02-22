# Engineering Approach: Project Planner Engine

This document outlines the technical strategy and logic behind the Project Planner project decomposition engine.

## 1. The Decomposition Pipeline

The engine follows a multi-stage pipeline to transform raw text into a structured project plan:

1.  **Parsing & Tokenization**: Raw input is normalized and tokenized to extract key features and inline constraints (e.g., "launch in 2 weeks", "team of 3").
2.  **Feature Inference**: The engine uses a library of templates to expand a single feature (e.g., "auth") into a set of necessary tasks (e.g., "Setup JWT", "Define User Model").
3.  **Dependency Resolution**: Features often have hidden dependencies (e.g., "payments" depends on "auth"). The engine automatically injects these missing requirements.
4.  **Ambiguity Scoring**: A heuristic-based approach scans for vague language and gaps in requirements to provide an "Ambiguity Score."
5.  **Conflict Detection**: Identifies "iron triangle" conflicts (e.g., small team + large scope + tight deadline) and architectural contradictions.

## 2. Graph Theory & Validation

Tasks are treated as nodes in a Directed Acyclic Graph (DAG):
- **Cycle Detection**: Prevents logical deadlocks where tasks depend on each other.
- **Critical Path Analysis**: Identifies the longest sequence of dependent tasks to determine the minimum project duration.
- **Parallelism**: Groups tasks that have no mutual dependencies, optimizing for team distribution.

## 3. Migration to Unified Next.js

The project was migrated from a distributed architecture (Vite frontend + Express backend) to a **Unified Next.js** application.

### Why Next.js?
- **Unified Types**: Shared TypeScript interfaces across API routes and UI components prevent "drift."
- **Server Components**: Leverages the power of server-side logic while maintaining a highly interactive UI.
- **Simplified Deployment**: One single environment to manage, deploy, and scale.
- **Optimized Performance**: Next.js's built-in optimizations for images, fonts, and scripts provide a premium user experience.

## 4. Persistence Layer

We use MongoDB with Mongoose for storing decomposition results and project templates.
- **Singleton Pattern**: The database connection is managed as a singleton in `src/lib/mongodb.ts` to ensure stability during the Next.js hot-reload development cycle.
- **Best-Effort DB**: The engine is designed to fall back gracefully to in-memory defaults if the database is unavailable, ensuring the tool remains functional even in restricted environments.

## 5. UI/UX Philosophy

The interface is built to feel premium and responsive:
- **Glassmorphism & Gradients**: Modern aesthetics that reflect a "state-of-the-art" engineering tool.
- **Micro-animations**: Subtle feedback on submission and validation.
- **Responsive Layout**: Designed for high-density engineering work, providing data-rich views without overcrowding.
