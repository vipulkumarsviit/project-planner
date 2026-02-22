# Project Planner — Smart Project Decomposition Engine

Project Planner is a powerful tool designed to transform high-level project descriptions into structured, engineering-ready task lists. It identifies hidden dependencies, detects architectural contradictions, and provides feasibility scores using a sophisticated inference engine.

## 🚀 Unified Next.js Architecture

The project has been migrated from a separate Vite/Express setup to a unified **Next.js 15** application. This single-codebase approach enhances performance, simplifies deployment, and provides a seamless developer experience.

### Key Features
- **Project Decomposition**: Convert prose descriptions into granular tasks using a keyword-based inference engine.
- **Task Validation**: Detect circular dependencies, compute critical paths, and identify parallelizable work groups.
- **Requirement Clarification**: Automatically identify ambiguities and generate high-impact engineering questions.
- **Feasibility Analysis**: Real-time scoring of project timelines based on team size and available capacity.

## 🛠️ Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Database**: MongoDB (via Mongoose)
- **API**: Next.js Route Handlers

## 🏁 Getting Started

### Prerequisites
- Node.js (v18+)
- MongoDB (running locally or a connection string)

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up environment variables (copy `.env.example` to `.env`):
   ```
   MONGODB_URI=mongodb://localhost:27017/project-planner
   ```

### Running Locally
Run the development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## 📖 Learn More
For a deep dive into the engineering logic behind Project Planner, check out [APPROACH.md](./APPROACH.md).
