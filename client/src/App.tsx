import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUp,
  BookOpen,
  Code2,
  Dumbbell,
  PenLine,
  Sparkles,
  X,
} from 'lucide-react';
import { ActionArtifactCard } from './components/ActionArtifactCard';
import { BookPageUploader } from './components/BookPageUploader';
import { LanguagePill } from './components/LanguagePill';
import { PrismDiagnosisBadge } from './components/PrismDiagnosisBadge';
import { VoiceOrb } from './components/VoiceOrb';
import type {
  CreditSummary,
  LanguageOption,
  NudgeResponse,
  NudgeSession,
} from './types';

const MODES = [
  { id: 'auto', label: 'Auto', icon: Sparkles },
  { id: 'gym', label: 'Gym', icon: Dumbbell },
  { id: 'books', label: 'Books', icon: BookOpen },
  { id: 'skill', label: 'Skill', icon: Code2 },
  { id: 'post', label: 'Post', icon: PenLine },
];

const QUICK_PROMPTS: Record<string, string> = {
  auto: "I'm exhausted and scrolling instead of starting my work.",
  gym: "I really don't feel like hitting the gym today, too tired.",
  books: "I paused my book on Chapter 3 last week and keep putting off restarting.",
  skill: "I want to learn Rust async basics but the docs feel huge and confusing.",
  post: "I built the voice pipeline for NudgeZero today with 10 Indian languages but feel nervous posting it.",
};

