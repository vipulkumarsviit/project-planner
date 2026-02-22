'use client';

import { useState } from 'react';
import ProjectPlannerView from '@/components/ProjectPlannerView';
import ValidateView from '@/components/ValidateView';
import ClarifyView from '@/components/ClarifyView';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'plan' | 'validate' | 'clarify'>('plan');

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Project Planner</h1>
        <nav className="main-nav">
          <button
            className={activeTab === 'plan' ? 'active' : ''}
            onClick={() => setActiveTab('plan')}
          >
            Plan
          </button>
          <button
            className={activeTab === 'validate' ? 'active' : ''}
            onClick={() => setActiveTab('validate')}
          >
            Validate
          </button>
          <button
            className={activeTab === 'clarify' ? 'active' : ''}
            onClick={() => setActiveTab('clarify')}
          >
            Clarify
          </button>
        </nav>
      </header>

      <main className="app-content">
        {activeTab === 'plan' && <ProjectPlannerView />}
        {activeTab === 'validate' && <ValidateView />}
        {activeTab === 'clarify' && <ClarifyView />}
      </main>

      <footer className="app-footer">
        <p>AI-Powered Task Decomposition (Rule-Based | Deterministic)</p>
      </footer>
    </div>
  );
}
