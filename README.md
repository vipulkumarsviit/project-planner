# Task Decomposition Engine

An AI-powered (but deterministic!) logic engine that decomposes complex, messy project descriptions into atomic, actionable tasks using the MERN stack and TypeScript.

## Core Features

- **Heuristic Decomposition**: Extracts features and constraints from free-text descriptions.
- **Hidden Dependency Inference**: Automatically adds necessary foundational tasks (e.g., adds `Auth` and `Database` if `Payments` is mentioned).
- **Ambiguity Scoring**: Ranks requirement clarity from 0-1 and flags vague adjectives/phrases.
- **Contradiction Detection**: Identifies conflicting requirements (e.g., "fast" vs. "premium") and suggests pragmatic compromises.
- **Graph Algorithm Suite**: Detects circular dependencies, computes the critical path, and identifies parallelizable tasks.
- **Pessimistic Feasibility**: Calculates project feasibility based on buffered effort vs. available capacity.

## Tech Stack

- **Backend**: Node.js, Express, TypeScript, Mongoose
- **Database**: MongoDB
- **Frontend**: React (Vite), TypeScript, vanilla CSS
- **Logic**: Rule-based system, Graph algorithms (DFS, Kahn's), Heuristic pattern matching.

## Getting Started

### Prerequisites

- Node.js (v18+)
- MongoDB (running locally on port 27017)

### Running with Docker (Recommended)

The easiest way to run the entire stack is using Docker Compose:

1. Ensure you have **Docker** and **Docker Compose** installed.
2. From the root directory, run:
   ```bash
   docker-compose up --build
   ```
3. Once the build completes and the services are up:
   - **Frontend**: `http://localhost:3000`
   - **Backend**: `http://localhost:5001`
   - **MongoDB**: `localhost:27017`

### Manual Installation
   ```bash
   cd server
   npm install
   cp .env.example .env
   npm run seed  # Seed the database with task templates
   npm run dev
   ```
3. **Frontend Setup**:
   ```bash
   cd client
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173` in your browser.

## Logic Overview

### 1. Parsing & Extraction
The parser uses a combination of keyword dictionaries and regex patterns to identify 22+ feature groups and extract inline constraints like "2 weeks" or "team of 3" from prose.

### 2. Dependency Resolution
The engine builds an adjacency list from tasks. It uses a DFS-based cycle detection algorithm with color-marking and suggests cycle breaks by preferring to maintain foundational infrastructure stability.

### 3. Feasibility Calculation
The engine applies a `1.3x` complexity buffer to all tasks and assumes a `70%` engineering efficiency factor. It compares this buffered effort against total capacity (`teamSize * hoursPerDay * daysUntilDeadline`) to produce a realistic (pessimistic) score.

## Known Limitations

- **Syntactic Parsing**: The engine relies on keyword matching rather than full semantic understanding.
- **Complex Grammar**: Very complex sentence structures might cause keywords to be missed or constraints to be misassociated.
- **Static Templates**: Tasks are generated from predefined templates. While extensible via MongoDB, the system is less flexible than a LLM for entirely novel project types.
