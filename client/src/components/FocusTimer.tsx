import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface FocusTimerProps {
  initialSeconds: number;
  workSeconds?: number;
  restSeconds?: number;
  enableWorkRest?: boolean;
  onCompleteMove?: () => void;
  completed?: boolean;
}

export function FocusTimer({
  initialSeconds,
  workSeconds = 45,
  restSeconds = 30,
  enableWorkRest = false,
  onCompleteMove,
  completed = false,
}: FocusTimerProps) {
  const safeInitial = Math.max(30, Math.min(3600, initialSeconds || 600));
  const [phase, setPhase] = useState<'session' | 'work' | 'rest'>('session');
  const [remaining, setRemaining] = useState(safeInitial);
  const [target, setTarget] = useState(safeInitial);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setPhase('session');
    setTarget(safeInitial);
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

  function selectPhase(next: 'session' | 'work' | 'rest') {
    const nextSec =
      next === 'work'
        ? Math.max(15, workSeconds)
        : next === 'rest'
        ? Math.max(15, restSeconds)
        : safeInitial;
    setPhase(next);
    setTarget(nextSec);
    setRemaining(nextSec);
    setRunning(false);
  }

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  const pct = target > 0 ? ((target - remaining) / target) * 100 : 0;

  return (
    <div className="space-y-4">
      {enableWorkRest && (
        <div className="flex gap-1.5">
          {([
            { id: 'session', text: 'Full' },
            { id: 'work', text: 'Work' },
            { id: 'rest', text: 'Rest' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectPhase(tab.id)}
              className={`min-h-11 rounded-full px-4 text-[13px] font-medium transition ${
                phase === tab.id
                  ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                  : 'text-[#8E8E93] hover:bg-[#141414] hover:text-[#F4F4F5]'
              }`}
            >
              {tab.text}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div className="font-mono text-[24px] font-normal tracking-tight text-[#F4F4F5]">
          {mins}:{secs}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemaining(target);
            }}
            aria-label="Reset timer"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1D1D1D] text-[#8E8E93] transition hover:text-[#F4F4F5]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
          </button>

          {remaining === 0 && onCompleteMove ? (
            <button
              type="button"
              onClick={onCompleteMove}
              className="min-h-11 rounded-full bg-[#F4F4F5] px-5 text-[15px] font-medium text-[#0A0A0A] transition hover:opacity-90"
            >
              {completed ? 'Completed' : 'Mark done'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="min-h-11 rounded-full bg-[#F4F4F5] px-5 text-[15px] font-medium text-[#0A0A0A] transition hover:opacity-90"
            >
              {running ? 'Pause timer' : 'Start timer'}
            </button>
          )}
        </div>
      </div>

      <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#1D1D1D]">
        <div
          className="h-full bg-[#F4F4F5] transition-all duration-500"
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
    </div>
  );
}
