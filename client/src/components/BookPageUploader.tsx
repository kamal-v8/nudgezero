import { useRef, useState } from 'react';
import { BookOpen, Loader2, Upload } from 'lucide-react';

interface BookPageUploaderProps {
  disabled?: boolean;
  onUpload: (file: File, note: string) => Promise<void>;
}

export function BookPageUploader({ disabled = false, onUpload }: BookPageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await onUpload(file, note);
      setNote('');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
          <BookOpen className="h-4 w-4 text-zinc-400" />
          <span>Books Mode · Document AI</span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">max 3 pages</span>
      </div>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional note (e.g. Ch 4 — forgot where I stopped)"
        className="mt-2.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
      />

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
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-400 hover:bg-zinc-900 disabled:opacity-50"
      >
        {uploading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Parsing pages &amp; building audio recap...
          </>
        ) : (
          <>
            <Upload className="h-3.5 w-3.5" />
            Upload PDF or page photo
          </>
        )}
      </button>
    </div>
  );
}
