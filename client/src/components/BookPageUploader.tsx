import { useRef, useState } from 'react';
import { BookOpen, Loader2, Paperclip, Upload } from 'lucide-react';
import type { NudgeResponse } from '../types';
import { CloudLoader } from './CloudLoader';

interface BookPageUploaderProps {
  disabled?: boolean;
  languageCode: string;
  compact?: boolean;
  onResult: (payload: NudgeResponse) => void;
  onError: (msg: string) => void;
  onStatusChange?: (status: string | null) => void;
  onUserGesture?: () => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const STEPS = [
  { id: 'uploading', label: 'Uploading page' },
  { id: 'extracting', label: 'Extracting text with Document AI' },
  { id: 'recapping', label: 'Writing 60-second recap' },
  { id: 'synthesizing', label: 'Synthesizing voice nudge' },
];

export function BookPageUploader({
  disabled = false,
  languageCode,
  compact = false,
  onResult,
  onError,
  onStatusChange,
  onUserGesture,
}: BookPageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [stage, setStage] = useState<string>('uploading');
  const [stageLabel, setStageLabel] = useState<string>('');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    onUserGesture?.();

    if (file.size > MAX_BYTES) {
      onError('File exceeds 10 MB. Upload up to 3 pages or a smaller photo.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    setStage('uploading');
    setStageLabel('Uploading page');
    onStatusChange?.('Uploading page');

    try {
      const form = new FormData();
      form.append('file', file);
      form.append('languageCode', languageCode === 'auto' ? 'en-IN' : languageCode);

      const res = await fetch('/api/books/analyze-stream', { method: 'POST', body: form });
      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => '');
        throw new Error(text || 'Could not read that file. Try another page.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const eventLine = frame.split('\n').find((l) => l.startsWith('event: '));
          const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(7).trim();
          const data = JSON.parse(dataLine.slice(6));

          if (eventName === 'progress') {
            setStage(data.stage || 'extracting');
            setStageLabel(data.label || '');
            onStatusChange?.(data.label || 'Reading page');
          } else if (eventName === 'done') {
            onResult(data as NudgeResponse);
          } else if (eventName === 'error') {
            throw new Error(data.error || 'Could not extract text from that page.');
          }
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Book upload failed.');
    } finally {
      setUploading(false);
      setStage('uploading');
      setStageLabel('');
      onStatusChange?.(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  if (compact) {
    return (
      <>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          title="Attach book PDF or page photo (up to 3 pages)"
          aria-label="Attach PDF or page photo"
          className="flex h-10 w-10 items-center justify-center rounded-full transition disabled:opacity-40"
          style={{ color: uploading ? 'var(--nz-accent)' : 'var(--nz-ink-muted)' }}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.6} />
          ) : (
            <Paperclip className="h-4 w-4" strokeWidth={1.6} />
          )}
        </button>
      </>
    );
  }

  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.id === stage));

  return (
    <div className="nz-surface p-4 animate-rise">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center justify-center gap-1.5 border border-dashed px-4 py-4 text-center transition disabled:opacity-60 sm:gap-2 sm:py-6"
        style={{
          borderColor: 'var(--nz-border-strong)',
          borderRadius: 'var(--nz-radius)',
          background: 'var(--nz-surface-elevated)',
        }}
      >
        {uploading ? (
          <>
            <CloudLoader size={68} label={stageLabel || 'Reading page'} />
            <span className="text-[14px] font-medium" style={{ color: 'var(--nz-ink)' }}>
              {stageLabel || 'Reading page'}
            </span>
          </>
        ) : (
          <>
            <div className="nz-accent-badge flex h-9 w-9 items-center justify-center sm:h-10 sm:w-10">
              <BookOpen className="h-4 w-4" strokeWidth={1.6} />
            </div>
            <span className="text-[13.5px] font-medium sm:text-[14px]" style={{ color: 'var(--nz-ink)' }}>
              Upload book PDF or page photo
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
              <Upload className="h-3 w-3 shrink-0" strokeWidth={1.6} />
              <span>Up to 3 pages for a 60s recap</span>
            </span>
          </>
        )}
      </button>

      {uploading && (
        <div className="mt-4 space-y-2">
          {STEPS.map((s, idx) => {
            const active = idx === activeIdx;
            const done = idx < activeIdx;
            return (
              <div key={s.id} className="flex items-center gap-2.5">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    background: active ? 'var(--nz-accent)' : done ? 'var(--nz-ink)' : 'var(--nz-border)',
                  }}
                />
                <span
                  className="text-[12px]"
                  style={{
                    color: active ? 'var(--nz-ink)' : done ? 'var(--nz-ink-muted)' : 'var(--nz-ink-dim)',
                  }}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
