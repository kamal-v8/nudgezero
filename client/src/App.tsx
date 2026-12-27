import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronRight,
  Clock,
  Mic,
  Palette,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { DESIGN_MAP, DESIGNS, resolveDesignId, type DesignId } from './designs';
import { ActionArtifactCard } from './components/ActionArtifactCard';
import { BookPageUploader } from './components/BookPageUploader';
import { DesignStudio } from './components/DesignStudio';
import { LanguagePill } from './components/LanguagePill';
import { QuickPalette, type PaletteSample } from './components/QuickPalette';
import { VoiceOrb } from './components/VoiceOrb';
import type {
  LanguageOption,
  MotionStats,
  NudgeResponse,
  NudgeSession,
  RecallFeedback,
} from './types';

type TabId = 'speak' | 'move' | 'history' | 'settings';

const VALID_TABS = new Set<TabId>(['speak', 'move', 'history', 'settings']);
const MODES = [
  { id: 'auto', label: 'Auto' },
  { id: 'gym', label: 'Gym' },
  { id: 'books', label: 'Books' },
  { id: 'skill', label: 'Skill' },
  { id: 'post', label: 'Post' },
];

const SAMPLES: PaletteSample[] = [
  {
    id: 'gym',
    label: 'Skip the gym (Kannada)',
    preview: '"Gym ge hogakke aagthilla, tired..."',
    languageCode: 'kn-IN',
    modeOverride: 'gym',
    text: 'Gym ge hogakke aagthilla, full tired aagide, phone scroll maadthidini',
  },
  {
    id: 'post',
    label: 'Blank page post (Hindi)',
    preview: '"Blank page dekh ke dar lag raha hai"',
    languageCode: 'hi-IN',
    modeOverride: 'post',
    text: 'Sarvam hackathon ka Day 2 update post karna hai par blank page dekh ke dar lag raha hai',
  },
  {
    id: 'books',
    label: 'Stuck on chapter 4 (Tamil)',
    preview: '"Forgot everything, tough to reopen"',
    languageCode: 'ta-IN',
    modeOverride: 'books',
    text: 'Stopped reading chapter 4 last week, forgot everything so I do not feel like opening the book again',
  },
  {
    id: 'skill',
    label: 'Too big to study (English)',
    preview: '"CUDA docs feel huge to start"',
    languageCode: 'en-IN',
    modeOverride: 'skill',
    text: 'I want to study CUDA kernels and inference optimization today but the docs feel way too big to start',
  },
];

const ENGINE_SERVICES = [
  { name: 'Saaras v4', role: 'Speech-to-text across 23 languages' },
  { name: 'Mayura Translate', role: 'Language ID and Indic normalization' },
  { name: 'Sarvam Prism', role: 'Calibrated blocker diagnosis' },
  { name: 'Sarvam 105B', role: 'Action plans and recall checks' },
  { name: 'Document AI', role: 'Book page extraction' },
  { name: 'Sarvam TTS', role: 'Natural voice nudges' },
];

const SAMPLE_LANG_SHORT: Record<string, string> = {
  'kn-IN': 'Kannada',
  'hi-IN': 'Hindi',
  'ta-IN': 'Tamil',
  'en-IN': 'English',
};

function getInitialTab(): TabId {
  try {
    const param = new URLSearchParams(window.location.search).get('tab') as TabId | null;
    if (param && VALID_TABS.has(param)) return param;
  } catch {
    // Fallback
  }
  return 'speak';
}

function getInitialDesign(): DesignId {
  try {
    const param = new URLSearchParams(window.location.search).get('design');
    if (param) return resolveDesignId(param);
    return resolveDesignId(localStorage.getItem('nz_design'));
  } catch {
    return 'obsidian';
  }
}

