import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Play, X } from 'lucide-react';

type GuideTab = 'overview' | 'modes' | 'apis';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
  onTrySample: () => void;
}

const FLOW_STEPS = [
  {
    num: '01',
    title: 'Rant',
    detail: 'Speak up to 30 seconds or type in English, Hinglish, or 10 Indian languages.',
  },
  {
    num: '02',
    title: 'Diagnose',
    detail: 'Mayura normalizes the language and Sarvam Prism scores what is blocking you.',
  },
  {
    num: '03',
    title: 'Plan',
    detail: 'Sarvam 105B builds a 2 to 10 minute move, informed by Ask me answers and past wins.',
  },
  {
    num: '04',
    title: 'Move',
    detail: 'Hear the spoken coach, start the timer, talk back by voice, or shrink it smaller.',
  },
];

const EXAMPLES = [
  {
    before: 'Gym ge hogakke aagthilla, full tired aagide',
    lang: 'Kannada',
    after: '10-minute home reset with 4 bodyweight steps and a countdown timer',
  },
  {
    before: 'Blank page dekh ke dar lag raha hai',
    lang: 'Hindi',
    after: 'X draft under 260 chars plus a LinkedIn version with 1-tap copy',
  },
  {
    before: 'Stopped reading chapter 4, forgot everything',
    lang: 'Tamil',
    after: '60-second spoken recap plus one active-recall check',
  },
];

const MODE_GUIDES = [
  {
    name: 'Gym',
    detail: 'Turns low-energy dread into a small movement plan with exercise checkboxes and a work/rest timer.',
  },
  {
    name: 'Books',
    detail: 'Upload a PDF (up to 3 pages) or page photo via Document AI to get a 60-second audio recap and recall question.',
  },
  {
    name: 'Skill',
    detail: 'Cuts oversized docs or tutorials into one concrete 10-minute micro-drill with 3 checkable steps.',
  },
  {
    name: 'Post',
    detail: 'Converts a raw voice rant into a ready-to-share X draft (under 260 chars) and LinkedIn draft with 1-tap Copy.',
  },
  {
    name: 'Ask me & Talk back',
    detail: 'Answer 1 or 2 quick tap chips before planning, or tweak any active card by voice (Dictate) or text.',
  },
  {
    name: 'Make it smaller',
    detail: 'Still too heavy? One tap shrinks any task down to a 2-minute emergency starter.',
  },
  {
    name: 'Translate & Memory',
    detail: 'Translate any active card across 10 Indian languages, and surface similar past wins via EmbeddingGemma 2.',
  },
  {
    name: 'Install as app',
    detail: 'NudgeZero is a full PWA. Use Add to Home Screen on iOS Safari or Install app on Android/desktop Chrome.',
  },
];

const SARVAM_APIS = [
  { num: '01', name: 'Saaras v4', role: 'Speech-to-text for voice rants across 10 Indian languages (30s cap)' },
  { num: '02', name: 'Sarvam Dictate', role: 'Clean punctuated dictation for voice Talk back refinements' },
  { num: '03', name: 'Mayura Translate', role: 'Language ID, Indic-to-English routing, and card translation' },
  { num: '04', name: 'Sarvam Prism', role: 'Calibrated blocker, mode, shrink, and friction probabilities' },
  { num: '05', name: 'EmbeddingGemma 2', role: '256d semantic recall matching past completed moves' },
  { num: '06', name: 'Sarvam 105B', role: 'Action plans, Ask me chips, Talk back edits, and recall checks' },
  { num: '07', name: 'Document AI', role: 'PDF and book page extraction for Books mode (3-page cap)' },
  { num: '08', name: 'Sarvam TTS', role: 'Natural spoken coaching nudges and 60-second book recaps' },
];

