'use client';

import { useState, useRef } from 'react';
import { fetchWithAuth } from '@/lib/api';
import { ScanLine, Upload, Loader2, AlertCircle, Trash2 } from 'lucide-react';

interface OcrToolProps {
  onComplete: (text: string) => void;
}

export default function OcrTool({ onComplete }: OcrToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
  };

  const handleSubmit = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetchWithAuth('/ocr/scan', {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.message || 'OCR failed');
      const text = data.text || '(No text extracted)';
      const header = `## 🔍 OCR Results: ${file.name}\n\nI scanned your document. Here's the extracted text:\n\n---\n\n\`\`\`\n${text}\n\`\`\`\n\n---\n\nWant me to analyze this text or help you format it into a resume?`;
      onComplete(header);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Upload a scanned resume, document, or image. I'll extract the text using OCR.
      </p>
      <div
        onClick={() => inputRef.current?.click()}
        className="border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer active:scale-[0.99] hover:border-[var(--accent)]/40"
        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-input)' }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
        aria-label="Select a file to scan"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="p-3 rounded-full icon-box">
          {loading ? <Loader2 className="animate-spin" size={24} /> : <ScanLine size={24} />}
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{file ? file.name : 'Tap to select file'}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-tertiary)' }}>PDF, JPG, PNG, WebP</p>
        </div>
      </div>
      {file && !loading && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl surface-card">
          <span className="flex-1 text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{file.name}</span>
          <button onClick={() => setFile(null)} className="p-1 rounded icon-btn" style={{ color: 'var(--text-tertiary)' }} aria-label="Remove file">
            <Trash2 size={14} />
          </button>
        </div>
      )}
      {error && (
        <div className="alert alert-error">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </div>
      )}
      <button
        onClick={handleSubmit}
        disabled={loading || !file}
        className="btn btn-primary w-full py-3"
      >
        {loading ? (
          <><Loader2 size={16} className="animate-spin" /> Scanning...</>
        ) : (
          <><Upload size={16} /> Extract Text</>
        )}
      </button>
    </div>
  );
}
