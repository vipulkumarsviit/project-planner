# Approach Document

This document outlines the design decisions and trade-offs made in the implementation.

## 1. Logic Design (Manual)

### The "Intelligence" vs. Logic Divide
Since the system is forbidden from calling external AI APIs, I designed the "intelligence" as a layered signal processing pipeline:
1.  **Signal Extraction (Parser)**: Extraction of features/keywords and constraints using regex.
2.  **Expansion (Inference)**: Using a ruleset to infer what the user *didn't* say (e.g., hidden dependencies).
3.  **Synthesis (Inference)**: Mapping features to sets of tasks from a managed template library.
4.  **Analysis (Ambiguity & Contradiction)**: Running rule-based conflict checks and scoring clarity.
5.  **Graph Analysis (Graph)**: Classical computer science algorithms (DFS, Topological Sort) to validate the logical structure.

### Pessimistic Feasibility
Most project planning tools are overly optimistic. I chose to implement a **pessimistic calculator**:
- **Complexity Buffer (1.3x)**: Every manual estimate is inherently optimistic.
- **Efficiency Factor (0.7x)**: Engineers do not spend 8 hours coding in an 8-hour day.
- **Margin of Failure**: Explicitly representing the gap between buffered effort and effective capacity.

## 2. AI Assistance Usage

I used my capabilities to:
-   **Structure the templates**: Generating the initial 18 feature templates with realistic tasks and estimates.
-   **Design the regex patterns**: Crafting the patterns for inline constraint extraction.
-   **Implementation Speed**: Rapidly generating boilerplate for MERN and TypeScript.

**What I modified**:
-   **Graph Correction**: I ensured cycle detection uses a robust DFS with color-marking rather than a simple visited set to correctly reconstruct multiple cycles.
-   **Conflict Suggetions**: I curated the pragmatic compromises to reflect "real senior engineer" advice (e.g., "Use typography + whitespace, not feature volume").

## 3. Trade-offs

-   **Keyword vs. Semantic**: I chose keyword mapping over more complex NLP libraries (like compromise or natural) to keep the system lightweight and the logic highly traceable (deterministic).
-   **Template-based Tasks**: The system uses templates. This means it can't "invent" a brand new task type for a project it hasn't seen, but it ensures that generated tasks are high-quality and consistent.
-   **In-Memory Fallback**: The engine is designed to work even if MongoDB is down, falling back to its internal default template set.

## 4. Future Improvements

Given more time, I would:
1.  **Dependency Weighting**: Createing dependency graph and gooing more deeper into it
2.  **Parallel Task Assignment**: Grouping parallel tasks and assigning them to different developers
3.  **Contextual Understanding**: Use a NLP model to better understand the relationship between words and phrases (e.g., distinguish "Fast API" the framework from "fast API" the requirement).
