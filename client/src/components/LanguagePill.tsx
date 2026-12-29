import { useEffect, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import type { LanguageOption } from '../types';

interface LanguagePillProps {
  languages: LanguageOption[];
  selected: string;
  onChange: (code: string) => void;
  align?: 'left' | 'right';
}

export function LanguagePill({
  languages,
  selected,
  onChange,
  align = 'right',
}: LanguagePillProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const current =
    selected === 'auto'
      ? { label: 'Auto mix', nativeLabel: '' }
      : languages.find((l) => l.code === selected) || {
          label: 'English',
          nativeLabel: 'English',
        };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="nz-pill flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[12px] font-medium transition hover:opacity-90 sm:h-10 sm:gap-2 sm:px-3.5 sm:text-[13px]"
      >
        <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
        {selected === 'auto' ? (
          <>
            <span className="sm:hidden">Auto</span>
            <span className="hidden sm:inline">Auto mix</span>
          </>
        ) : (
          <span className="max-w-[76px] truncate sm:max-w-none">{current.nativeLabel || current.label}</span>
        )}
        <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-ink-muted)' }} strokeWidth={1.6} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-label="Language"
            className={`nz-modal absolute z-40 mt-2 max-h-80 w-60 overflow-y-auto p-1.5 ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            <button
              type="button"
              role="option"
              aria-selected={selected === 'auto'}
              onClick={() => {
                onChange('auto');
                setOpen(false);
              }}
              className="flex min-h-10 w-full items-center justify-between px-3 text-left text-[14px] transition"
              style={{
                borderRadius: 'var(--nz-radius)',
                background: selected === 'auto' ? 'var(--nz-surface-elevated)' : 'transparent',
                color: selected === 'auto' ? 'var(--nz-ink)' : 'var(--nz-ink-muted)',
              }}
            >
              <span>Auto detect / code-mix</span>
              {selected === 'auto' && <Check className="h-4 w-4" style={{ color: 'var(--nz-accent)' }} strokeWidth={2.2} />}
            </button>
            <div className="my-1.5 h-px" style={{ background: 'var(--nz-border)' }} />
            {languages.map((lang) => {
              const active = selected === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(lang.code);
                    setOpen(false);
                  }}
                  className="flex min-h-10 w-full items-center justify-between px-3 text-left text-[14px] transition"
                  style={{
                    borderRadius: 'var(--nz-radius)',
                    background: active ? 'var(--nz-surface-elevated)' : 'transparent',
                    color: active ? 'var(--nz-ink)' : 'var(--nz-ink-muted)',
                  }}
                >
                  <span>{lang.label}</span>
                  <span className="text-[13px] opacity-80">{lang.nativeLabel}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
