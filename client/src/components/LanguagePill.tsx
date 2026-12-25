import { useState } from 'react';
import { ChevronDown, Globe } from 'lucide-react';
import type { LanguageOption } from '../types';

interface LanguagePillProps {
  languages: LanguageOption[];
  selected: string;
  onChange: (code: string) => void;
}

export function LanguagePill({ languages, selected, onChange }: LanguagePillProps) {
  const [open, setOpen] = useState(false);

  const current =
    selected === 'auto'
      ? { code: 'auto', label: 'Auto / Mix', nativeLabel: 'Auto', short: 'MIX' }
      : languages.find((l) => l.code === selected) || {
          code: 'en-IN',
          label: 'English',
          nativeLabel: 'English',
          short: 'EN',
        };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-900"
      >
        <Globe className="h-3.5 w-3.5 text-zinc-400" />
        <span>{current.short}</span>
        <span className="hidden text-zinc-500 sm:inline">· {current.nativeLabel}</span>
        <ChevronDown className="h-3 w-3 text-zinc-500" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 max-h-80 w-56 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                onChange('auto');
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                selected === 'auto'
                  ? 'bg-zinc-100 font-semibold text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              <span>Auto / Code-Mix</span>
              <span className="font-mono text-[10px] opacity-70">MIX</span>
            </button>
            <div className="my-1 border-t border-zinc-900" />
            {languages.map((lang) => {
              const active = selected === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    onChange(lang.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <div>
                    <div>{lang.nativeLabel}</div>
                    <div className={`text-[10px] ${active ? 'text-zinc-600' : 'text-zinc-500'}`}>
                      {lang.label}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] opacity-60">{lang.short}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
