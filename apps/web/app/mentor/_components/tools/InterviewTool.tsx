'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Briefcase, Loader2, AlertCircle } from 'lucide-react';

interface InterviewToolProps {
  onComplete: (text: string) => void;
}

export default function InterviewTool({ onComplete }: InterviewToolProps) {
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [skills, setSkills] = useState('');
  const [difficulty, setDifficulty] = useState('Medium');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!role.trim() || !skills.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api('/mentor/interview', {
        method: 'POST',
        body: {
          role,
          company: company || 'General',
          experience_level: 'Entry Level',
          skills,
          difficulty,
          temperature: 0.8,
        },
      });
      const questions = data.questions || [];
      const formatted = questions.map((q: string, i: number) => `**Q${i + 1}.** ${q}`).join('\n\n');
      const header = `## 🎤 Interview Practice: ${role}\n\nHere are ${difficulty} difficulty questions${company ? ` for ${company}` : ''}:\n\n---\n\n`;
      onComplete(header + formatted + '\n\n---\n\nWant to answer these? Reply with your answers and I\'ll provide feedback!');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Configure your interview practice session. I'll generate realistic questions based on your target role.
      </p>
      <div className="flex flex-col gap-2">
        <label className="label">Target Role</label>
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="e.g., Software Engineer, Data Analyst"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="label">Target Company (optional)</label>
        <input
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="e.g., Google, TCS, Microsoft"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="label">Key Skills</label>
        <input
          value={skills}
          onChange={(e) => setSkills(e.target.value)}
          placeholder="e.g., React, Python, SQL, System Design"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="label">Difficulty</label>
        <div className="flex gap-2">
          {['Easy', 'Medium', 'Hard'].map((d) => (
            <button
              key={d}
              onClick={() => setDifficulty(d)}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all border tab-btn ${
                difficulty === d
                  ? 'btn-soft'
                  : 'btn-secondary'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <div className="alert alert-error">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </div>
      )}
      <button
        onClick={handleSubmit}
        disabled={loading || !role.trim() || !skills.trim()}
        className="btn btn-primary w-full py-3"
      >
        {loading ? (
          <><Loader2 size={16} className="animate-spin" /> Generating Questions...</>
        ) : (
          <><Briefcase size={16} /> Generate Questions</>
        )}
      </button>
    </div>
  );
}
