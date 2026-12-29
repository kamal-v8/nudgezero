import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { DESIGNS, type DesignId } from '../designs';

interface DesignStudioProps {
  activeDesign: DesignId;
  onSelect: (id: DesignId) => void;
  open: boolean;
  onClose: () => void;
}

export function DesignStudio({ activeDesign, onSelect, open, onClose }: DesignStudioProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!open) return;
      if (e.key === 'Escape') onClose();
      const num = Number(e.key);
      if (num >= 1 && num <= DESIGNS.length) {
        onSelect(DESIGNS[num - 1].id);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, onSelect]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Design Studio"
        className="nz-modal max-h-[85dvh] w-full max-w-3xl overflow-y-auto p-4 sm:p-6 animate-rise"
        style={{ fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sticky top-0 z-10 -mx-4 -mt-4 mb-3 flex items-start justify-between gap-4 px-4 pb-3 pt-4 sm:static sm:mx-0 sm:mt-0 sm:mb-4 sm:px-0 sm:pb-0 sm:pt-0"
          style={{ background: 'var(--nz-surface-solid)' }}
        >
          <div>
            <h2 className="nz-display text-[26px] leading-tight" style={{ color: 'var(--nz-ink)' }}>
              Design Studio
            </h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
              {DESIGNS.length} distinct live editions. Click any card or press keys 1–{DESIGNS.length}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Design Studio"
            className="flex h-10 w-10 items-center justify-center rounded-full transition"
            style={{ background: 'var(--nz-surface-elevated)', color: 'var(--nz-ink-muted)' }}
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
              {DESIGNS.map((design) => {
                const selected = design.id === activeDesign;
                return (
                  <button
                    key={design.id}
                    type="button"
                    onClick={() => onSelect(design.id)}
                    className="group flex flex-col justify-between p-3.5 text-left transition"
                    style={{
                      background: design.swatches[0],
                      color: design.mode === 'dark' ? '#F5F5F7' : '#18181B',
                      borderRadius: design.id === 'swiss' ? '0px' : 'var(--nz-radius)',
                      border: selected
                        ? `2px solid ${design.swatches[2]}`
                        : design.id === 'swiss'
                        ? '1.5px solid #111111'
                        : '1px solid rgba(128,128,128,0.28)',
                    }}
                  >
                    <div className="flex items-center justify-end gap-1">
                      {design.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-3 w-3 rounded-full"
                          style={{
                            backgroundColor: hex,
                            boxShadow: design.mode === 'dark' ? '0 0 0 1px rgba(255,255,255,0.28)' : '0 0 0 1px rgba(0,0,0,0.16)',
                          }}
                        />
                      ))}
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold leading-snug sm:whitespace-nowrap sm:text-[14px]">{design.name}</p>
                        {selected && (
                          <span
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                            style={{ backgroundColor: design.swatches[2], color: design.mode === 'dark' ? '#0C0C0E' : '#FFFFFF' }}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={2.2} />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 min-h-[2.6em] text-[11px] leading-snug opacity-70">{design.subtitle}</p>
                      <p className="mt-2 font-mono text-[9.5px] leading-tight opacity-60">{design.fontPair}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
  );
}
