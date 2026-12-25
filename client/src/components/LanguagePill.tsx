import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const currentLabel =
    selected === 'auto'
      ? 'Auto'
      : languages.find((l) => l.code === selected)?.label || 'English';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex min-h-11 items-center gap-1.5 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#F4F4F5] transition hover:bg-[#1D1D1D]"
      >
        <span>{currentLabel}</span>
        <ChevronDown className="h-4 w-4 text-[#8E8E93]" strokeWidth={1.6} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-label="Language"
            className={`absolute z-40 mt-2 max-h-80 w-56 overflow-y-auto rounded-2xl bg-[#141414] p-1.5 ${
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
              className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-[15px] font-normal transition ${
                selected === 'auto'
                  ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                  : 'text-[#8E8E93] hover:bg-[#1D1D1D] hover:text-[#F4F4F5]'
              }`}
            >
              <span>Auto</span>
              {selected === 'auto' && <Check className="h-4 w-4 text-[#F4F4F5]" strokeWidth={1.6} />}
            </button>
            <div className="my-1 h-px bg-[#222222]" />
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
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-[15px] font-normal transition ${
                    active
                      ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                      : 'text-[#8E8E93] hover:bg-[#1D1D1D] hover:text-[#F4F4F5]'
                  }`}
                >
                  <span>{lang.label}</span>
                  <span className="text-[13px] text-[#8E8E93]">{lang.nativeLabel}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
