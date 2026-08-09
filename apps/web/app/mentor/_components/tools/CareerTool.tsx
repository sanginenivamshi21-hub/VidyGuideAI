'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Compass, Loader2, AlertCircle } from 'lucide-react';

interface CareerToolProps {
  onComplete: (text: string) => void;
}

export default function CareerTool({ onComplete }: CareerToolProps) {
  const [skills, setSkills] = useState('');
  const [education, setEducation] = useState('');
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!skills.trim() || !education.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api('/career', {
        method: 'POST',
        body: {
          skills,
          interests: goal,
          education,
          education_level: education,
          goal,
          reply_language: 'en',
        },
      });
      const result = data.career_suggestions || data.response || '';
      const header = '## 💼 Career Guidance Report\n\nBased on your profile, here\'s a personalized career roadmap:\n\n---\n\n';
      onComplete(header + result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Tell me about your background and goals, and I'll create a personalized career roadmap.
      </p>
      <div className="flex flex-col gap-2">
        <label className="label">Your Skills</label>
        <input
          value={skills}
          onChange={(e) => setSkills(e.target.value)}
          placeholder="e.g., Python, JavaScript, Communication, Leadership"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="label">Education</label>
        <input
          value={education}
          onChange={(e) => setEducation(e.target.value)}
          placeholder="e.g., B.Tech Computer Science, Class 12 PCM"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="label">Career Goal</label>
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="e.g., Want to become a software engineer at Google"
          rows={2}
          className="input-field resize-none"
        />
      </div>
      {error && (
        <div className="alert alert-error">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </div>
      )}
      <button
        onClick={handleSubmit}
        disabled={loading || !skills.trim() || !education.trim()}
        className="btn btn-primary w-full py-3"
      >
        {loading ? (
          <><Loader2 size={16} className="animate-spin" /> Generating Roadmap...</>
        ) : (
          <><Compass size={16} /> Get Career Guidance</>
        )}
      </button>
    </div>
  );
}