export function GuideModal({ open, onClose, onTrySample }: GuideModalProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>('overview');

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const tabs: Array<{ id: GuideTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'modes', label: 'Usage' },
    { id: 'apis', label: '8 APIs' },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 p-3 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="How NudgeZero works"
        className="nz-modal flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header & Tabs (never bleeds on scroll) */}
        <div
          className="shrink-0 px-4 pb-3 pt-4 sm:px-6 sm:pt-6"
          style={{ background: 'var(--nz-surface-solid)' }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="nz-display text-[24px] leading-tight" style={{ color: 'var(--nz-ink)' }}>
                How NudgeZero works
              </h2>
              <p className="mt-1 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
                Turn a messy voice rant into one small, runnable move.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close guide"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition"
              style={{ background: 'var(--nz-surface-elevated)', color: 'var(--nz-ink-muted)' }}
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>

          <div
            className="mt-4 flex items-center gap-1 p-1"
            style={{
              background: 'var(--nz-surface-elevated)',
              borderRadius: 'var(--nz-radius-pill)',
              border: 'var(--nz-border-w) solid var(--nz-border)',
            }}
          >
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className="min-h-9 flex-1 whitespace-nowrap px-3 text-[13px] font-medium transition"
                  style={{
                    borderRadius: 'var(--nz-radius-pill)',
                    background: active ? 'var(--nz-btn-primary-bg)' : 'transparent',
                    color: active ? 'var(--nz-btn-primary-ink)' : 'var(--nz-ink-muted)',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6">

        {activeTab === 'overview' && (
          <div className="space-y-5">
            <div className="nz-surface-inset divide-y px-4" style={{ borderColor: 'var(--nz-border)' }}>
              {FLOW_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="flex items-start gap-3.5 py-3"
                  style={{ borderColor: 'var(--nz-border)' }}
                >
                  <span
                    className="nz-mono mt-0.5 shrink-0 text-[12px] tabular-nums"
                    style={{ color: 'var(--nz-accent-text)' }}
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[13px] leading-relaxed" style={{ color: 'var(--nz-ink-muted)' }}>
                      {step.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <p className="text-[13px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                What goes in, what comes out
              </p>
              <div className="space-y-2">
                {EXAMPLES.map((ex) => (
                  <div key={ex.lang} className="nz-surface-inset space-y-1 p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
                        "{ex.before}"
                      </p>
                      <span className="shrink-0 text-[12px]" style={{ color: 'var(--nz-ink-dim)' }}>
                        {ex.lang}
                      </span>
                    </div>
                    <p className="text-[13px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                      {ex.after}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'modes' && (
          <div className="nz-surface-inset divide-y px-4" style={{ borderColor: 'var(--nz-border)' }}>
            {MODE_GUIDES.map((mode) => (
              <div key={mode.name} className="py-3" style={{ borderColor: 'var(--nz-border)' }}>
                <p className="text-[14px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                  {mode.name}
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed" style={{ color: 'var(--nz-ink-muted)' }}>
                  {mode.detail}
                </p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'apis' && (
          <div className="space-y-3">
            <div className="nz-surface-inset divide-y px-4" style={{ borderColor: 'var(--nz-border)' }}>
              {SARVAM_APIS.map((api) => (
                <div
                  key={api.num}
                  className="flex items-start gap-3.5 py-2.5"
                  style={{ borderColor: 'var(--nz-border)' }}
                >
                  <span
                    className="nz-mono mt-0.5 shrink-0 text-[12px] tabular-nums"
                    style={{ color: 'var(--nz-ink-dim)' }}
                  >
                    {api.num}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                      {api.name}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed" style={{ color: 'var(--nz-ink-muted)' }}>
                      {api.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[12px]" style={{ color: 'var(--nz-ink-dim)' }}>
              Supports 10 Indian languages end-to-end: Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Gujarati, Bengali, Punjabi, and Odia.
            </p>
          </div>
        )}

        </div>

        {/* Fixed Footer CTAs */}
        <div
          className="flex shrink-0 items-center gap-1.5 border-t px-4 py-3 sm:gap-2 sm:px-6 sm:py-4"
          style={{ borderColor: 'var(--nz-border)', background: 'var(--nz-surface-solid)' }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onTrySample();
            }}
            className="nz-btn-primary inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium sm:px-4"
          >
            <Play className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
            <span className="sm:hidden">Try sample</span>
            <span className="hidden sm:inline">Try live sample</span>
          </button>
          <a
            href="https://youtu.be/lRhgiH-Ms2M"
            target="_blank"
            rel="noopener noreferrer"
            className="nz-pill inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium sm:px-4"
          >
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Watch demo</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
          </a>
          <a
            href="https://github.com/kamal-v8/nudgezero"
            target="_blank"
            rel="noopener noreferrer"
            className="nz-pill ml-auto inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium sm:px-4"
          >
            Source
            <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
