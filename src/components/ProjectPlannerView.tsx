'use client';

import React, { useState } from 'react';
import { projectPlannerApi } from '@/lib/api';
import { ProjectPlannerOutput, Task, Warning } from '@/types';

const ProjectPlannerView: React.FC = () => {
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<ProjectPlannerOutput | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [constraints, setConstraints] = useState({
        teamSize: 2,
        hoursPerDay: 6,
        maxTasks: 20,
        deadline: '',
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const data = await projectPlannerApi.projectPlanner(description, constraints);
            setResult(data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Failed to process project');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="view-container">
            <h2>Project Planner</h2>
            <form onSubmit={handleSubmit} className="input-form">
                <div className="form-group">
                    <label>Project Description</label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="e.g., Build an e-commerce site with user auth, product catalog, shopping cart, and payments. Launch in 2 weeks."
                        required
                        rows={6}
                    />
                </div>

                <div className="constraints-grid">
                    <div className="form-group">
                        <label>Team Size</label>
                        <input
                            type="number"
                            value={constraints.teamSize}
                            onChange={(e) => setConstraints({ ...constraints, teamSize: parseInt(e.target.value) })}
                            min={1}
                        />
                    </div>
                    <div className="form-group">
                        <label>Hours/Day</label>
                        <input
                            type="number"
                            value={constraints.hoursPerDay}
                            onChange={(e) => setConstraints({ ...constraints, hoursPerDay: parseInt(e.target.value) })}
                            min={1}
                            max={24}
                        />
                    </div>
                    <div className="form-group">
                        <label>Deadline (prose)</label>
                        <input
                            type="text"
                            value={constraints.deadline}
                            onChange={(e) => setConstraints({ ...constraints, deadline: e.target.value })}
                            placeholder="e.g. 2 weeks"
                        />
                    </div>
                </div>

                <button type="submit" disabled={loading} className="primary-btn">
                    {loading ? 'Processing...' : 'Plan Project'}
                </button>
            </form>

            {error && <div className="error-alert">{error}</div>}

            {result && (
                <div className="results-container">
                    <div className="stats-box">
                        <div className="stat card">
                            <label>Feasibility Score</label>
                            <div className="score-display">
                                <div className={`value ${result.feasibilityScore < 0.4 ? 'low' : result.feasibilityScore < 0.7 ? 'medium' : 'high'}`}>
                                    {Math.round(result.feasibilityScore * 100)}%
                                </div>
                            </div>
                        </div>
                        <div className="stat card">
                            <label>Effort (Buffered)</label>
                            <div className="value">{result.meta.totalEstimatedHours.toFixed(1)}h</div>
                        </div>
                        <div className="stat card">
                            <label>Critical Path</label>
                            <div className="value">{result.meta.criticalPathHours.toFixed(1)}h</div>
                        </div>
                        <div className="stat card">
                            <label>Total Tasks</label>
                            <div className="value">{result.tasks.length}</div>
                        </div>
                    </div>

                    {result.warnings.length > 0 && (
                        <div className="section warnings card">
                            <h3>⚠️ System Warnings</h3>
                            <div className="warning-list">
                                {result.warnings.map((w: Warning, i: number) => (
                                    <div key={i} className={`warning-card warning-${w.severity}`}>
                                        <strong>{w.code}:</strong> {w.message}
                                        {w.detail && <p className="detail">{w.detail}</p>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {result.conflicts.length > 0 && (
                        <div className="section conflicts card">
                            <h3>⚔️ Architecture Conflicts</h3>
                            <div className="conflict-list">
                                {result.conflicts.map((c: any, i: number) => (
                                    <div key={i} className="conflict-card">
                                        <h4 style={{ color: 'var(--warning)', marginBottom: '0.5rem' }}>{c.type.replace('-', ' ')}</h4>
                                        <p className="desc">{c.description}</p>
                                        <div className="suggestion-box">
                                            <strong>Engineering Suggestion:</strong> {c.suggestion}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {result.clarifyingQuestions && result.clarifyingQuestions.length > 0 && (
                        <div className="section questions card">
                            <h3>🔍 Clarification Needed</h3>
                            <div className="question-list">
                                {result.clarifyingQuestions.map((q: any, i: number) => (
                                    <div key={i} className="conflict-card" style={{ borderLeftColor: 'var(--accent)' }}>
                                        <p className="q-text" style={{ fontSize: '1.1rem', fontWeight: 600 }}>{q.text}</p>
                                        <p className="q-rationale" style={{ color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                                            <em>Impact Rationale:</em> {q.rationale}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="section tasks card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h3 style={{ margin: 0 }}>📋 Task Inventory</h3>
                            <button
                                className="copy-btn"
                                style={{ position: 'static' }}
                                onClick={() => {
                                    navigator.clipboard.writeText(JSON.stringify({ tasks: result.tasks, constraints: result.meta.inferredConstraints }, null, 2));
                                    alert('Task list JSON copied to clipboard!');
                                }}
                            >
                                Copy JSON Task List
                            </button>
                        </div>
                        <div className="table-container">
                            <table className="task-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Title & Description</th>
                                        <th>Category</th>
                                        <th>Effort</th>
                                        <th>Priority</th>
                                        <th>Uncertainty</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {result.tasks.map((t: Task) => (
                                        <tr key={t.id}>
                                            <td className="task-id">{t.id}</td>
                                            <td>
                                                <div className="task-title">{t.title}</div>
                                                <div className="task-desc">{t.description}</div>
                                                {t.dependencies.length > 0 && (
                                                    <div className="task-deps">
                                                        ↳ Depends on: {t.dependencies.map((d: string) => result.tasks.find((x: Task) => x.id === d)?.id || d).join(', ')}
                                                    </div>
                                                )}
                                            </td>
                                            <td><span className={`tag tag-${t.category}`}>{t.category}</span></td>
                                            <td style={{ fontWeight: 700 }}>{t.estimatedHours}h</td>
                                            <td><span className="priority-dot">{t.priority}</span></td>
                                            <td>
                                                {t.ambiguityFlags.length > 0 ? (
                                                    <div className="flags">
                                                        {t.ambiguityFlags.map((f, i: number) => (
                                                            <span key={i} className={`flag flag-${f.severity}`} title={f.reason}>!</span>
                                                        ))}
                                                    </div>
                                                ) : <span style={{ color: 'var(--success)' }}>✓</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ marginTop: '2rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-dim)', marginBottom: '0.5rem' }}>RAW JSON OUTPUT (PREVIEW)</label>
                            <div className="code-block" style={{ maxHeight: '300px' }}>
                                <pre>{JSON.stringify({ tasks: result.tasks.slice(0, 3) }, null, 2)}...</pre>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProjectPlannerView;
