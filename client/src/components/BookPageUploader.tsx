import { useRef, useState } from 'react';
import { Loader2, Paperclip, Upload } from 'lucide-react';
import type { NudgeResponse } from '../types';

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
  { id: 'extracting', label: 'Reading text from page' },
  { id: 'recapping', label: 'Writing short recap' },
  { id: 'synthesizing', label: 'Preparing audio' },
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
          title="PDF or page photo"
          aria-label="Attach PDF or page photo"
          className="flex h-11 w-11 items-center justify-center rounded-full text-[#8E8E93] transition hover:bg-[#1D1D1D] hover:text-[#F4F4F5] disabled:opacity-40"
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
    <div className="rounded-2xl bg-[#141414] p-5">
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
        className="flex min-h-11 w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#1D1D1D] px-4 py-6 text-center transition hover:bg-[#222222] disabled:opacity-60"
      >
        {uploading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin text-[#F4F4F5]" strokeWidth={1.6} />
            <span className="text-[15px] font-medium text-[#F4F4F5]">
              {stageLabel || 'Reading page'}
            </span>
          </>
        ) : (
          <>
            <Upload className="h-5 w-5 text-[#8E8E93]" strokeWidth={1.6} />
            <span className="text-[15px] font-medium text-[#F4F4F5]">
              Upload PDF or page photo
            </span>
            <span className="text-[13px] font-normal text-[#8E8E93]">
              Up to 3 pages
            </span>
          </>
        )}
      </button>

      {uploading && (
        <div className="mt-4 space-y-1.5">
          {STEPS.map((s, idx) => {
            const active = idx === activeIdx;
            const done = idx < activeIdx;
            return (
              <p
                key={s.id}
                className={`text-[13px] font-normal ${
                  active ? 'text-[#F4F4F5]' : done ? 'text-[#8E8E93]' : 'text-[#55555A]'
                }`}
              >
                {s.label}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}
