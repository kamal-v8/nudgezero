import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Info,
  Mic,
  Palette,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DESIGN_MAP, DESIGNS, resolveDesignId, type DesignId } from './designs';
import { ActionArtifactCard } from './components/ActionArtifactCard';
import { BookPageUploader } from './components/BookPageUploader';
import { DesignStudio } from './components/DesignStudio';
import { GradientBackdrop } from './components/GradientBackdrop';
import { GuideModal } from './components/GuideModal';
import { LanguagePill } from './components/LanguagePill';
import { QuickPalette, type PaletteSample } from './components/QuickPalette';
import { VoiceOrb } from './components/VoiceOrb';
import type {
  ClarifyQuestion,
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
  { name: 'Saaras v4', role: 'Raw voice rant speech-to-text' },
  { name: 'Sarvam Dictate', role: 'Clean punctuated voice dictation' },
  { name: 'Mayura Translate', role: 'Language ID and Indic normalization' },
  { name: 'Sarvam Prism', role: 'Calibrated blocker diagnosis' },
  { name: 'EmbeddingGemma 2', role: 'Semantic memory of past wins' },
  { name: 'Sarvam 105B', role: 'Tailored plans, follow-ups, recall checks' },
  { name: 'Document AI', role: 'Book page extraction' },
  { name: 'Sarvam TTS', role: 'Natural voice nudges' },
];

const SAMPLE_LANG_SHORT: Record<string, string> = {
  'kn-IN': 'Kannada',
  'hi-IN': 'Hindi',
  'ta-IN': 'Tamil',
  'en-IN': 'English',
};

