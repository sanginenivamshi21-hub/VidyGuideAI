'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Upload, FileText, Check, AlertCircle, Loader2 } from 'lucide-react';

interface ResumeReviewToolProps {
  onComplete: (text: string) => void;
}

export default function ResumeReviewTool({ onComplete }: ResumeReviewToolProps) {
  const [resumeText, setResumeText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!resumeText.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api('/resume/feedback', {
        method: 'POST',
        body: { resume: resumeText, reply_language: 'en' },
      });
      const feedback = data.feedback || data.response || '';
      const header = '## 📄 Resume Review Results\n\nI analyzed your resume. Here\'s the detailed feedback:\n\n---\n\n';
      onComplete(header + feedback);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Paste your resume text below and I'll analyze it for ATS compatibility, keyword density, grammar, and provide an enhanced version.
      </p>
      <textarea
        value={resumeText}
        onChange={(e) => setResumeText(e.target.value)}
        placeholder="Paste your resume text here..."
        rows={8}
        className="input-field resize-none"
      />
      {error && (
        <div className="alert alert-error">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </div>
      )}
      <button
        onClick={handleSubmit}
        disabled={loading || !resumeText.trim()}
        className="btn btn-primary w-full py-3"
      >
        {loading ? (
          <><Loader2 size={16} className="animate-spin" /> Analyzing...</>
        ) : (
          <><FileText size={16} /> Get Resume Feedback</>
        )}
      </button>
    </div>
  );
}
