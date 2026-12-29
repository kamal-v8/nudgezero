import { useEffect, useRef, useState } from 'react';
import { Clock, Globe, Mic, Palette, Play, Search, SlidersHorizontal, Zap } from 'lucide-react';
import { DESIGNS, type DesignId } from '../designs';
import type { LanguageOption } from '../types';

export interface PaletteSample {
  id: string;
  label: string;
  preview: string;
  languageCode: string;
  modeOverride: string;
  text: string;
}

interface QuickPaletteProps {
  open: boolean;
  onClose: () => void;
  languages: LanguageOption[];
  samples: PaletteSample[];
  onGoTab: (tab: 'speak' | 'move' | 'history' | 'settings') => void;
  onSelectLang: (code: string) => void;
  onSelectDesign: (id: DesignId) => void;
  onRunSample: (sample: PaletteSample) => void;
}

export function QuickPalette({
  open,
  onClose,
  languages,
  samples,
  onGoTab,
  onSelectLang,
  onSelectDesign,
  onRunSample,
}: QuickPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const actions = [
    { id: 'speak', label: 'Go to Speak', icon: Mic, run: () => onGoTab('speak') },
    { id: 'move', label: 'Go to Move', icon: Play, run: () => onGoTab('move') },
    { id: 'history', label: 'Go to History', icon: Clock, run: () => onGoTab('history') },
    { id: 'settings', label: 'Go to Settings', icon: SlidersHorizontal, run: () => onGoTab('settings') },
  ].filter((a) => !q || a.label.toLowerCase().includes(q));

  const filteredDesigns = DESIGNS.filter(
    (d) => !q || d.name.toLowerCase().includes(q) || d.subtitle.toLowerCase().includes(q)
  );

  const filteredSamples = samples.filter(
    (s) => !q || s.label.toLowerCase().includes(q) || s.preview.toLowerCase().includes(q)
  );

  const filteredLangs = languages.filter(
    (l) => !q || l.label.toLowerCase().includes(q) || l.nativeLabel.toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump"
        className="nz-modal w-full max-w-md overflow-hidden animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: 'var(--nz-border)' }}>
          <Search className="h-4 w-4" style={{ color: 'var(--nz-ink-muted)' }} strokeWidth={1.6} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Switch design, jump view, run sample..."
            className="w-full bg-transparent text-[14px] outline-none"
            style={{ color: 'var(--nz-ink)' }}
          />
          <kbd className="nz-mono rounded px-1.5 py-0.5 text-[10px]" style={{ background: 'var(--nz-surface-elevated)', color: 'var(--nz-ink-muted)' }}>
            esc
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filteredDesigns.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1 text-[11px] font-medium" style={{ color: 'var(--nz-ink-dim)' }}>
                Switch design edition
              </p>
              <div className="grid grid-cols-2 gap-1">
                {filteredDesigns.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      onSelectDesign(d.id);
                      onClose();
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 text-left text-[12px] transition hover:bg-[var(--nz-surface-hover)]"
                    style={{ color: 'var(--nz-ink)', borderRadius: 'var(--nz-radius)' }}
                  >
                    <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: d.swatches[2] }} strokeWidth={1.6} />
                    <span className="truncate">{d.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredSamples.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1 text-[11px] font-medium" style={{ color: 'var(--nz-ink-dim)' }}>
                Live samples
              </p>
              {filteredSamples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onRunSample(s);
                  }}
                  className="flex w-full items-center gap-3 px-2.5 py-2 text-left text-[13px] transition hover:bg-[var(--nz-surface-hover)]"
                  style={{ color: 'var(--nz-ink)', borderRadius: 'var(--nz-radius)' }}
                >
                  <Zap className="h-3.5 w-3.5" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
                  <span className="truncate">{s.label}</span>
                </button>
              ))}
            </div>
          )}

          {actions.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1 text-[11px] font-medium" style={{ color: 'var(--nz-ink-dim)' }}>
                Navigate
              </p>
              {actions.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      a.run();
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 px-2.5 py-2 text-left text-[13px] transition hover:bg-[var(--nz-surface-hover)]"
                    style={{ color: 'var(--nz-ink)', borderRadius: 'var(--nz-radius)' }}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: 'var(--nz-ink-muted)' }} strokeWidth={1.6} />
                    <span>{a.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {filteredLangs.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium" style={{ color: 'var(--nz-ink-dim)' }}>
                Switch language
              </p>
              <div className="grid grid-cols-2 gap-1">
                {filteredLangs.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => {
                      onSelectLang(l.code);
                      onClose();
                    }}
                    className="flex items-center justify-between px-2.5 py-2 text-left text-[12px] transition hover:bg-[var(--nz-surface-hover)]"
                    style={{ color: 'var(--nz-ink-muted)', borderRadius: 'var(--nz-radius)' }}
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="h-3 w-3" strokeWidth={1.6} />
                      {l.label}
                    </span>
                    <span className="text-[11px]">{l.nativeLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