const GRADIENT_PALETTES: Record<DesignId, [string, string, string, string, string, string]> = {
  obsidian: ['#0B0B0D', '#24110B', '#8A2C12', '#E96C2F', '#F5B994', '#0B0B0D'],
  editorial: ['#F6F1E7', '#EFE0CF', '#D26E47', '#BD4A28', '#F8DFCC', '#F6F1E7'],
  hardware: ['#E7E5DE', '#F5D5C4', '#F2541B', '#C93D0B', '#FFE8D8', '#E7E5DE'],
  swiss: ['#F4F4F0', '#F0CFCB', '#D92027', '#9A1318', '#FFD7D4', '#F4F4F0'],
  wabisabi: ['#F4F1EA', '#DCE3D8', '#7C9074', '#5E7059', '#EFF3EB', '#F4F1EA'],
  aurora: ['#060710', '#0C1E42', '#1F4BFF', '#38BDF8', '#34D399', '#060710'],
  monolith: ['#0A0806', '#21180E', '#8F6A29', '#D4A853', '#F5E4B8', '#0A0806'],
  terminal: ['#060B08', '#0D2618', '#15803D', '#4ADE80', '#CCFCE0', '#060B08'],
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
  const [guideOpen, setGuideOpen] = useState(false);
  const [demoChipOpen, setDemoChipOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('nz_demo_chip_dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const [isMicRecording, setIsMicRecording] = useState(false);
  const [clarifying, setClarifying] = useState(false);
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyQuestion[]>([]);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [clarifyExtra, setClarifyExtra] = useState('');
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    try {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
      );
    } catch {
      return false;
    }
  });
  const isIosSafari =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const playedAudioKeysRef = useRef<Set<string>>(new Set());
  const undoTimerRef = useRef<number | null>(null);
  const micEnergyRef = useRef(0);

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
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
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

  async function handleTextSubmit(e?: React.FormEvent, withAnswers?: Record<string, string>) {
    e?.preventDefault();
    unlockAudio();
    if (!rantText.trim() || loading) return;
    const form = new FormData();
    form.append('text', rantText.trim());
    form.append('languageCode', selectedLang);
    form.append('modeOverride', modeOverride);
    const mergedAnswers: Record<string, string> = { ...(withAnswers || {}) };
    if (clarifyExtra.trim()) mergedAnswers.note = clarifyExtra.trim();
    if (Object.keys(mergedAnswers).length > 0) {
      form.append('contextAnswers', JSON.stringify(mergedAnswers));
    }
    setClarifyQuestions([]);
    setClarifyAnswers({});
    setClarifyExtra('');
    await submitNudge(form);
  }

  async function handleClarifyFromMove(): Promise<ClarifyQuestion[]> {
    if (!current) return [];
    const res = await fetch('/api/nudge/clarify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: current.session.transcript,
        modeOverride: current.diagnosis.mode || modeOverride,
        languageCode: current.session.languageCode || selectedLang,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not generate follow-up questions.');
    return Array.isArray(data.questions) ? data.questions : [];
  }

  async function handleRebuildWithAnswers(answers: Record<string, string>) {
    if (!current) return;
    const form = new FormData();
    form.append('text', current.session.transcript);
    form.append('languageCode', current.session.languageCode || selectedLang);
    form.append('modeOverride', current.diagnosis.mode || 'auto');
    form.append('contextAnswers', JSON.stringify(answers));
    await submitNudge(form);
  }

  async function handleFixTranscript(correctedText: string) {
    if (!current || !correctedText.trim()) return;
    const form = new FormData();
    form.append('text', correctedText.trim());
    form.append('languageCode', current.session.languageCode || selectedLang);
    form.append('modeOverride', current.diagnosis.mode || 'auto');
    await submitNudge(form);
  }

  async function handleInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    try {
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') setIsInstalled(true);
    } catch {
      // Optional
    }
    setInstallPrompt(null);
  }

  async function handleAskClarify() {
    unlockAudio();
    if (!rantText.trim() || clarifying || loading) return;
    setError(null);
    setClarifying(true);
    try {
      const res = await fetch('/api/nudge/clarify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rantText.trim(),
          modeOverride,
          languageCode: selectedLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate follow-up questions.');
      const qs = Array.isArray(data.questions) ? data.questions : [];
      if (qs.length === 0) {
        await handleTextSubmit();
        return;
      }
      setClarifyQuestions(qs);
      setClarifyAnswers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load follow-up questions.');
    } finally {
      setClarifying(false);
    }
  }

  async function handleRefinePlan(payload: { instruction?: string; audioBlob?: Blob; durationSec?: number }) {
    if (!current) return;
    const form = new FormData();
    form.append('sessionId', String(current.session.id));
    form.append('languageCode', current.session.languageCode);
    form.append('transcript', current.session.transcript);
    form.append('artifact', JSON.stringify(current.artifact));
    if (payload.audioBlob) {
      const ext = payload.audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
      form.append('audio', payload.audioBlob, `adjust.${ext}`);
      form.append('durationSec', String((payload.durationSec || 5).toFixed(1)));
    } else if (payload.instruction) {
      form.append('instruction', payload.instruction);
    }
    const res = await fetch('/api/nudge/refine', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not update the plan.');
    setCurrent({
      ...current,
      session: data.session || current.session,
      diagnosis:
        data.artifact?.mode && data.artifact.mode !== current.diagnosis.mode
          ? { ...current.diagnosis, mode: data.artifact.mode }
          : current.diagnosis,
      artifact: data.artifact,
      spokenScript: data.spokenScript,
      pipelineTrace: data.pipelineTrace || current.pipelineTrace,
      audio: data.audio || current.audio,
    });
    if (data.session) {
      setSessions((prev) => prev.map((s) => (s.id === data.session.id ? data.session : s)));
    }
    return typeof data.instruction === 'string' ? data.instruction : undefined;
  }

  function handleOpenMemory(id: number) {
    const found = sessions.find((s) => s.id === id);
    if (found) openSession(found);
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

  const showShader = isMicRecording || loading || designId === 'aurora';

  return (
    <div className="nz-canvas relative flex min-h-dvh flex-col">
      {/* Live WebGL OKLab shader: matte rest on Obsidian; blooms when mic is active, loading, or on Aurora */}
      <GradientBackdrop
        active={showShader}
        energyRef={micEnergyRef}
        colors={GRADIENT_PALETTES[designId]}
        variant={designId === 'aurora' ? 'ribbon' : 'silk'}
        opacity={designId === 'aurora' ? 0.56 : 0.68}
      />

      {/* Calm Single-Line Top Bar (replaces SaaS sidebar & floating theme pill) */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{
          background: showShader ? 'color-mix(in srgb, var(--nz-bg) 82%, transparent)' : 'var(--nz-bg)',
          backdropFilter: showShader ? 'blur(12px)' : undefined,
          borderColor: 'var(--nz-border)',
        }}
      >
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8">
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

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {!isInstalled && installPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                className="nz-pill hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[12px] font-medium lg:inline-flex"
                style={{ borderColor: 'var(--nz-border-strong)', color: 'var(--nz-ink)' }}
              >
                <Download className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
                Install app
              </button>
            )}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="How NudgeZero works"
              className="nz-btn-primary nz-beacon inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[12px] font-medium lg:hidden"
            >
              <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
              <span className="sm:hidden">Guide</span>
              <span className="hidden sm:inline">How it works</span>
            </button>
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
              className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors duration-150 hover:bg-[var(--nz-surface-hover)]"
              style={{ color: 'var(--nz-ink)', borderColor: 'var(--nz-border)' }}
            >
              <Palette className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Column Stage (no z-index so child fixed modals stack above z-30 header/nav) */}
      <main className="relative flex w-full flex-1 flex-col pb-32 lg:pb-28">
        <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-5 pt-5 sm:px-6 lg:pt-7">
          {/* TAB 1: SPEAK */}
          {tab === 'speak' && (
            <section className="flex flex-1 flex-col justify-between gap-4">
              <div className="space-y-3 text-center">
                {demoChipOpen && (
                  <div className="flex justify-center lg:hidden">
                    <div
                      className="inline-flex h-9 items-center overflow-hidden border"
                      style={{
                        background: 'var(--nz-surface)',
                        borderColor: 'var(--nz-border-strong)',
                        borderRadius: 'var(--nz-radius-pill)',
                      }}
                    >
                      <a
                        href="https://youtu.be/lRhgiH-Ms2M"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-full items-center gap-1.5 whitespace-nowrap pl-3 pr-2 text-[12px] font-medium"
                        style={{ color: 'var(--nz-ink)' }}
                      >
                        <Play className="h-3 w-3 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={2.2} />
                        Watch demo (1:49)
                      </a>
                      <button
                        type="button"
                        aria-label="Dismiss watch demo link"
                        onClick={() => {
                          setDemoChipOpen(false);
                          try {
                            sessionStorage.setItem('nz_demo_chip_dismissed', '1');
                          } catch {
                            // Optional
                          }
                        }}
                        className="flex h-full w-8 items-center justify-center border-l"
                        style={{ borderColor: 'var(--nz-border)', color: 'var(--nz-ink-muted)' }}
                      >
                        <X className="h-3 w-3" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                )}
                <h1
                  className="nz-display text-[32px] leading-[1.06] sm:text-[44px]"
                  style={{ color: 'var(--nz-ink)' }}
                >
                  {designId === 'swiss'
                    ? 'STOP STALLING. START NOW.'
                    : designId === 'hardware'
                    ? 'Rant. Diagnose. Execute.'
                    : designId === 'wabisabi'
                    ? 'Speak it. Begin small.'
                    : 'Rant it out. Break it down.'}
                </h1>
              </div>

              <div className="flex flex-col items-center gap-4">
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
                  onRecordingChange={setIsMicRecording}
                  energyRef={micEnergyRef}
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

                {clarifyQuestions.length > 0 && (
                  <div className="nz-surface space-y-4 p-4">
                    <div className="space-y-3">
                      {clarifyQuestions.map((q) => (
                        <div key={q.key} className="space-y-1.5">
                          <p className="text-[12px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                            {q.label}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {q.options.map((opt) => {
                              const picked = clarifyAnswers[q.key] === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setClarifyAnswers((prev) => ({
                                      ...prev,
                                      [q.key]: opt,
                                    }))
                                  }
                                  className="min-h-9 px-3.5 text-[13px] font-medium transition"
                                  style={{
                                    borderRadius: 'var(--nz-radius-pill)',
                                    background: picked ? 'var(--nz-btn-primary-bg)' : 'var(--nz-surface-elevated)',
                                    color: picked ? 'var(--nz-btn-primary-ink)' : 'var(--nz-ink-muted)',
                                    border: `1px solid ${picked ? 'transparent' : 'var(--nz-border)'}`,
                                  }}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={clarifyExtra}
                      onChange={(e) => setClarifyExtra(e.target.value)}
                      placeholder="Optional detail (chapter, exact concept, constraint)"
                      className="min-h-10 w-full px-3.5 text-[13px] outline-none"
                      style={{
                        background: 'var(--nz-surface-elevated)',
                        color: 'var(--nz-ink)',
                        borderRadius: 'var(--nz-radius)',
                        border: '1px solid var(--nz-border)',
                      }}
                    />
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleTextSubmit(undefined, clarifyAnswers)}
                        disabled={loading}
                        className="nz-btn-primary min-h-9 px-4 text-[13px] font-medium"
                      >
                        Build tailored plan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClarifyQuestions([]);
                          setClarifyAnswers({});
                          setClarifyExtra('');
                        }}
                        className="min-h-9 px-3 text-[13px]"
                        style={{ color: 'var(--nz-ink-muted)' }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={(e) => handleTextSubmit(e)}
                  className="nz-surface flex items-center gap-1 p-1.5 pl-5"
                  style={{ borderRadius: 'var(--nz-radius-pill)' }}
                >
                  <input
                    ref={textInputRef}
                    type="text"
                    value={rantText}
                    onChange={(e) => {
                      setRantText(e.target.value);
                      if (clarifyQuestions.length > 0) {
                        setClarifyQuestions([]);
                        setClarifyAnswers({});
                      }
                    }}
                    placeholder="Type what you are avoiding"
                    className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                    style={{ color: 'var(--nz-ink)' }}
                  />
                  {rantText.trim().length > 2 && clarifyQuestions.length === 0 && (
                    <button
                      type="button"
                      disabled={clarifying || loading}
                      onClick={handleAskClarify}
                      className="shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition hover:opacity-85 disabled:opacity-40"
                      style={{
                        background: 'var(--nz-surface-elevated)',
                        borderColor: 'var(--nz-border-strong)',
                        color: 'var(--nz-ink)',
                      }}
                    >
                      {clarifying ? '...' : 'Ask me'}
                    </button>
                  )}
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
                    <ArrowUp className="h-4 w-4" strokeWidth={1.6} />
                  </button>
                </form>

                {/* Sample Prompts — hide while clarifying interview is open so composer stays clear of bottom dock */}
                {clarifyQuestions.length === 0 && (
                <div>
                  <p className="px-1 pb-2 text-[12px] font-medium" style={{ color: 'var(--nz-ink-dim)' }}>
                    Suggestions
                  </p>
                  <div className="divide-y border-t border-b" style={{ borderColor: 'var(--nz-border)' }}>
                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSample(sample)}
                      className="nz-row flex min-h-9 w-full items-center justify-between gap-4 px-1 py-1.5 text-left disabled:opacity-40 sm:min-h-11 sm:py-2"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <span className="truncate text-[14px]" style={{ color: 'var(--nz-ink-muted)' }}>
                        {sample.label.replace(/\s*\([^)]+\)\s*$/, '')}
                      </span>
                      <span className="shrink-0 text-[12px]" style={{ color: 'var(--nz-ink-dim)' }}>
                        {SAMPLE_LANG_SHORT[sample.languageCode] || sample.languageCode}
                      </span>
                    </button>
                  ))}
                  </div>
                </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 2: MOVE */}
          {tab === 'move' && (
            <section className="flex flex-1 flex-col">
              {loading ? (
                <div className="space-y-5" aria-busy="true" aria-label="Loading next move">
                  <div className="flex items-center gap-2">
                    <div className="skeleton-shimmer h-6 w-32 rounded-full" />
                    <div className="skeleton-shimmer h-5 w-16 rounded" />
                    <div className="skeleton-shimmer ml-auto h-6 w-20 rounded-full" />
                  </div>
                  <div className="skeleton-shimmer h-10 w-2/3 rounded-lg" />
                  <div className="skeleton-shimmer h-[104px] w-full" style={{ borderRadius: 'var(--nz-radius)' }} />
                  <div className="skeleton-shimmer h-[68px] w-full" style={{ borderRadius: 'var(--nz-radius)' }} />
                  <div className="skeleton-shimmer h-[180px] w-full" style={{ borderRadius: 'var(--nz-radius)' }} />
                  <div className="skeleton-shimmer h-[112px] w-full" style={{ borderRadius: 'var(--nz-radius)' }} />
                </div>
              ) : current ? (() => {
                const audioKey = current.audio?.base64
                  ? `${current.session.id}:${current.audio.base64.slice(0, 32)}`
                  : '';
                const shouldAutoPlay =
                  autoPlay && Boolean(audioKey) && !playedAudioKeysRef.current.has(audioKey);
                return (
                <ActionArtifactCard
                  diagnosis={current.diagnosis}
                  artifact={current.artifact}
                  transcript={current.session.transcript}
                  spokenScript={current.spokenScript}
                  audio={current.audio}
                  pipelineTrace={current.pipelineTrace || current.session.pipelineTrace || []}
                  languages={languages}
                  memoryMatch={current.memoryMatch || null}
                  completed={current.session.completed}
                  autoPlay={shouldAutoPlay}
                  audioKey={audioKey}
                  onAutoPlayConsumed={(k) => playedAudioKeysRef.current.add(k)}
                  onToggleComplete={handleToggleComplete}
                  onTranslate={handleTranslate}
                  onShrinkFurther={handleShrinkFurther}
                  onRefinePlan={handleRefinePlan}
                  onFixTranscript={handleFixTranscript}
                  onClarifyPlan={handleClarifyFromMove}
                  onRebuildWithAnswers={handleRebuildWithAnswers}
                  onOpenMemory={handleOpenMemory}
                  onCheckRecall={handleCheckRecall}
                  onUserGesture={unlockAudio}
                />
                );
              })() : (
                <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
                  <h1 className="nz-display text-[28px] leading-[1.12] sm:text-[32px]" style={{ color: 'var(--nz-ink)' }}>
                    No active move
                  </h1>
                  <button
                    type="button"
                    onClick={() => goToTab('speak')}
                    className="nz-btn-primary min-h-11 px-6 text-[14px] font-medium"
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
                <h1 className="nz-display text-[28px] leading-[1.12] sm:text-[32px]" style={{ color: 'var(--nz-ink)' }}>
                  History
                </h1>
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
                    <a
                      key={s.id}
                      href={`?tab=move&design=${designId}`}
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                          e.preventDefault();
                          openSession(s);
                        }
                      }}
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
                    </a>
                  ))}
                </div>
              ) : (
                <div className="nz-surface p-10 text-center">
                  <p className="text-[15px]" style={{ color: 'var(--nz-ink)' }}>No moves saved yet</p>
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
                <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                  Design edition
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {DESIGNS.map((d) => {
                    const active = d.id === designId;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        data-active={active}
                        onClick={() => setDesignId(d.id)}
                        className="nz-option flex flex-col gap-1.5 p-3.5 text-left"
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
                <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>Language</p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    <button
                      type="button"
                      data-active={selectedLang === 'auto'}
                      onClick={() => setSelectedLang('auto')}
                      className="nz-option flex flex-col items-start gap-0.5 px-3.5 py-2.5 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                    >
                      <span className="truncate text-[13px]">Auto mix</span>
                      <span className="shrink-0 text-[12px] opacity-70">Mix</span>
                    </button>
                    {languages.map((lang) => {
                      const active = selectedLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          data-active={active}
                          onClick={() => setSelectedLang(lang.code)}
                          className="nz-option flex flex-col items-start gap-0.5 px-3.5 py-2.5 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-2"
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
                  <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                    Auto-play voice nudges
                  </p>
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
                      className="flex flex-col items-start gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      style={{ borderColor: 'var(--nz-border)' }}
                    >
                      <span className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[14px]" style={{ color: 'var(--nz-ink)' }}>
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--nz-accent)' }} />
                        {svc.name}
                      </span>
                      <span className="pl-4 text-[12px] sm:pl-0 sm:text-right" style={{ color: 'var(--nz-ink-muted)' }}>
                        {svc.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* App / PWA Install Status */}
              <div className="nz-surface flex items-center justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                    App
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    {isInstalled
                      ? 'Installed on this device as a standalone app'
                      : installPrompt
                      ? 'Install NudgeZero on your home screen or desktop'
                      : isIosSafari
                      ? 'In Safari, tap Share then Add to Home Screen'
                      : 'Open your browser menu and pick Install app'}
                  </p>
                </div>
                {isInstalled ? (
                  <span className="nz-accent-badge inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-[12px] font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Installed
                  </span>
                ) : installPrompt ? (
                  <button
                    type="button"
                    onClick={handleInstallApp}
                    className="nz-btn-primary inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap px-4 text-[13px] font-medium"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Install
                  </button>
                ) : (
                  <span className="nz-pill shrink-0 whitespace-nowrap px-3 py-1.5 text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                    PWA ready
                  </span>
                )}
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
                  className="nz-pill min-h-10 shrink-0 whitespace-nowrap px-4 text-[13px] font-medium disabled:opacity-40"
                >
                  Clear history
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Floating X/Twitter-style Bottom Pill Dock (Desktop + Mobile) */}
      <nav
        aria-label="Primary"
        className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 p-1.5 sm:bottom-5"
        style={{
          background: 'color-mix(in srgb, var(--nz-surface-solid) 88%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid var(--nz-border-strong)',
          borderRadius: 'var(--nz-radius-pill)',
          boxShadow: 'var(--nz-shadow)',
        }}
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
              aria-label={item.label}
              title={item.label}
              className="flex h-12 w-12 items-center justify-center transition duration-150 sm:h-11 sm:w-auto sm:gap-2 sm:px-4"
              style={{
                borderRadius: 'var(--nz-radius-pill)',
                background: active ? 'var(--nz-btn-primary-bg)' : 'transparent',
                color: active ? 'var(--nz-btn-primary-ink)' : 'var(--nz-ink-muted)',
              }}
            >
              <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={active ? 2 : 1.6} />
              <span className="hidden text-[13px] font-medium sm:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Demo & Info Pills on desktop (header pill used below 1024px so nothing overlaps the nav dock) */}
      {!isMicRecording && !guideOpen && !studioOpen && !paletteOpen && (
        <div className="fixed bottom-5 right-6 z-30 hidden flex-col items-end gap-2 lg:flex">
          {demoChipOpen && (
            <div
              className="flex h-10 items-center overflow-hidden border"
              style={{
                background: 'color-mix(in srgb, var(--nz-surface-solid) 92%, transparent)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                borderColor: 'var(--nz-border-strong)',
                borderRadius: 'var(--nz-radius-pill)',
                boxShadow: 'var(--nz-shadow)',
              }}
            >
              <a
                href="https://youtu.be/lRhgiH-Ms2M"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-full items-center gap-2 whitespace-nowrap pl-3.5 pr-2 text-[13px] font-medium transition hover:opacity-85"
                style={{ color: 'var(--nz-ink)' }}
              >
                <Play className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={2.2} />
                Watch demo
              </a>
              <button
                type="button"
                aria-label="Dismiss watch demo link"
                onClick={() => {
                  setDemoChipOpen(false);
                  try {
                    sessionStorage.setItem('nz_demo_chip_dismissed', '1');
                  } catch {
                    // Optional
                  }
                }}
                className="flex h-full w-9 items-center justify-center border-l transition hover:opacity-100"
                style={{
                  borderColor: 'var(--nz-border)',
                  color: 'var(--nz-ink-muted)',
                }}
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            aria-label="How NudgeZero works"
            className="nz-btn-primary nz-beacon inline-flex h-11 items-center gap-2 whitespace-nowrap px-4 text-[13px] font-medium"
            style={{ boxShadow: 'var(--nz-shadow)' }}
          >
            <Info className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            How it works
          </button>
        </div>
      )}

      {/* Undo Toast */}
      {undoBackup && (
        <div className="nz-modal fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 px-5 py-2.5">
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

      {/* Interactive Guide & Demo Modal */}
      <GuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onTrySample={() => handleSample(SAMPLES[0])}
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
