import { useState } from 'react'
import './App.css'
import DecomposeView from './components/DecomposeView'
import ValidateView from './components/ValidateView'
import ClarifyView from './components/ClarifyView'

function App() {
  const [activeTab, setActiveTab] = useState<'decompose' | 'validate' | 'clarify'>('decompose')

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Task Decomposition Engine</h1>
        <nav className="main-nav">
          <button
            className={activeTab === 'decompose' ? 'active' : ''}
            onClick={() => setActiveTab('decompose')}
          >
            Decompose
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
        {activeTab === 'decompose' && <DecomposeView />}
        {activeTab === 'validate' && <ValidateView />}
        {activeTab === 'clarify' && <ClarifyView />}
      </main>

      <footer className="app-footer">
        <p>AI-Powered Task Decomposition (Rule-Based | Deterministic)</p>
      </footer>
    </div>
  )
}

export default App
