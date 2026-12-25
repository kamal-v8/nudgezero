import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronRight,
  Clock,
  Mic,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { ActionArtifactCard } from './components/ActionArtifactCard';
import { BookPageUploader } from './components/BookPageUploader';
import { LanguagePill } from './components/LanguagePill';
import { VoiceOrb } from './components/VoiceOrb';
import type {
  CreditSummary,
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

const SAMPLES = [
  {
    id: 'gym',
    label: 'Skip the gym (Kannada)',
    languageCode: 'kn-IN',
    modeOverride: 'gym',
    text: 'Gym ge hogakke aagthilla, full tired aagide, phone scroll maadthidini',
  },
  {
    id: 'post',
    label: 'Blank page post (Hindi)',
    languageCode: 'hi-IN',
    modeOverride: 'post',
    text: 'Sarvam hackathon ka Day 2 update post karna hai par blank page dekh ke dar lag raha hai',
  },
  {
    id: 'books',
    label: 'Stuck on chapter 4 (Tamil)',
    languageCode: 'ta-IN',
    modeOverride: 'books',
    text: 'Stopped reading chapter 4 last week, forgot everything so I do not feel like opening the book again',
  },
  {
    id: 'skill',
    label: 'Too big to study (English)',
    languageCode: 'en-IN',
    modeOverride: 'skill',
    text: 'I want to study CUDA kernels and inference optimization today but the docs feel way too big to start',
  },
];

const ENGINE_SERVICES = [
  { name: 'Saaras', role: 'Speech to text' },
  { name: 'Mayura Translate', role: 'Language detection and translation' },
  { name: 'Sarvam Prism', role: 'Blocker classification' },
  { name: 'Sarvam 105B', role: 'Action planning and recall checks' },
  { name: 'Document AI', role: 'Book page extraction' },
  { name: 'Sarvam TTS', role: 'Spoken nudges' },
];

function getInitialTab(): TabId {
  try {
    const param = new URLSearchParams(window.location.search).get('tab') as TabId | null;
    if (param && VALID_TABS.has(param)) return param;
  } catch {
    // Fallback
  }
  return 'speak';
}

export default function App() {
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
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [stats, setStats] = useState<MotionStats>({
    movesStartedToday: 0,
    nudgesRunToday: 0,
    totalCompleted: 0,
    totalSessions: 0,
  });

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

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const undoTimerRef = useRef<number | null>(null);

  function goToTab(next: TabId) {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Optional URL sync
    }
  }

  useEffect(() => {
    function onPop() {
      setTab(getInitialTab());
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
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

    fetch('/api/credits')
      .then((r) => r.json())
      .then((d) => setCredits(d))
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
          setMicStatus(status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'unknown');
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
      estimatedCostInr: s.estimatedCostInr,
      credits: credits || {
        budget: 1000,
        totalSpentInr: 0,
        remainingEst: 1000,
        totalCalls: 0,
        byService: [],
      },
    });
    goToTab('move');
  }

  async function submitNudge(formData: FormData) {
    setError(null);
    setLoading(true);
    goToTab('move');
    try {
      const res = await fetch('/api/nudge', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 402) {
          throw new Error('Credits ran out. Add credits on Sarvam Indus to continue.');
        }
        if (res.status === 429) {
          throw new Error('Too many requests right now. Wait a few seconds and try again.');
        }
        throw new Error(data.error || 'Could not build your next move. Try again.');
      }
      setCurrent(data);
      if (data.credits) setCredits(data.credits);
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
    const ext = blob.type.includes('mp4')
      ? 'mp4'
      : blob.type.includes('ogg')
      ? 'ogg'
      : 'webm';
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

  async function handleSample(sample: (typeof SAMPLES)[number]) {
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
      // Auto-reset mode back to Auto after finishing a move so next rant never misroutes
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
    if (data.credits) setCredits(data.credits);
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
    if (data.credits) setCredits(data.credits);
    setCurrent({
      ...current,
      session: data.session || current.session,
      artifact: data.artifact,
      spokenScript: data.spokenScript,
      pipelineTrace: data.pipelineTrace || current.pipelineTrace,
      audio: data.audio || current.audio,
      estimatedCostInr:
        data.session?.estimatedCostInr ?? current.estimatedCostInr + data.estimatedCostInr,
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
    if (data.credits) setCredits(data.credits);
    return data.feedback as RecallFeedback;
  }

  function handleBookResult(payload: NudgeResponse) {
    setError(null);
    setCurrent(payload);
    if (payload.credits) setCredits(payload.credits);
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
    <div className="min-h-dvh bg-[#0A0A0A] text-[#F4F4F5] lg:flex">
      {/* Desktop Left Rail (210px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[210px] lg:flex-col lg:border-r lg:border-[#222222] lg:bg-[#0A0A0A] lg:px-4 lg:py-6">
        <div className="mb-8 px-3">
          <span className="text-[15px] font-medium tracking-tight text-[#F4F4F5]">
            NudgeZero
          </span>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium transition ${
                  active
                    ? 'bg-[#141414] text-[#F4F4F5]'
                    : 'text-[#8E8E93] hover:bg-[#141414] hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.6} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex min-h-dvh flex-1 flex-col pb-20 lg:ml-[210px] lg:pb-0">
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-6 lg:px-8 lg:py-10">
          {/* TAB 1: SPEAK */}
          {tab === 'speak' && (
            <section className="flex flex-1 flex-col justify-between gap-6">
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-[24px] leading-[1.2] font-medium tracking-tight text-[#F4F4F5]">
                  What are you putting off?
                </h1>
                <LanguagePill
                  languages={languages}
                  selected={selectedLang}
                  onChange={setSelectedLang}
                />
              </div>

              <div className="flex flex-col items-center gap-6">
                <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto">
                  {MODES.map((m) => {
                    const active = modeOverride === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModeOverride(m.id)}
                        className={`min-h-11 shrink-0 rounded-full px-4 text-[13px] font-medium transition ${
                          active
                            ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                            : 'text-[#8E8E93] hover:bg-[#141414] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <VoiceOrb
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
                  <p className="text-[13px] text-[#8E8E93]">{docStatus}</p>
                )}
              </div>

              <div className="space-y-4">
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
                  <div className="rounded-2xl bg-[#141414] px-4 py-3 text-[13px] text-[#F4F4F5]">
                    {error}
                  </div>
                )}

                <form
                  onSubmit={handleTextSubmit}
                  className="flex items-center gap-1 rounded-full bg-[#141414] p-1.5 pl-4"
                >
                  <input
                    ref={textInputRef}
                    type="text"
                    value={rantText}
                    onChange={(e) => setRantText(e.target.value)}
                    placeholder="Say or type what you are avoiding"
                    className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#F4F4F5] placeholder:text-[#8E8E93] outline-none"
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
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F4F4F5] text-[#0A0A0A] transition hover:opacity-90 disabled:bg-[#1D1D1D] disabled:text-[#8E8E93]"
                  >
                    <ArrowUp className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </form>

                <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSample(sample)}
                      className="min-h-11 px-2 text-[13px] font-normal text-[#8E8E93] transition hover:text-[#F4F4F5] disabled:opacity-40"
                    >
                      {sample.label}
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
                <div className="space-y-6 pt-2" aria-busy="true" aria-label="Loading next move">
                  <div className="space-y-2">
                    <div className="h-7 w-2/3 animate-pulse rounded-lg bg-[#141414]" />
                    <div className="h-4 w-1/3 animate-pulse rounded-lg bg-[#141414]" />
                  </div>
                  <div className="h-24 w-full animate-pulse rounded-2xl bg-[#141414]" />
                  <div className="h-48 w-full animate-pulse rounded-2xl bg-[#141414]" />
                </div>
              ) : current ? (
                <ActionArtifactCard
                  diagnosis={current.diagnosis}
                  artifact={current.artifact}
                  spokenScript={current.spokenScript}
                  audio={current.audio}
                  pipelineTrace={current.pipelineTrace || current.session.pipelineTrace || []}
                  totalCostInr={current.estimatedCostInr || current.session.estimatedCostInr || 0}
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
                <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
                  <div className="h-12 w-12 rounded-full bg-[#141414]" />
                  <div className="space-y-1.5">
                    <h1 className="text-[24px] leading-[1.2] font-medium text-[#F4F4F5]">
                      Nothing waiting for you
                    </h1>
                    <p className="max-w-sm text-[15px] text-[#8E8E93]">
                      Speak or type a blocker to turn it into one small move.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goToTab('speak')}
                    className="mt-2 min-h-11 rounded-full bg-[#F4F4F5] px-6 text-[15px] font-medium text-[#0A0A0A] transition hover:opacity-90"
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
              <div>
                <h1 className="text-[24px] leading-[1.2] font-medium tracking-tight text-[#F4F4F5]">
                  History
                </h1>
                <p className="mt-1 text-[13px] text-[#8E8E93]">
                  {stats.movesStartedToday}{' '}
                  {stats.movesStartedToday === 1 ? 'move started today' : 'moves started today'}
                </p>
              </div>

              {sessions.length > 0 ? (
                <div className="divide-y divide-[#222222]">
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => openSession(s)}
                      className="group flex min-h-16 w-full items-center justify-between gap-4 py-3 text-left transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-normal text-[#F4F4F5]">
                          {s.artifact?.title || s.transcript}
                        </p>
                        <p className="text-[13px] text-[#8E8E93]">
                          {s.diagnosis.mode} in {langLabel(s.languageCode)}
                        </p>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#8E8E93] opacity-40 transition group-hover:opacity-100"
                        strokeWidth={1.6}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#141414] p-8 text-center">
                  <p className="text-[15px] text-[#F4F4F5]">No moves saved yet</p>
                  <p className="mt-1 text-[13px] text-[#8E8E93]">
                    Your completed and recent moves will show up here.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* TAB 4: SETTINGS */}
          {tab === 'settings' && (
            <section className="space-y-6">
              <h1 className="text-[24px] leading-[1.2] font-medium tracking-tight text-[#F4F4F5]">
                Settings
              </h1>

              {/* Language */}
              <div className="space-y-3 rounded-2xl bg-[#141414] p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[15px] font-medium text-[#F4F4F5]">Language</p>
                    <p className="text-[13px] text-[#8E8E93]">
                      Used for listening, planning, and spoken nudges
                    </p>
                  </div>
                  <LanguagePill
                    languages={languages}
                    selected={selectedLang}
                    onChange={setSelectedLang}
                  />
                </div>
              </div>

              {/* Voice and Audio */}
              <div className="divide-y divide-[#222222] rounded-2xl bg-[#141414] px-5">
                <div className="flex min-h-16 items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-[15px] font-medium text-[#F4F4F5]">Auto-play voice nudges</p>
                    <p className="text-[13px] text-[#8E8E93]">
                      Play spoken audio when a move is ready
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoPlay}
                    onClick={() => setAutoPlay((v) => !v)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                      autoPlay ? 'bg-[#F4F4F5]' : 'bg-[#1D1D1D]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full transition ${
                        autoPlay ? 'left-6 bg-[#0A0A0A]' : 'left-1 bg-[#8E8E93]'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex min-h-16 items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-[15px] font-medium text-[#F4F4F5]">Microphone access</p>
                    <p className="text-[13px] text-[#8E8E93]">
                      {micStatus === 'granted'
                        ? 'Allowed'
                        : micStatus === 'denied'
                        ? 'Blocked in browser settings'
                        : 'Not checked yet'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={testMicrophone}
                    className="min-h-11 rounded-full bg-[#1D1D1D] px-4 text-[13px] font-medium text-[#F4F4F5] transition hover:bg-[#222222]"
                  >
                    Test mic
                  </button>
                </div>
              </div>

              {/* Sarvam Engine */}
              <div className="space-y-3 rounded-2xl bg-[#141414] p-5">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[15px] font-medium text-[#F4F4F5]">Sarvam engine</p>
                  <p className="font-mono text-[13px] text-[#8E8E93]">
                    Rs {credits ? credits.totalSpentInr.toFixed(2) : '0.00'} /{' '}
                    {credits ? credits.budget : 1000}
                  </p>
                </div>
                <div className="divide-y divide-[#222222]">
                  {ENGINE_SERVICES.map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-4 py-2.5"
                    >
                      <span className="text-[15px] text-[#F4F4F5]">{svc.name}</span>
                      <span className="text-[13px] text-[#8E8E93]">{svc.role}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Data */}
              <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#141414] p-5">
                <div>
                  <p className="text-[15px] font-medium text-[#F4F4F5]">Data</p>
                  <p className="text-[13px] text-[#8E8E93]">
                    Remove saved moves from this device
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={sessions.length === 0}
                  className="min-h-11 rounded-full bg-[#1D1D1D] px-4 text-[13px] font-medium text-[#F4F4F5] transition hover:bg-[#222222] disabled:opacity-40"
                >
                  Clear history
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#222222] bg-[#0A0A0A] lg:hidden"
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
              className={`flex min-h-11 min-w-16 flex-col items-center justify-center gap-0.5 text-[13px] font-medium transition ${
                active ? 'text-[#F4F4F5]' : 'text-[#8E8E93]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={1.6} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Undo Toast for Clear History */}
      {undoBackup && (
        <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-[#1D1D1D] px-5 py-2.5 lg:bottom-6">
          <span className="text-[13px] text-[#F4F4F5]">History cleared</span>
          <button
            type="button"
            onClick={handleUndoClear}
            className="min-h-11 px-2 text-[13px] font-medium text-[#F4F4F5] underline underline-offset-4"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
