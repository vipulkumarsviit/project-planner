'use client';

import React, { useState } from 'react';
import { validateApi } from '@/lib/api';
import { ValidateOutput } from '@/types';

const ValidateView: React.FC = () => {
    const [jsonInput, setJsonInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<ValidateOutput | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleValidate = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const parsed = JSON.parse(jsonInput);
            const data = await validateApi.validate(parsed.tasks || parsed, parsed.constraints);
            setResult(data);
        } catch (err: any) {
            if (err instanceof SyntaxError) {
                setError('Invalid JSON format');
            } else {
                setError(err.response?.data?.message || 'Validation failed');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="view-container">
            <h2>Task List Validation</h2>
            <p className="subtitle">Paste a task list JSON to check for cycles, critical path, and feasibility.</p>

            <form onSubmit={handleValidate} className="input-form">
                <div className="form-group">
                    <label>Task List JSON</label>
                    <textarea
                        value={jsonInput}
                        onChange={(e) => setJsonInput(e.target.value)}
                        placeholder='[{"id": "t1", "title": "...", "dependencies": []}, ...]'
                        required
                        rows={10}
                        className="code-textarea"
                        style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}
                    />
                </div>
                <button type="submit" disabled={loading} className="primary-btn">
                    {loading ? 'Validating...' : '🔍 Validate Task List'}
                </button>
            </form>

            {error && <div className="error-alert">{error}</div>}

            {result && (
                <div className="results-container">
                    <div className={`status-banner ${result.isValid ? 'success' : 'failure'}`} style={{
                        padding: '1.5rem',
                        borderRadius: '12px',
                        marginBottom: '2rem',
                        fontSize: '1.2rem',
                        fontWeight: 700,
                        textAlign: 'center',
                        background: result.isValid ? 'hsla(142, 70%, 55%, 0.1)' : 'hsla(0, 84%, 60%, 0.1)',
                        color: result.isValid ? 'var(--success)' : 'var(--danger)',
                        border: `1px solid ${result.isValid ? 'var(--success)' : 'var(--danger)'}`
                    }}>
                        {result.isValid ? '✅ Task List is Logically Consistent' : '❌ Validation Errors Found'}
                    </div>

                    {result.errors.length > 0 && (
                        <div className="section errors">
                            <h3>Logic Errors</h3>
                            <ul className="error-list">
                                {result.errors.map((err, i: number) => (
                                    <li key={i} className="error-item">
                                        <strong>{err.code}:</strong> {err.message}
                                        {err.detail && <p className="detail">{err.detail}</p>}
                                        <div className="affected">Affected: {err.affectedTaskIds.join(', ')}</div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="stats-box">
                        <div className="stat card">
                            <label>Critical Path</label>
                            <div className="value">{result.criticalPath.totalHours}h</div>
                        </div>
                        <div className="stat card">
                            <label>Parallel Groups</label>
                            <div className="value">{result.parallelizableGroups.length}</div>
                        </div>
                        <div className="stat card">
                            <label>Feasibility</label>
                            <div className="value">{Math.round(result.feasibility.score * 100)}%</div>
                        </div>
                    </div>

                    <div className="section card">
                        <h3 style={{ marginBottom: '1.5rem' }}>⛓️ Critical Path Sequence</h3>
                        <div className="path-display" style={{ background: 'hsla(222, 47%, 10%, 0.5)', border: '1px solid var(--border-light)' }}>
                            {result.criticalPath.taskIds.map((id: string, i: number) => (
                                <React.Fragment key={id}>
                                    <span className="path-node" style={{ background: 'var(--primary)', color: 'white', fontWeight: 700 }}>{id}</span>
                                    {i < result.criticalPath.taskIds.length - 1 && <span className="path-arrow" style={{ color: 'var(--text-dim)' }}>→</span>}
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ValidateView;