export default function App() {
  const [languages, setLanguages] = useState<LanguageOption[]>([]);
  const [selectedLang, setSelectedLang] = useState('auto');
  const [modeOverride, setModeOverride] = useState('auto');
  const [rantText, setRantText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<NudgeResponse | null>(null);
  const [sessions, setSessions] = useState<NudgeSession[]>([]);
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    fetch('/api/languages')
      .then((r) => r.json())
      .then((d) => setLanguages(d.languages || []))
      .catch(() => {});

    fetch('/api/credits')
      .then((r) => r.json())
      .then((d) => setCredits(d))
      .catch(() => {});

    fetch('/api/sessions?limit=8')
      .then((r) => r.json())
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {});
  }, []);

  async function submitNudge(formData: FormData) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/nudge', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate nudge.');
      setCurrent(data);
      if (data.credits) setCredits(data.credits);
      setSessions((prev) => [data.session, ...prev.slice(0, 7)]);
      setRantText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAudioReady(blob: Blob, durationSec: number) {
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const form = new FormData();
    form.append('audio', blob, `rant.${ext}`);
    form.append('durationSec', String(durationSec.toFixed(1)));
    form.append('languageCode', selectedLang);
    form.append('modeOverride', modeOverride);
    await submitNudge(form);
  }

  async function handleTextSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!rantText.trim() || loading) return;
    const form = new FormData();
    form.append('text', rantText.trim());
    form.append('languageCode', selectedLang);
    form.append('modeOverride', modeOverride);
    await submitNudge(form);
  }

  async function handleBookUpload(file: File, note: string) {
    setError(null);
    setLoading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('note', note);
      form.append('languageCode', selectedLang === 'auto' ? 'en-IN' : selectedLang);
      const res = await fetch('/api/books/analyze', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document AI analysis failed.');
      setCurrent(data);
      if (data.credits) setCredits(data.credits);
      setSessions((prev) => [data.session, ...prev.slice(0, 7)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Book analysis failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleComplete() {
    if (!current) return;
    const nextCompleted = !current.session.completed;
    const res = await fetch(`/api/sessions/${current.session.id}/complete`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: nextCompleted }),
    });
    const data = await res.json();
    if (res.ok && data.session) {
      setCurrent({ ...current, session: data.session });
      setSessions((prev) => prev.map((s) => (s.id === data.session.id ? data.session : s)));
    }
  }

  async function handleTranslate(targetCode: string, text: string) {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLanguageCode: 'auto', targetLanguageCode: targetCode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Translation failed.');
    if (data.credits) setCredits(data.credits);
    return data.translatedText || text;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 pb-10 pt-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900">
              <div className="h-2 w-2 rounded-full bg-zinc-50" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-zinc-50">NudgeZero</h1>
              <p className="text-[10px] tracking-wider text-zinc-500 uppercase">
                Start in 10 seconds
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open credit telemetry"
              className="flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 font-mono text-[10px] text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
            >
              <Activity className="h-3 w-3" />
              <span>₹{credits ? credits.totalSpentInr.toFixed(2) : '0.00'}</span>
            </button>
            <LanguagePill
              languages={languages}
              selected={selectedLang}
              onChange={setSelectedLang}
            />
          </div>
        </header>

        {/* Mode Pills */}
        <nav className="no-scrollbar flex gap-1.5 overflow-x-auto pb-2">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = modeOverride === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setModeOverride(m.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-zinc-100 bg-zinc-100 text-zinc-950'
                    : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </nav>

        {/* Voice Orb */}
        <VoiceOrb
          maxSeconds={30}
          isProcessing={loading}
          onAudioReady={handleAudioReady}
          onError={(msg) => setError(msg)}
        />

        {/* Quick Text Fallback */}
        <form onSubmit={handleTextSubmit} className="relative">
          <input
            type="text"
            value={rantText}
            onChange={(e) => setRantText(e.target.value)}
            placeholder={QUICK_PROMPTS[modeOverride] || QUICK_PROMPTS.auto}
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 py-3 pl-4 pr-12 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-zinc-500"
          />
          <button
            type="submit"
            disabled={loading || !rantText.trim()}
            aria-label="Send rant"
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>

        {/* Books Mode Uploader (visible in Books or Auto) */}
        {(modeOverride === 'books' || modeOverride === 'auto') && (
          <div className="mt-3">
            <BookPageUploader disabled={loading} onUpload={handleBookUpload} />
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mt-3 rounded-2xl border border-zinc-600 bg-zinc-900 px-3.5 py-2.5 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {/* Active Output */}
        {current && (
          <section className="mt-5 space-y-3">
            <div className="px-1">
              <p className="font-mono text-[10px] tracking-widest text-zinc-600 uppercase">
                Heard ({current.session.languageCode})
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">“{current.session.transcript}”</p>
            </div>

            <PrismDiagnosisBadge diagnosis={current.diagnosis} />

            <ActionArtifactCard
              artifact={current.artifact}
              spokenScript={current.spokenScript}
              audio={current.audio}
              languages={languages}
              completed={current.session.completed}
              onToggleComplete={handleToggleComplete}
              onTranslate={handleTranslate}
            />
          </section>
        )}

        {/* Subtle Recent History */}
        {!current && sessions.length > 0 && (
          <section className="mt-6 space-y-2">
            <p className="px-1 font-mono text-[10px] tracking-widest text-zinc-600 uppercase">
              Recent executions
            </p>
            {sessions.slice(0, 4).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  setCurrent({
                    session: s,
                    diagnosis: s.diagnosis,
                    artifact: s.artifact,
                    spokenScript: s.spokenScript,
                    audio: null,
                    estimatedCostInr: s.estimatedCostInr,
                    credits: credits || {
                      budget: 1000,
                      totalSpentInr: 0,
                      remainingEst: 1000,
                      totalCalls: 0,
                      byService: [],
                    },
                  })
                }
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-900 bg-zinc-900/40 px-3.5 py-2.5 text-left transition hover:border-zinc-700"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-200">
                    {s.artifact?.title || s.transcript}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-zinc-500 uppercase">
                    {s.diagnosis.mode} · {s.diagnosis.blockerType} · {s.languageCode}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                  {s.completed ? 'DONE' : 'OPEN'}
                </span>
              </button>
            ))}
          </section>
        )}

        <footer className="mt-auto pt-8 text-center font-mono text-[10px] tracking-wider text-zinc-600">
          Powered by Sarvam AI · 10 Indian languages
        </footer>
      </div>

      {/* Credit Telemetry Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Credit Telemetry</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3">
                <p className="font-mono text-[10px] text-zinc-500 uppercase">Est. Spent</p>
                <p className="mt-1 font-mono text-lg font-semibold text-zinc-50">
                  ₹{credits ? credits.totalSpentInr.toFixed(2) : '0.00'}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3">
                <p className="font-mono text-[10px] text-zinc-500 uppercase">Budget Left</p>
                <p className="mt-1 font-mono text-lg font-semibold text-zinc-50">
                  ₹{credits ? credits.remainingEst.toFixed(0) : '1000'}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <p className="font-mono text-[10px] tracking-widest text-zinc-500 uppercase">
                By Sarvam Product
              </p>
              {credits && credits.byService.length > 0 ? (
                credits.byService.map((row) => (
                  <div
                    key={row.service}
                    className="flex items-center justify-between rounded-xl border border-zinc-900 bg-zinc-900/40 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-zinc-300">{row.service}</span>
                    <span className="font-mono text-zinc-500">
                      {row.calls}× · ₹{row.spent_inr.toFixed(3)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-zinc-600">No API calls recorded yet.</p>
              )}
            </div>

            <p className="mt-4 text-[11px] text-zinc-500">
              Guardrails active: 30s audio cap, 500-char TTS cap (1,200 book recap), 3-page Document AI cap, HTTP 402 hard stop.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
