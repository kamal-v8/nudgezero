import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Diagnosis, PipelineTraceItem } from '../types';

interface PipelineTraceDrawerProps {
  open: boolean;
  onClose: () => void;
  diagnosis: Diagnosis;
  trace: PipelineTraceItem[];
}

export function PipelineTraceDrawer({
  open,
  onClose,
  diagnosis,
  trace,
}: PipelineTraceDrawerProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalLatencyMs = trace.reduce((sum, item) => sum + Number(item.latencyMs || 0), 0);

  const metrics = [
    { label: 'Blocker', value: diagnosis.blockerType.replace(/_/g, ' '), pct: diagnosis.blockerProbability },
    { label: 'Mode', value: diagnosis.mode, pct: diagnosis.modeProbability },
    { label: 'Shrink', value: diagnosis.shouldShrink ? 'Yes' : 'No', pct: diagnosis.shrinkProbability },
    { label: 'Friction', value: `${Number(diagnosis.frictionScore).toFixed(1)} / 4`, pct: Math.min(1, Number(diagnosis.frictionScore) / 4) },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-4 backdrop-blur-md sm:items-center"
      onClick={onClose}
    >
      <div
        className="nz-modal w-full max-w-lg p-6 animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-5">
          <div>
            <h2 className="text-[16px] font-medium" style={{ color: 'var(--nz-ink)' }}>
              Pipeline trace
            </h2>
            <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
              Calibrated Sarvam Prism probabilities and per-step latency
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full transition"
            style={{ background: 'var(--nz-surface-elevated)', color: 'var(--nz-ink-muted)' }}
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pb-5">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="p-3.5"
              style={{ background: 'var(--nz-surface-elevated)', borderRadius: 'var(--nz-radius)' }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>{m.label}</span>
                <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-accent-text)' }}>
                  {Math.round(m.pct * 100)}%
                </span>
              </div>
              <p className="mt-1 text-[14px] font-medium capitalize" style={{ color: 'var(--nz-ink)' }}>
                {m.value}
              </p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--nz-border)' }}>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(6, Math.round(m.pct * 100)))}%`,
                    background: 'var(--nz-accent)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="divide-y px-4" style={{ background: 'var(--nz-surface-elevated)', borderRadius: 'var(--nz-radius)', borderColor: 'var(--nz-border)' }}>
          {trace.map((item, idx) => (
            <div
              key={`${item.service}-${idx}`}
              className="flex items-center justify-between gap-5 py-3"
              style={{ borderColor: 'var(--nz-border)' }}
            >
              <div className="min-w-0">
                <p className="text-[14px]" style={{ color: 'var(--nz-ink)' }}>
                  <span className="nz-mono mr-2 text-[11px]" style={{ color: 'var(--nz-ink-dim)' }}>
                    0{idx + 1}
                  </span>
                  {item.service}
                </p>
                <p className="truncate pl-6 text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                  {item.step}
                  {item.detail ? `, ${item.detail}` : ''}
                </p>
              </div>
              <div className="nz-mono shrink-0 text-right text-[12px] tabular-nums">
                <p style={{ color: 'var(--nz-ink)' }}>{item.latencyMs}ms</p>
              </div>
            </div>
          ))}
        </div>

        <div className="nz-mono mt-4 flex items-center justify-between text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
          <span>{trace.length} live steps</span>
          <span className="tabular-nums" style={{ color: 'var(--nz-ink)' }}>
            Total {totalLatencyMs}ms
          </span>
        </div>
      </div>
    </div>
  );
}