export default function App() {
  const [designId, setDesignId] = useState<DesignId>(getInitialDesign);
  const [tab, setTab] = useState<TabId>(getInitialTab);
  const [languages, setLanguages] = useState<LanguageOption[]>([]);
  const [selectedLang, setSelectedLang] = useState('auto');
  const [modeOverride, setModeOverride] = useState('auto');
  const [rantText, setRantText] = useState('');
  const [loading, setLoading] = useState(false);
  const [docStatus, setDocStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<NudgeResponse | null>(null);
  const [sessions, setSessions] = useState<NudgeSession[]>([]);
  const [stats, setStats] = useState<MotionStats>({
    movesStartedToday: 0,
    nudgesRunToday: 0,
    totalCompleted: 0,
    totalSessions: 0,
  });

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [autoPlay, setAutoPlay] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nz_autoplay') !== 'false';
    } catch {
      return true;
    }
  });
  const [micStatus, setMicStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [undoBackup, setUndoBackup] = useState<NudgeSession[] | null>(null);
  const [rawBackup, setRawBackup] = useState<unknown[] | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const undoTimerRef = useRef<number | null>(null);

  const design = DESIGN_MAP[designId];
  const isSwiss = designId === 'swiss';

  // Apply data-design token engine to <html> and persist + sync URL
  useEffect(() => {
    document.documentElement.setAttribute('data-design', designId);
    try {
      localStorage.setItem('nz_design', designId);
      const url = new URL(window.location.href);
      url.searchParams.set('design', designId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Optional
    }
  }, [designId]);

  function goToTab(next: TabId) {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Optional
    }
  }

  useEffect(() => {
    function onPop() {
      setTab(getInitialTab());
      setDesignId(getInitialDesign());
    }
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('nz_autoplay', String(autoPlay));
    } catch {
      // Optional
    }
  }, [autoPlay]);

  function unlockAudio() {
    if (audioUnlockedRef.current) return;
    audioUnlockedRef.current = true;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        ctx.close().catch(() => {});
      }
    } catch {
      // Optional
    }
  }

  useEffect(() => {
    fetch('/api/languages')
      .then((r) => r.json())
      .then((d) => setLanguages(d.languages || []))
      .catch(() => {});

    fetch('/api/stats')
      .then((r) => r.json())
      .then((d) => setStats(d))
      .catch(() => {});

    fetch('/api/sessions?limit=30')
      .then((r) => r.json())
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {});

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          setMicStatus(
            status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'unknown'
          );
        })
        .catch(() => {});
    }
  }, []);

  function openSession(s: NudgeSession) {
    setError(null);
    setCurrent({
      session: s,
      diagnosis: s.diagnosis,
      artifact: s.artifact,
      spokenScript: s.spokenScript,
      pipelineTrace: s.pipelineTrace || [],
      audio: null,
    });
    goToTab('move');
  }

  async function submitNudge(formData: FormData) {
    setError(null);
    setLoading(true);
    goToTab('move');
    try {
      const res = await fetch('/api/nudge', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 402) throw new Error('Credits ran out. Add credits on Sarvam Indus to continue.');
        if (res.status === 429) throw new Error('Too many requests right now. Wait a few seconds and try again.');
        throw new Error(data.error || 'Could not build your next move. Try again.');
      }
      setCurrent(data);
      if (data.stats) setStats(data.stats);
      setSessions((prev) => [data.session, ...prev.filter((x) => x.id !== data.session.id)]);
      setRantText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
      goToTab('speak');
    } finally {
      setLoading(false);
    }
  }

  async function handleAudioReady(blob: Blob, durationSec: number) {
    const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('audio', blob, `rant.${ext}`);
    form.append('durationSec', String(durationSec.toFixed(1)));
    form.append('languageCode', selectedLang);
    form.append('modeOverride', modeOverride);
    await submitNudge(form);
  }

  async function handleTextSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    unlockAudio();
    if (!rantText.trim() || loading) return;
    const form = new FormData();
    form.append('text', rantText.trim());
    form.append('languageCode', selectedLang);
    form.append('modeOverride', modeOverride);
    await submitNudge(form);
  }

  async function handleSample(sample: PaletteSample) {
    if (loading) return;
    unlockAudio();
    setSelectedLang(sample.languageCode);
    setModeOverride(sample.modeOverride);
    const form = new FormData();
    form.append('text', sample.text);
    form.append('languageCode', sample.languageCode);
    form.append('modeOverride', sample.modeOverride);
    await submitNudge(form);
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
      if (data.stats) setStats(data.stats);
      setSessions((prev) => prev.map((s) => (s.id === data.session.id ? data.session : s)));
      if (nextCompleted) setModeOverride('auto');
    }
  }

  async function handleTranslate(targetCode: string, text: string) {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLanguageCode: 'auto', targetLanguageCode: targetCode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not translate right now.');
    return data.translatedText || text;
  }

  async function handleShrinkFurther() {
    if (!current) return;
    const res = await fetch('/api/nudge/shrink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: current.session.id,
        languageCode: current.session.languageCode,
        transcript: current.session.transcript,
        artifact: current.artifact,
        generateAudio: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not make it smaller right now.');
      return;
    }
    setCurrent({
      ...current,
      session: data.session || current.session,
      artifact: data.artifact,
      spokenScript: data.spokenScript,
      pipelineTrace: data.pipelineTrace || current.pipelineTrace,
      audio: data.audio || current.audio,
    });
  }

  async function handleCheckRecall({
    answer,
    audioBlob,
    durationSec,
  }: {
    answer?: string;
    audioBlob?: Blob;
    durationSec?: number;
  }): Promise<RecallFeedback> {
    const form = new FormData();
    form.append('languageCode', current?.session.languageCode || selectedLang);
    form.append('bookTitle', current?.artifact.title || '');
    form.append('recallQuestion', current?.artifact.recallQuestion || '');
    form.append('recapPoints', JSON.stringify(current?.artifact.recapPoints || []));
    if (answer) form.append('answer', answer);
    if (audioBlob) {
      const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
      form.append('audio', audioBlob, `recall.${ext}`);
      form.append('durationSec', String((durationSec || 10).toFixed(1)));
    }
    const res = await fetch('/api/books/recall', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not check recall right now.');
    return data.feedback as RecallFeedback;
  }

  function handleBookResult(payload: NudgeResponse) {
    setError(null);
    setCurrent(payload);
    if (payload.stats) setStats(payload.stats);
    setSessions((prev) => [payload.session, ...prev.filter((x) => x.id !== payload.session.id)]);
    goToTab('move');
  }

  async function handleClearHistory() {
    if (sessions.length === 0) return;
    const prevUi = [...sessions];
    const res = await fetch('/api/sessions', { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setUndoBackup(prevUi);
      setRawBackup(data.backup || []);
      setSessions([]);
      setCurrent(null);
      if (data.stats) setStats(data.stats);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoBackup(null);
        setRawBackup(null);
      }, 6000);
    }
  }

  async function handleUndoClear() {
    if (!rawBackup) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const res = await fetch('/api/sessions/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backup: rawBackup }),
    });
    const data = await res.json();
    if (res.ok) {
      setSessions(data.sessions || undoBackup || []);
      if (data.stats) setStats(data.stats);
    }
    setUndoBackup(null);
    setRawBackup(null);
  }

  async function testMicrophone() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
    } catch {
      setMicStatus('denied');
    }
  }

  const navItems: Array<{ id: TabId; label: string; icon: typeof Mic }> = [
    { id: 'speak', label: 'Speak', icon: Mic },
    { id: 'move', label: 'Move', icon: Play },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
  ];

  const langLabel = (code: string) =>
    languages.find((l) => l.code === code)?.label || code;

  return (
    <div className="nz-canvas flex min-h-dvh flex-col">
      {/* Calm Single-Line Top Bar (replaces SaaS sidebar & floating theme pill) */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ background: 'var(--nz-bg)', borderColor: 'var(--nz-border)' }}
      >
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-4 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => goToTab('speak')}
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <svg viewBox="0 0 32 32" className="h-6 w-6 shrink-0" aria-hidden="true">
              <rect
                width="32"
                height="32"
                rx={isSwiss ? '0' : '8'}
                fill="var(--nz-surface-elevated)"
                stroke="var(--nz-border-strong)"
                strokeWidth="1"
              />
              <circle
                cx="16"
                cy="16"
                r="8"
                fill="none"
                stroke="var(--nz-ink)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray="37.4 50.3"
                transform="rotate(1 16 16)"
              />
              <circle cx="22.4" cy="9.6" r="2.7" fill="var(--nz-accent)" />
            </svg>
            <span
              className={`text-[14px] font-medium tracking-tight ${isSwiss ? 'uppercase' : ''}`}
              style={{ color: 'var(--nz-ink)' }}
            >
              {isSwiss ? 'NUDGEZERO®' : designId === 'hardware' ? 'NZ-05' : 'NudgeZero'}
            </span>
          </button>

          <nav className="hidden h-full items-center gap-7 lg:flex" aria-label="Primary">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="flex h-full items-center border-b-[1.5px] text-[13px] font-medium transition-colors duration-150"
                  style={{
                    borderColor: active ? 'var(--nz-accent)' : 'transparent',
                    color: active ? 'var(--nz-ink)' : 'var(--nz-ink-muted)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <LanguagePill
              languages={languages}
              selected={selectedLang}
              onChange={setSelectedLang}
            />
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              aria-label="Open Design Studio"
              title="Switch design edition"
              className="hidden h-9 w-9 items-center justify-center rounded-full border transition-colors duration-150 hover:bg-[var(--nz-surface-hover)] lg:flex"
              style={{ color: 'var(--nz-ink)', borderColor: 'var(--nz-border)' }}
            >
              <Palette className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Column Stage */}
      <main className="flex w-full flex-1 flex-col pb-24 lg:pb-10">
        <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-5 pt-6 sm:px-6 lg:pt-10">
          {/* TAB 1: SPEAK */}
          {tab === 'speak' && (
            <section className="flex flex-1 flex-col justify-between gap-7">
              <div className="text-center">
                <h1
                  className="nz-display text-[30px] leading-[1.08] sm:text-[42px]"
                  style={{ color: 'var(--nz-ink)' }}
                >
                  {designId === 'swiss'
                    ? 'Start the task.'
                    : designId === 'hardware'
                    ? 'Voice input ready.'
                    : designId === 'wabisabi'
                    ? 'What rests unfinished?'
                    : 'What are you putting off?'}
                </h1>
              </div>

              <div className="flex flex-col items-center gap-6">
                <div className="no-scrollbar flex max-w-full items-center gap-5 overflow-x-auto px-1">
                  {MODES.map((m) => {
                    const active = modeOverride === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModeOverride(m.id)}
                        className="shrink-0 border-b-[1.5px] pb-1.5 text-[13px] font-medium transition-colors duration-150"
                        style={{
                          borderColor: active ? 'var(--nz-ink)' : 'transparent',
                          color: active ? 'var(--nz-ink)' : 'var(--nz-ink-muted)',
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <VoiceOrb
                  design={design}
                  maxSeconds={30}
                  isProcessing={loading}
                  onUserGesture={unlockAudio}
                  onAudioReady={handleAudioReady}
                  onError={(msg) => setError(msg)}
                  onMicDenied={() => {
                    setMicStatus('denied');
                    window.setTimeout(() => textInputRef.current?.focus(), 60);
                  }}
                />

                {docStatus && (
                  <p className="text-[13px]" style={{ color: 'var(--nz-accent-text)' }}>
                    {docStatus}
                  </p>
                )}
              </div>

              <div className="space-y-5">
                {modeOverride === 'books' && (
                  <BookPageUploader
                    disabled={loading}
                    languageCode={selectedLang}
                    onUserGesture={unlockAudio}
                    onResult={handleBookResult}
                    onError={(msg) => setError(msg)}
                    onStatusChange={setDocStatus}
                  />
                )}

                {error && (
                  <div
                    className="px-4 py-3 text-[13px]"
                    style={{
                      background: 'var(--nz-accent-soft)',
                      color: 'var(--nz-accent-text)',
                      borderRadius: 'var(--nz-radius)',
                      border: '1px solid var(--nz-accent)',
                    }}
                  >
                    {error}
                  </div>
                )}

                <form
                  onSubmit={handleTextSubmit}
                  className="nz-surface flex items-center gap-1 p-1.5 pl-5"
                  style={{ borderRadius: 'var(--nz-radius-pill)' }}
                >
                  <input
                    ref={textInputRef}
                    type="text"
                    value={rantText}
                    onChange={(e) => setRantText(e.target.value)}
                    placeholder="Type what you are avoiding"
                    className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                    style={{ color: 'var(--nz-ink)' }}
                  />
                  <BookPageUploader
                    compact
                    disabled={loading}
                    languageCode={selectedLang}
                    onUserGesture={unlockAudio}
                    onResult={handleBookResult}
                    onError={(msg) => setError(msg)}
                    onStatusChange={setDocStatus}
                  />
                  <button
                    type="submit"
                    disabled={loading || !rantText.trim()}
                    aria-label="Send"
                    className="nz-btn-primary flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" strokeWidth={1.9} />
                  </button>
                </form>

                {/* Quiet Editorial Index — hairline rows, zero rounded icon-box soup */}
                <div className="divide-y border-t border-b" style={{ borderColor: 'var(--nz-border)' }}>
                  {!loading && sessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openSession(sessions[0])}
                      className="nz-row group flex min-h-12 w-full items-center justify-between gap-4 px-1 py-2.5 text-left"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <div className="flex min-w-0 items-baseline gap-2.5">
                        <span className="shrink-0 text-[12px] font-medium" style={{ color: 'var(--nz-accent-text)' }}>
                          Resume
                        </span>{' '}
                        <span
                          className="truncate text-[14px] font-medium tracking-[-0.01em]"
                          style={{ color: 'var(--nz-ink)' }}
                        >
                          {sessions[0].artifact?.title || sessions[0].transcript}
                        </span>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                        <span className="capitalize">{sessions[0].diagnosis.mode}</span>
                        <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </span>
                    </button>
                  )}

                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSample(sample)}
                      className="nz-row flex min-h-11 w-full items-center justify-between gap-4 px-1 py-2 text-left disabled:opacity-40"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <span className="truncate text-[13.5px]" style={{ color: 'var(--nz-ink-muted)' }}>
                        {sample.label.replace(/\s*\([^)]+\)\s*$/, '')}
                      </span>
                      <span className="shrink-0 text-[12px]" style={{ color: 'var(--nz-ink-dim)' }}>
                        {SAMPLE_LANG_SHORT[sample.languageCode] || sample.languageCode}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: MOVE */}
          {tab === 'move' && (
            <section className="flex flex-1 flex-col">
              {loading ? (
                <div className="space-y-5 pt-4" aria-busy="true" aria-label="Loading next move">
                  <div className="flex gap-2">
                    <div className="skeleton-shimmer h-7 w-28 rounded-full" />
                    <div className="skeleton-shimmer h-7 w-20 rounded-full" />
                  </div>
                  <div className="skeleton-shimmer h-12 w-3/4 rounded-xl" />
                  <div className="skeleton-shimmer h-28 w-full rounded-2xl" />
                  <div className="skeleton-shimmer h-44 w-full rounded-2xl" />
                </div>
              ) : current ? (
                <ActionArtifactCard
                  diagnosis={current.diagnosis}
                  artifact={current.artifact}
                  spokenScript={current.spokenScript}
                  audio={current.audio}
                  pipelineTrace={current.pipelineTrace || current.session.pipelineTrace || []}
                  languages={languages}
                  completed={current.session.completed}
                  autoPlay={autoPlay}
                  onToggleComplete={handleToggleComplete}
                  onTranslate={handleTranslate}
                  onShrinkFurther={handleShrinkFurther}
                  onCheckRecall={handleCheckRecall}
                  onUserGesture={unlockAudio}
                />
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center animate-rise">
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <div
                      className="animate-breathe absolute inset-0 rounded-full"
                      style={{ background: 'var(--nz-accent-soft)' }}
                    />
                    <div className="nz-surface relative flex h-14 w-14 items-center justify-center rounded-full">
                      <Play className="h-5 w-5 translate-x-[1px]" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h1 className="nz-display text-[34px] leading-[1.1]" style={{ color: 'var(--nz-ink)' }}>
                      Nothing waiting for you
                    </h1>
                    <p className="max-w-sm text-[15px]" style={{ color: 'var(--nz-ink-muted)' }}>
                      Speak or type a blocker to turn it into one calm, doable move.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goToTab('speak')}
                    className="nz-btn-primary mt-1 min-h-11 px-6 text-[14px] font-medium"
                  >
                    Start speaking
                  </button>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: HISTORY */}
          {tab === 'history' && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="nz-display text-[28px] leading-[1.12] sm:text-[32px]" style={{ color: 'var(--nz-ink)' }}>
                    History
                  </h1>
                  <p className="mt-1 text-[14px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    Proof of motion, without broken streaks or guilt.
                  </p>
                </div>
                <div className="nz-surface flex items-center gap-5 px-5 py-3">
                  <div>
                    <p className="nz-mono text-[22px] leading-none tabular-nums" style={{ color: 'var(--nz-ink)' }}>
                      {stats.movesStartedToday}
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--nz-ink-muted)' }}>Today</p>
                  </div>
                  <div className="h-7 w-px" style={{ background: 'var(--nz-border)' }} />
                  <div>
                    <p className="nz-mono text-[22px] leading-none tabular-nums" style={{ color: 'var(--nz-accent-text)' }}>
                      {stats.totalCompleted}
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--nz-ink-muted)' }}>Completed</p>
                  </div>
                </div>
              </div>

              {sessions.length > 0 ? (
                <div className="nz-surface divide-y overflow-hidden" style={{ borderColor: 'var(--nz-border)' }}>
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => openSession(s)}
                      className="nz-row group flex min-h-16 w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: s.completed ? 'var(--nz-accent)' : 'var(--nz-border-strong)' }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-medium tracking-[-0.01em] leading-[1.35]" style={{ color: 'var(--nz-ink)' }}>
                            {s.artifact?.title || s.transcript}
                          </p>
                          <p className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                            <span className="capitalize">{s.diagnosis.mode}</span>, {langLabel(s.languageCode)}
                            {s.spokenScript ? `: "${s.spokenScript.slice(0, 72)}${s.spokenScript.length > 72 ? '…' : ''}"` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" style={{ color: 'var(--nz-ink-muted)' }} strokeWidth={1.6} />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="nz-surface p-10 text-center">
                  <p className="text-[15px]" style={{ color: 'var(--nz-ink)' }}>No moves saved yet</p>
                  <p className="mt-1 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    Completed and recent moves will appear here.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* TAB 4: SETTINGS */}
          {tab === 'settings' && (
            <section className="space-y-5">
              <h1 className="nz-display text-[28px] leading-[1.12] sm:text-[32px]" style={{ color: 'var(--nz-ink)' }}>
                Settings
              </h1>

              {/* Design Edition Picker inside Settings too */}
              <div className="nz-surface space-y-3 p-5">
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                    Design edition
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    {DESIGNS.length} distinct live interfaces. Switch anytime.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {DESIGNS.map((d) => {
                    const active = d.id === designId;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDesignId(d.id)}
                        className="flex flex-col gap-1.5 p-3 text-left transition"
                        style={{
                          borderRadius: 'var(--nz-radius)',
                          background: active ? 'var(--nz-accent-soft)' : 'var(--nz-surface-elevated)',
                          border: active ? '1px solid var(--nz-accent)' : '1px solid var(--nz-border)',
                        }}
                      >
                        <div className="flex items-center gap-1">
                          {d.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="text-[13px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                          {d.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 10 Indian Languages 4x3 Grid */}
              <div className="nz-surface space-y-3 p-5">
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>Language</p>
                  <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    10 Indian languages plus English and code-mix
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setSelectedLang('auto')}
                      className="flex flex-col items-start gap-0.5 px-3 py-2.5 text-left transition sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                      style={{
                        borderRadius: 'var(--nz-radius)',
                        background: selectedLang === 'auto' ? 'var(--nz-accent-soft)' : 'var(--nz-surface-elevated)',
                        border: selectedLang === 'auto' ? '1px solid var(--nz-accent)' : '1px solid var(--nz-border)',
                        color: 'var(--nz-ink)',
                      }}
                    >
                      <span className="truncate text-[13px]">Auto mix</span>
                      <span className="shrink-0 text-[11px] opacity-70">Mix</span>
                    </button>
                    {languages.map((lang) => {
                      const active = selectedLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => setSelectedLang(lang.code)}
                          className="flex flex-col items-start gap-0.5 px-3 py-2.5 text-left transition sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                          style={{
                            borderRadius: 'var(--nz-radius)',
                            background: active ? 'var(--nz-accent-soft)' : 'var(--nz-surface-elevated)',
                            border: active ? '1px solid var(--nz-accent)' : '1px solid var(--nz-border)',
                            color: 'var(--nz-ink)',
                          }}
                        >
                          <span className="truncate text-[13px]">{lang.label}</span>
                          <span className="shrink-0 text-[12px] opacity-80">{lang.nativeLabel}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Audio & Mic */}
              <div className="nz-surface divide-y px-5" style={{ borderColor: 'var(--nz-border)' }}>
                <div className="flex min-h-16 items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                      Auto-play voice nudges
                    </p>
                    <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                      Play spoken audio when a move is ready
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoPlay}
                    onClick={() => setAutoPlay((v) => !v)}
                    className="relative h-7 w-12 shrink-0 rounded-full transition"
                    style={{ background: autoPlay ? 'var(--nz-accent)' : 'var(--nz-surface-elevated)' }}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full transition ${autoPlay ? 'left-6' : 'left-1'}`}
                      style={{ background: autoPlay ? 'var(--nz-accent-ink)' : 'var(--nz-ink-muted)' }}
                    />
                  </button>
                </div>

                <div className="flex min-h-16 items-center justify-between gap-4 py-3" style={{ borderColor: 'var(--nz-border)' }}>
                  <div>
                    <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                      Microphone access
                    </p>
                    <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                      {micStatus === 'granted' ? 'Allowed and ready' : micStatus === 'denied' ? 'Blocked in browser settings' : 'Not checked yet'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={testMicrophone}
                    className="nz-pill min-h-10 px-4 text-[13px] font-medium"
                  >
                    Test mic
                  </button>
                </div>
              </div>

              {/* Sarvam Engine (public status list, zero private billing info) */}
              <div className="nz-surface space-y-3 p-5">
                <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                  Sarvam engine
                </p>
                <div className="divide-y" style={{ borderColor: 'var(--nz-border)' }}>
                  {ENGINE_SERVICES.map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-4 py-2.5"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <span className="flex items-center gap-2.5 text-[14px]" style={{ color: 'var(--nz-ink)' }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--nz-accent)' }} />
                        {svc.name}
                      </span>
                      <span className="text-right text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                        {svc.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Data */}
              <div className="nz-surface flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>Data</p>
                  <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    Remove saved moves from this device
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={sessions.length === 0}
                  className="nz-pill min-h-10 px-4 text-[13px] font-medium disabled:opacity-40"
                >
                  Clear history
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Primary"
        className="nz-bottom-nav fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goToTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-11 min-w-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition"
              style={{
                color: active
                  ? isSwiss
                    ? '#ffffff'
                    : 'var(--nz-ink)'
                  : isSwiss
                  ? '#a8a8a0'
                  : 'var(--nz-ink-muted)',
              }}
            >
              <Icon
                className="h-5 w-5"
                style={active ? { color: 'var(--nz-accent)' } : undefined}
                strokeWidth={1.6}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Undo Toast */}
      {undoBackup && (
        <div className="nz-modal fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 px-5 py-2.5 lg:bottom-6">
          <span className="text-[13px]" style={{ color: 'var(--nz-ink)' }}>History cleared</span>
          <button
            type="button"
            onClick={handleUndoClear}
            className="text-[13px] font-medium underline underline-offset-4"
            style={{ color: 'var(--nz-accent-text)' }}
          >
            Undo
          </button>
        </div>
      )}

      {/* Design Studio Modal (opened from top header Palette icon or Cmd+K) */}
      <DesignStudio
        activeDesign={designId}
        onSelect={setDesignId}
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
      />

      {/* Cmd+K Quick Launchpad */}
      <QuickPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        languages={languages}
        samples={SAMPLES}
        onGoTab={goToTab}
        onSelectLang={setSelectedLang}
        onSelectDesign={setDesignId}
        onRunSample={handleSample}
      />
    </div>
  );
}
