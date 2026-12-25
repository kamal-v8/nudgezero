import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

interface FocusTimerProps {
  initialSeconds: number;
  label?: string;
}

export function FocusTimer({ initialSeconds, label = 'Execution timer' }: FocusTimerProps) {
  const safeInitial = Math.max(60, Math.min(3600, initialSeconds || 600));
  const [remaining, setRemaining] = useState(safeInitial);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setRemaining(safeInitial);
    setRunning(false);
  }, [safeInitial]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          try {
            if ('vibrate' in navigator) navigator.vibrate([80, 60, 80]);
          } catch {
            // Optional haptics
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  const pct = ((safeInitial - remaining) / safeInitial) * 100;

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] tracking-widest text-zinc-500 uppercase">{label}</p>
          <p className="font-mono text-2xl font-semibold tracking-tight text-zinc-50">
            {mins}:{secs}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemaining(safeInitial);
            }}
            aria-label="Reset timer"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-800 text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-100"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 transition hover:bg-white active:scale-95"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Pause' : remaining === 0 ? 'Done' : 'Start'}
          </button>
        </div>
      </div>

      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-900">
        <div
          className="h-full bg-zinc-200 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
