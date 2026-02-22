'use client';

import React, { useState } from 'react';
import { clarifyApi } from '@/lib/api';
import { ClarifyOutput } from '@/types';

const ClarifyView: React.FC = () => {
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<ClarifyOutput | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleClarify = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const data = await clarifyApi.clarify(description);
            setResult(data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Failed to generate questions');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="view-container">
            <h2>Requirement Clarification</h2>
            <p className="subtitle">Identify ambiguities and get high-impact questions to resolve them.</p>

            <form onSubmit={handleClarify} className="input-form">
                <div className="form-group">
                    <label>Project Description</label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Paste your ambiguous project description here..."
                        required
                        rows={6}
                    />
                </div>
                <button type="submit" disabled={loading} className="primary-btn">
                    {loading ? 'Analyzing...' : 'Generate Clarifying Questions'}
                </button>
            </form>

            {error && <div className="error-alert">{error}</div>}

            {result && (
                <div className="results-container">
                    <div className="ambiguity-summary card" style={{ textAlign: 'center', padding: '2rem' }}>
                        <div style={{ fontSize: '1.2rem', color: 'var(--text-dim)', marginBottom: '1rem' }}>Overall Ambiguity Level</div>
                        <div className={`score-label ${result.overallAmbiguityScore < 0.4 ? 'high' : result.overallAmbiguityScore < 0.7 ? 'medium' : 'low'}`} style={{
                            fontSize: '2.5rem',
                            fontWeight: 800,
                            color: result.overallAmbiguityScore < 0.4 ? 'var(--danger)' : result.overallAmbiguityScore < 0.7 ? 'var(--warning)' : 'var(--success)',
                            marginBottom: '1rem'
                        }}>
                            {result.overallAmbiguityScore < 0.4 ? 'Critical' : result.overallAmbiguityScore < 0.7 ? 'Significant' : 'Low'}
                        </div>
                        <p className="summary-text" style={{ fontSize: '1.1rem', maxWidth: '600px', margin: '0 auto' }}>{result.summary}</p>
                    </div>

                    <div className="section card">
                        <h3 style={{ marginBottom: '2rem' }}>Ranked Engineering Questions</h3>
                        <div className="question-stack">
                            {result.questions.map((q) => (
                                <div key={q.id} className="question-card card">
                                    <div className="q-header">
                                        <div className="q-impact-badge">
                                            Impact: {Math.round(q.impactScore * 100)}%
                                        </div>
                                        <div className="q-category-tag">
                                            {q.category}
                                        </div>
                                    </div>

                                    <div className="q-body">
                                        {q.text}
                                    </div>

                                    <div className="q-rationale-box">
                                        <span className="q-rationale-label">Engineering Rationale</span>
                                        <p style={{ margin: 0, color: 'var(--text-dim)', fontSize: '0.95rem' }}>{q.rationale}</p>
                                    </div>

                                    <div className="q-areas-flex">
                                        {q.affectedAreas.map((a: string) => (
                                            <span key={a} className="area-tag">{a}</span>
                                        ))}
                                    </div>
                                </div>
                            ))}
                            {result.questions.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '2rem' }}>No specific issues detected. Description seems clear.</p>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ClarifyView;
