import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { GradientBackdrop } from './GradientBackdrop';

interface FocusTimerProps {
  initialSeconds: number;
  workSeconds?: number;
  restSeconds?: number;
  enableWorkRest?: boolean;
  onCompleteMove?: () => void;
  completed?: boolean;
  title?: string;
}

export function FocusTimer({
  initialSeconds,
  workSeconds = 45,
  restSeconds = 30,
  enableWorkRest = false,
  onCompleteMove,
  completed = false,
  title = 'Current move',
}: FocusTimerProps) {
  const safeInitial = Math.max(30, Math.min(3600, initialSeconds || 600));
  const [phase, setPhase] = useState<'session' | 'work' | 'rest'>('session');
  const [remaining, setRemaining] = useState(safeInitial);
  const [target, setTarget] = useState(safeInitial);
  const [running, setRunning] = useState(false);
  const [focusOverlay, setFocusOverlay] = useState(false);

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
            // Optional
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setFocusOverlay(false);
    }
    if (focusOverlay) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusOverlay]);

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
  const progress = target > 0 ? (target - remaining) / target : 0;

  const arcR = 92;
  const arcC = 2 * Math.PI * arcR;
  const arcOffset = arcC * (1 - Math.min(1, Math.max(0, progress)));

  return (
    <>
      <div className="nz-surface space-y-5 p-5">
        <div className="flex items-center justify-between gap-3">
          {enableWorkRest ? (
            <div className="flex gap-1 p-1" style={{ background: 'var(--nz-surface-elevated)', borderRadius: 'var(--nz-radius-pill)' }}>
              {([
                { id: 'session', text: 'Full' },
                { id: 'work', text: `Work ${workSeconds}s` },
                { id: 'rest', text: `Rest ${restSeconds}s` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectPhase(tab.id)}
                  className="min-h-8 px-3 text-[12px] font-medium transition"
                  style={{
                    borderRadius: 'var(--nz-radius-pill)',
                    background: phase === tab.id ? 'var(--nz-btn-primary-bg)' : 'transparent',
                    color: phase === tab.id ? 'var(--nz-btn-primary-ink)' : 'var(--nz-ink-muted)',
                  }}
                >
                  {tab.text}
                </button>
              ))}
            </div>
          ) : (
            <span className="min-h-4 text-[12px] font-medium" style={{ color: 'var(--nz-ink-muted)' }}>
              {running ? 'Running' : remaining === 0 ? 'Time complete' : ''}
            </span>
          )}

          <button
            type="button"
            onClick={() => setFocusOverlay(true)}
            aria-label="Open full-screen focus mode"
            title="Full-screen focus mode"
            className="nz-pill nz-beacon flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 text-[12px] font-medium sm:w-auto sm:px-3"
            style={{ color: 'var(--nz-ink)', borderColor: 'var(--nz-border-strong)' }}
          >
            <Maximize2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
            <span className="hidden sm:inline">Focus</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="nz-mono text-[34px] leading-none font-normal tracking-tight tabular-nums sm:text-[40px]" style={{ color: 'var(--nz-ink)' }}>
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
              className="flex h-10 w-10 items-center justify-center rounded-full transition sm:h-11 sm:w-11"
              style={{ background: 'var(--nz-surface-elevated)', color: 'var(--nz-ink-muted)' }}
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
            </button>

            {remaining === 0 && onCompleteMove ? (
              <button
                type="button"
                onClick={onCompleteMove}
                className="min-h-10 px-4 text-[13px] font-medium transition sm:min-h-11 sm:px-6 sm:text-[14px]"
                style={{
                  background: 'var(--nz-accent)',
                  color: 'var(--nz-accent-ink)',
                  borderRadius: 'var(--nz-radius-pill)',
                }}
              >
                {completed ? 'Completed' : 'Mark done'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className={`${running ? '' : 'nz-btn-primary'} min-h-10 px-4 text-[13px] font-medium transition sm:min-h-11 sm:px-6 sm:text-[14px]`}
                style={
                  running
                    ? {
                        background: 'var(--nz-accent)',
                        color: 'var(--nz-accent-ink)',
                        borderRadius: 'var(--nz-radius-pill)',
                      }
                    : undefined
                }
              >
                {running ? 'Pause' : 'Start timer'}
              </button>
            )}
          </div>
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--nz-surface-elevated)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, Math.max(0, progress * 100))}%`,
              background: 'var(--nz-accent)',
            }}
          />
        </div>
      </div>

      {focusOverlay && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Focus mode"
          className="nz-canvas fixed inset-0 z-[60] flex flex-col items-center justify-center p-6 animate-rise"
        >
          <GradientBackdrop active={focusOverlay} variant="silk" opacity={0.52} />
          <button
            type="button"
            onClick={() => setFocusOverlay(false)}
            aria-label="Exit focus mode"
            className="nz-pill absolute right-6 top-6 z-10 flex h-11 items-center gap-2 px-4 text-[13px] font-medium"
          >
            <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.6} />
            Exit
          </button>

          <p className="relative z-10 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>{title}</p>

          <div className="relative z-10 my-8 flex h-[232px] w-[232px] items-center justify-center">
            <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 220 220">
              <circle
                cx="110"
                cy="110"
                r={arcR}
                fill="none"
                stroke="var(--nz-border)"
                strokeWidth="3"
              />
              <circle
                cx="110"
                cy="110"
                r={arcR}
                fill="none"
                stroke="var(--nz-accent)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={arcC}
                strokeDashoffset={arcOffset}
                className="transition-all duration-500"
              />
            </svg>

            <div className="nz-mono text-[52px] font-normal tracking-tight tabular-nums" style={{ color: 'var(--nz-ink)' }}>
              {mins}:{secs}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemaining(target);
              }}
              aria-label="Reset timer"
              className="nz-pill flex h-12 w-12 items-center justify-center"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className={`${running ? '' : 'nz-btn-primary'} min-h-12 px-8 text-[15px] font-medium`}
              style={
                running
                  ? {
                      background: 'var(--nz-accent)',
                      color: 'var(--nz-accent-ink)',
                      borderRadius: 'var(--nz-radius-pill)',
                    }
                  : undefined
              }
            >
              {running ? 'Pause' : remaining === 0 ? 'Done' : 'Start focus'}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
