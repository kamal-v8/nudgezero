import { Pause, Play } from 'lucide-react';

interface AudioStripProps {
  script: string;
  hasAudio: boolean;
  playing: boolean;
  onToggle: () => void;
}

const BAR_DELAYS = [0, 0.18, 0.36, 0.12, 0.44, 0.24, 0.08, 0.32, 0.16, 0.4, 0.2, 0.28];

export function AudioStrip({ script, hasAudio, playing, onToggle }: AudioStripProps) {
  return (
    <div className="nz-surface flex items-start gap-4 p-4 sm:p-5">
      {hasAudio && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? 'Pause spoken nudge' : 'Play spoken nudge'}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition hover:scale-[1.03]"
          style={{
            background: playing ? 'var(--nz-accent)' : 'var(--nz-btn-primary-bg)',
            color: playing ? 'var(--nz-accent-ink)' : 'var(--nz-btn-primary-ink)',
            borderRadius: 'var(--nz-radius-pill)',
          }}
        >
          {playing ? (
            <Pause className="h-4 w-4 fill-current" strokeWidth={1.6} />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px] fill-current" strokeWidth={1.6} />
          )}
        </button>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-[16px] leading-[1.55] tracking-[-0.01em] sm:text-[17px]" style={{ color: 'var(--nz-ink)' }}>
          &ldquo;{script}&rdquo;
        </p>

        {hasAudio && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex h-4 items-end gap-[3px]" aria-hidden="true">
              {BAR_DELAYS.map((delay, i) => (
                <span
                  key={i}
                  className={`w-[2.5px] rounded-full transition-colors ${playing ? 'eq-bar h-full' : 'h-[4px]'}`}
                  style={{
                    background: playing ? 'var(--nz-accent)' : 'var(--nz-border-strong)',
                    animationDelay: playing ? `${delay}s` : undefined,
                    animationDuration: playing ? `${0.75 + (i % 4) * 0.14}s` : undefined,
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={onToggle}
              className="text-[12px] font-medium transition hover:opacity-80"
              style={{ color: 'var(--nz-ink-muted)' }}
            >
              {playing ? 'Pause voice' : 'Play voice nudge'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
