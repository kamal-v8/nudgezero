import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  History,
  Languages,
  Loader2,
  Mic,
  Minimize2,
  Square,
} from 'lucide-react';
import type {
  AudioPayload,
  ClarifyQuestion,
  Diagnosis,
  ExecutionArtifact,
  LanguageOption,
  MemoryMatch,
  PipelineTraceItem,
  RecallFeedback,
} from '../types';
import { AudioStrip } from './AudioStrip';
import { FocusTimer } from './FocusTimer';
import { PipelineTraceDrawer } from './PipelineTraceDrawer';

interface ActionArtifactCardProps {
  diagnosis: Diagnosis;
  artifact: ExecutionArtifact;
  transcript?: string;
  spokenScript: string;
  audio: AudioPayload | null;
  pipelineTrace: PipelineTraceItem[];
  languages: LanguageOption[];
  memoryMatch?: MemoryMatch | null;
  completed: boolean;
  autoPlay: boolean;
  onAutoPlayConsumed?: (audioKey: string) => void;
  audioKey?: string;
  onToggleComplete: () => void;
  onTranslate: (targetCode: string, text: string) => Promise<string>;
  onShrinkFurther: () => Promise<void>;
  onRefinePlan: (payload: { instruction?: string; audioBlob?: Blob; durationSec?: number }) => Promise<string | void>;
  onFixTranscript?: (correctedText: string) => Promise<void>;
  onClarifyPlan?: () => Promise<ClarifyQuestion[]>;
  onRebuildWithAnswers?: (answers: Record<string, string>) => Promise<void>;
  onOpenMemory?: (id: number) => void;
  onCheckRecall: (payload: { answer?: string; audioBlob?: Blob; durationSec?: number }) => Promise<RecallFeedback>;
  onUserGesture?: () => void;
}

const MAX_X_CHARS = 260;

const BLOCKER_PLAIN: Record<string, string> = {
  ambiguity: 'Unclear first step',
  activation_dread: 'Hard to start',
  perfectionism: 'Perfectionism',
  delayed_reward: 'Delayed reward',
  other: 'Starting friction',
};

export function ActionArtifactCard({
  artifact,
  transcript,
  spokenScript,
  audio,
  diagnosis,
  pipelineTrace,
  languages,
  memoryMatch = null,
  completed,
  autoPlay,
  onAutoPlayConsumed,
  audioKey,
  onToggleComplete,
  onTranslate,
  onShrinkFurther,
  onRefinePlan,
  onFixTranscript,
  onClarifyPlan,
  onRebuildWithAnswers,
  onOpenMemory,
  onCheckRecall,
  onUserGesture,
}: ActionArtifactCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showKeyPoints, setShowKeyPoints] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [postTab, setPostTab] = useState<'x' | 'linkedin'>('x');
  const [editableX, setEditableX] = useState('');
  const [editableLi, setEditableLi] = useState('');
  const [translateOpen, setTranslateOpen] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translatedLang, setTranslatedLang] = useState<string | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [shrinking, setShrinking] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [adjustText, setAdjustText] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustRecording, setAdjustRecording] = useState(false);
  const [adjustSec, setAdjustSec] = useState(0);
  const [adjustNote, setAdjustNote] = useState<string | null>(null);
  const adjustRecorderRef = useRef<MediaRecorder | null>(null);
  const adjustChunksRef = useRef<BlobPart[]>([]);
  const adjustStartRef = useRef<number>(0);
  const adjustTimerRef = useRef<number | null>(null);
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [draftTranscript, setDraftTranscript] = useState('');
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [clarifyLoading, setClarifyLoading] = useState(false);
  const [clarifyQs, setClarifyQs] = useState<ClarifyQuestion[]>([]);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [clarifyExtra, setClarifyExtra] = useState('');
  const [clarifyError, setClarifyError] = useState<string | null>(null);

  const [recallText, setRecallText] = useState('');
  const [checkingRecall, setCheckingRecall] = useState(false);
  const [recallResult, setRecallResult] = useState<RecallFeedback | null>(null);
  const [recallRecording, setRecallRecording] = useState(false);
  const recallRecorderRef = useRef<MediaRecorder | null>(null);
  const recallChunksRef = useRef<BlobPart[]>([]);
  const recallStartRef = useRef<number>(0);

  useEffect(() => {
    setCheckedItems({});
    setShowHint(false);
    setShowKeyPoints(false);
    setTranslatedText(null);
    setTranslatedLang(null);
    setTranslateError(null);
    setTranslateOpen(false);
    setClarifyOpen(false);
    setClarifyQs([]);
    setClarifyAnswers({});
    setClarifyExtra('');
    setClarifyError(null);
    setEditingTranscript(false);
    setDraftTranscript(transcript || '');
    setCopied(false);
    setPostTab('x');
    setRecallText('');
    setRecallResult(null);
    setEditableX((artifact.xDraft || artifact.draft || '').slice(0, MAX_X_CHARS));
    setEditableLi(artifact.linkedInDraft || artifact.draft || '');
  }, [
    artifact.title,
    artifact.xDraft,
    artifact.draft,
    artifact.linkedInDraft,
    transcript,
    artifact.mode,
    artifact.firstPhysicalAction,
    artifact.exercises?.length,
    artifact.steps?.length,
  ]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audio?.base64) return;
    el.src = `data:${audio.mimeType};base64,${audio.base64}`;
    if (autoPlay && audioKey) {
      onAutoPlayConsumed?.(audioKey);
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
    return () => {
      el.pause();
      setPlaying(false);
    };
  }, [audio?.base64, audio?.mimeType, autoPlay, audioKey]);

  function toggleAudio() {
    onUserGesture?.();
    const el = audioRef.current;
    if (!el || !audio?.base64) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      if (el.ended) el.currentTime = 0;
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Optional
    }
  }

  async function handlePickTranslate(targetCode: string) {
    setTranslateOpen(false);
    setTranslateError(null);
    let sourceText = '';
    if (artifact.mode === 'post') {
      sourceText = postTab === 'linkedin' ? editableLi : editableX;
    } else {
      const parts: string[] = [];
      if (artifact.title) parts.push(artifact.title);
      if (artifact.quickBrief) parts.push(artifact.quickBrief);
      if (artifact.firstPhysicalAction) parts.push(`First step: ${artifact.firstPhysicalAction}`);
      if (Array.isArray(artifact.exercises) && artifact.exercises.length > 0) {
        parts.push(
          artifact.exercises
            .map((ex, i) => `${i + 1}. ${ex.name} (${ex.sets}x${ex.reps})${ex.note ? ` - ${ex.note}` : ''}`)
            .join('\n')
        );
      } else if (Array.isArray(artifact.steps) && artifact.steps.length > 0) {
        parts.push(
          artifact.steps
            .map((s, i) => `${i + 1}. ${s.label} (${s.minutes}m)${s.detail ? ` - ${s.detail}` : ''}`)
            .join('\n')
        );
      }
      if (Array.isArray(artifact.recapPoints) && artifact.recapPoints.length > 0) {
        parts.push(artifact.recapPoints.map((pt, i) => `${i + 1}. ${pt}`).join('\n'));
      }
      if (artifact.recallQuestion) parts.push(`Recall check: ${artifact.recallQuestion}`);
      if (artifact.doneCheck) parts.push(`Done when: ${artifact.doneCheck}`);
      sourceText = parts.join('\n\n').slice(0, 1950);
    }
    if (!sourceText) sourceText = spokenScript || artifact.title;
    if (!sourceText) return;
    const label = languages.find((l) => l.code === targetCode)?.label || targetCode;
    setTranslating(true);
    try {
      const result = await onTranslate(targetCode, sourceText);
      setTranslatedText(result);
      setTranslatedLang(label);
    } catch (err) {
      setTranslatedText(null);
      setTranslatedLang(null);
      setTranslateError(err instanceof Error ? err.message : 'Translation failed. Please try again.');
    } finally {
      setTranslating(false);
    }
  }

  async function handleOpenClarify() {
    if (!onClarifyPlan || clarifyLoading) return;
    onUserGesture?.();
    setClarifyError(null);
    setClarifyOpen(true);
    if (clarifyQs.length > 0) return;
    setClarifyLoading(true);
    try {
      const qs = await onClarifyPlan();
      setClarifyQs(qs);
    } catch (err) {
      setClarifyError(err instanceof Error ? err.message : 'Could not load follow-up questions.');
    } finally {
      setClarifyLoading(false);
    }
  }

  async function handleApplyClarify() {
    if (!onRebuildWithAnswers) return;
    const merged: Record<string, string> = { ...clarifyAnswers };
    if (clarifyExtra.trim()) merged.note = clarifyExtra.trim();
    if (Object.keys(merged).length === 0) return;
    setClarifyOpen(false);
    setClarifyError(null);
    await onRebuildWithAnswers(merged);
  }

  async function handleShrink() {
    onUserGesture?.();
    setShrinking(true);
    try {
      await onShrinkFurther();
    } finally {
      setShrinking(false);
    }
  }

  async function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = adjustText.trim();
    if (!text || adjusting) return;
    onUserGesture?.();
    setAdjustError(null);
    setAdjustNote(null);
    setAdjusting(true);
    try {
      await onRefinePlan({ instruction: text });
      setAdjustNote(`Updated using: "${text}"`);
      setAdjustText('');
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Could not update the plan.');
    } finally {
      setAdjusting(false);
    }
  }

  async function toggleAdjustVoice() {
    onUserGesture?.();
    if (adjustRecording && adjustRecorderRef.current?.state === 'recording') {
      adjustRecorderRef.current.stop();
      return;
    }
    setAdjustError(null);
    setAdjustNote(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      adjustChunksRef.current = [];
      adjustRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) adjustChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        if (adjustTimerRef.current) {
          window.clearInterval(adjustTimerRef.current);
          adjustTimerRef.current = null;
        }
        const dur = Math.min(20, Math.max(0.5, (Date.now() - adjustStartRef.current) / 1000));
        stream.getTracks().forEach((t) => t.stop());
        setAdjustRecording(false);
        setAdjustSec(0);
        const blob = new Blob(adjustChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setAdjustError('Recording was too short. Hold and speak a short phrase.');
          return;
        }
        setAdjustError(null);
        setAdjusting(true);
        try {
          const heardText = await onRefinePlan({ audioBlob: blob, durationSec: dur });
          setAdjustNote(
            heardText
              ? `Updated from voice: "${heardText}"`
              : 'Plan updated from your voice note.'
          );
        } catch (err) {
          setAdjustError(err instanceof Error ? err.message : 'Could not update the plan.');
        } finally {
          setAdjusting(false);
        }
      };
      adjustStartRef.current = Date.now();
      setAdjustSec(0);
      setAdjustRecording(true);
      adjustTimerRef.current = window.setInterval(() => {
        setAdjustSec(Math.floor((Date.now() - adjustStartRef.current) / 1000));
      }, 250);
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 20_000);
    } catch {
      if (adjustTimerRef.current) {
        window.clearInterval(adjustTimerRef.current);
        adjustTimerRef.current = null;
      }
      setAdjustRecording(false);
      setAdjustSec(0);
      setAdjustError('Microphone blocked or unavailable. Allow mic access or type your adjustment.');
    }
  }

  async function handleRecallSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!recallText.trim() || checkingRecall) return;
    setCheckingRecall(true);
    try {
      const res = await onCheckRecall({ answer: recallText.trim() });
      setRecallResult(res);
    } finally {
      setCheckingRecall(false);
    }
  }

  async function toggleRecallVoice() {
    onUserGesture?.();
    if (recallRecording && recallRecorderRef.current?.state === 'recording') {
      recallRecorderRef.current.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recallChunksRef.current = [];
      recallRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recallChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const dur = Math.min(15, Math.max(0.5, (Date.now() - recallStartRef.current) / 1000));
        stream.getTracks().forEach((t) => t.stop());
        setRecallRecording(false);
        const blob = new Blob(recallChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setCheckingRecall(true);
        try {
          const res = await onCheckRecall({ audioBlob: blob, durationSec: dur });
          setRecallResult(res);
        } finally {
          setCheckingRecall(false);
        }
      };

      recallStartRef.current = Date.now();
      setRecallRecording(true);
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 15_000);
    } catch {
      setRecallRecording(false);
    }
  }

  const blockerText = BLOCKER_PLAIN[diagnosis.blockerType] || 'Starting friction';
  const blockerPct = Math.round((diagnosis.blockerProbability || 0) * 100);
  const canShrinkAgain =
    (artifact.mode === 'gym' || artifact.mode === 'skill' || artifact.mode === 'general') &&
    !artifact.isShrunkTwice;
  const activeDraft = postTab === 'linkedin' ? editableLi : editableX;

  const listCount = artifact.exercises?.length || artifact.steps?.length || 0;
  const checkedCount = Object.values(checkedItems).filter(Boolean).length;
  const xRatio = Math.min(1, editableX.length / MAX_X_CHARS);
  const xRingR = 9;
  const xRingC = 2 * Math.PI * xRingR;

  return (
    <div className="space-y-5 animate-rise">
      {/* Header + Insight */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="nz-accent-badge inline-flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium">
            {blockerText}
            <span className="nz-mono text-[11px] opacity-80 tabular-nums">{blockerPct}%</span>
          </span>

          <span className="inline-flex items-center px-1 text-[12px] capitalize" style={{ color: 'var(--nz-ink-muted)' }}>
            {artifact.mode}
            {artifact.durationMinutes ? `, ${artifact.durationMinutes} min` : ''}
          </span>

          <button
            type="button"
            onClick={() => setTraceOpen(true)}
            className="nz-pill nz-mono ml-auto inline-flex items-center gap-1.5 px-3 py-1 text-[11px] transition hover:opacity-80 tabular-nums"
            style={{ color: 'var(--nz-ink-muted)' }}
          >
            Trace ({pipelineTrace.length})
          </button>
        </div>

        <h1 className="nz-display text-[28px] leading-[1.12] sm:text-[36px]" style={{ color: 'var(--nz-ink)' }}>
          {artifact.title}
        </h1>

        {transcript && (
          editingTranscript && onFixTranscript ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = draftTranscript.trim();
                if (!cleaned) return;
                setEditingTranscript(false);
                await onFixTranscript(cleaned);
              }}
              className="flex items-center gap-2 pt-0.5"
            >
              <input
                type="text"
                value={draftTranscript}
                onChange={(e) => setDraftTranscript(e.target.value)}
                autoFocus
                className="min-h-9 min-w-0 flex-1 px-3 text-[13px] outline-none"
                style={{
                  background: 'var(--nz-surface-elevated)',
                  color: 'var(--nz-ink)',
                  borderRadius: 'var(--nz-radius)',
                  border: '1px solid var(--nz-accent)',
                }}
              />
              <button type="submit" className="nz-btn-primary min-h-9 shrink-0 px-3 text-[12px] font-medium">
                Rebuild
              </button>
              <button
                type="button"
                onClick={() => setEditingTranscript(false)}
                className="min-h-9 shrink-0 px-2 text-[12px]"
                style={{ color: 'var(--nz-ink-muted)' }}
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-3 pt-0.5">
              <p className="min-w-0 truncate text-[12px]" style={{ color: 'var(--nz-ink-dim)' }}>
                Heard: "{transcript}"
              </p>
              {onFixTranscript && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftTranscript(transcript);
                    setEditingTranscript(true);
                  }}
                  className="shrink-0 whitespace-nowrap text-[12px] font-medium underline underline-offset-4 transition hover:opacity-80"
                  style={{ color: 'var(--nz-ink-muted)' }}
                >
                  Fix text
                </button>
              )}
            </div>
          )
        )}
      </div>

      {memoryMatch && (
        <button
          type="button"
          onClick={() => onOpenMemory?.(memoryMatch.id)}
          className="nz-row flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
          style={{
            background: 'var(--nz-surface)',
            border: '1px solid var(--nz-border)',
            borderRadius: 'var(--nz-radius)',
          }}
        >
          <span className="flex min-w-0 items-center gap-2 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
            <History className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
            <span className="truncate">
              Past {memoryMatch.completed ? 'win' : 'move'} ({memoryMatch.similarityPct}% match):{' '}
              <span style={{ color: 'var(--nz-ink)' }}>{memoryMatch.title}</span>
            </span>
          </span>
        </button>
      )}

      {/* Spoken Nudge */}
      {(audio?.base64 || spokenScript) && (
        <>
          <AudioStrip
            script={spokenScript}
            hasAudio={Boolean(audio?.base64)}
            playing={playing}
            onToggle={toggleAudio}
          />
          {audio?.base64 && (
            <audio
              ref={audioRef}
              onEnded={() => setPlaying(false)}
              onPause={() => setPlaying(false)}
              onPlay={() => setPlaying(true)}
              className="hidden"
            />
          )}
        </>
      )}

      {/* Plain-English Starter Brief (gives real substance right inside the card) */}
      {artifact.quickBrief && (
        <div className="nz-surface px-5 py-4">
          <p className="text-[12px] font-medium" style={{ color: 'var(--nz-ink-muted)' }}>
            Start here
          </p>
          <p className="mt-1.5 text-[15px] leading-[1.6]" style={{ color: 'var(--nz-ink)' }}>
            {artifact.quickBrief}
          </p>
        </div>
      )}

      {/* First Physical 10s Move — clean tonal row, no one-sided bar */}
      {artifact.firstPhysicalAction && (
        <div
          className="px-4 py-3.5"
          style={{ background: 'var(--nz-surface)', borderRadius: 'var(--nz-radius)' }}
        >
          <p className="text-[12px] font-medium" style={{ color: 'var(--nz-accent-text)' }}>
            First 10 seconds
          </p>
          <p className="mt-0.5 text-[15px] leading-[1.5] font-medium" style={{ color: 'var(--nz-ink)' }}>
            {artifact.firstPhysicalAction}
          </p>
        </div>
      )}

      {/* Gym Exercises */}
      {Array.isArray(artifact.exercises) && artifact.exercises.length > 0 && (
        <div className="nz-surface overflow-hidden">
          <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: 'var(--nz-border)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--nz-ink-muted)' }}>
              Session checklist
            </span>
            <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
              {checkedCount}/{listCount}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--nz-border)' }}>
            {artifact.exercises.map((ex, i) => {
              const checked = Boolean(checkedItems[i]);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCheckedItems((prev) => ({ ...prev, [i]: !prev[i] }))}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition"
                  style={{ borderColor: 'var(--nz-border)' }}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition"
                      style={{
                        background: checked ? 'var(--nz-accent)' : 'var(--nz-surface-elevated)',
                        color: checked ? 'var(--nz-accent-ink)' : 'transparent',
                        border: checked ? 'none' : '1px solid var(--nz-border-strong)',
                      }}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={2.2} />}
                    </span>
                    <div>
                      <p
                        className={`text-[15px] ${checked ? 'line-through opacity-50' : ''}`}
                        style={{ color: 'var(--nz-ink)' }}
                      >
                        {ex.name}
                      </p>
                      {ex.note && (
                        <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                          {ex.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="nz-mono shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
                    {ex.sets}x{ex.reps}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Skill / General Checklist */}
      {Array.isArray(artifact.steps) && artifact.steps.length > 0 && (
        <div className="nz-surface overflow-hidden">
          <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: 'var(--nz-border)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--nz-ink-muted)' }}>
              Action steps
            </span>
            <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
              {checkedCount}/{listCount}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--nz-border)' }}>
            {artifact.steps.map((step, i) => {
              const checked = Boolean(checkedItems[i]);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCheckedItems((prev) => ({ ...prev, [i]: !prev[i] }))}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition"
                  style={{ borderColor: 'var(--nz-border)' }}
                >
                  <span className="flex min-w-0 items-start gap-3.5">
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition"
                      style={{
                        background: checked ? 'var(--nz-accent)' : 'var(--nz-surface-elevated)',
                        color: checked ? 'var(--nz-accent-ink)' : 'transparent',
                        border: checked ? 'none' : '1px solid var(--nz-border-strong)',
                      }}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={2.2} />}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-[15px] leading-[1.45] ${checked ? 'line-through opacity-50' : ''}`}
                        style={{ color: 'var(--nz-ink)' }}
                      >
                        {step.label}
                      </span>
                      {step.detail && (
                        <span
                          className={`mt-0.5 block text-[13px] leading-[1.45] ${checked ? 'opacity-40' : ''}`}
                          style={{ color: 'var(--nz-ink-muted)' }}
                        >
                          {step.detail}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="nz-mono shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
                    {step.minutes}m
                  </span>
                </button>
              );
            })}
          </div>
          {artifact.doneCheck && (
            <div
              className="border-t px-5 py-3"
              style={{ borderColor: 'var(--nz-border)', background: 'var(--nz-surface-elevated)' }}
            >
              <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                <span className="font-medium" style={{ color: 'var(--nz-accent-text)' }}>Done when: </span>
                {artifact.doneCheck}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Books Recall Studio */}
      {artifact.mode === 'books' && (
        <div className="nz-surface space-y-4 p-5">
          {artifact.recallQuestion && (
            <div className="space-y-1.5">
              <p className="text-[12px] font-medium" style={{ color: 'var(--nz-accent-text)' }}>
                Active recall check
              </p>
              <p className="text-[16px] leading-[1.45] font-medium" style={{ color: 'var(--nz-ink)' }}>
                {artifact.recallQuestion}
              </p>
              {artifact.answerHint && (
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="text-[12px] font-medium transition hover:opacity-80"
                  style={{ color: 'var(--nz-ink-muted)' }}
                >
                  {showHint ? artifact.answerHint : 'Reveal hint'}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleRecallSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={recallText}
              onChange={(e) => setRecallText(e.target.value)}
              placeholder="Your answer"
              className="min-h-11 min-w-0 flex-1 px-4 text-[14px] outline-none"
              style={{
                background: 'var(--nz-surface-elevated)',
                color: 'var(--nz-ink)',
                borderRadius: 'var(--nz-radius-pill)',
                border: '1px solid var(--nz-border)',
              }}
            />
            <button
              type="button"
              onClick={toggleRecallVoice}
              aria-label="Speak recall answer"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition"
              style={{
                background: recallRecording ? 'var(--nz-accent)' : 'var(--nz-surface-elevated)',
                color: recallRecording ? 'var(--nz-accent-ink)' : 'var(--nz-ink-muted)',
              }}
            >
              {recallRecording ? (
                <Square className="h-4 w-4 fill-current" strokeWidth={1.6} />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={1.6} />
              )}
            </button>
            <button
              type="submit"
              disabled={checkingRecall || !recallText.trim()}
              className="nz-btn-primary min-h-11 shrink-0 px-5 text-[14px] font-medium disabled:opacity-40"
            >
              {checkingRecall ? 'Checking' : 'Check'}
            </button>
          </form>

          {recallResult && (
            <div className="space-y-2 p-4" style={{ background: 'var(--nz-surface-elevated)', borderRadius: 'var(--nz-radius)' }}>
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium" style={{ color: 'var(--nz-accent-text)' }}>
                  {recallResult.verdict}
                </span>
                <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-ink)' }}>
                  {recallResult.score}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--nz-border)' }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(4, recallResult.score))}%`, background: 'var(--nz-accent)' }}
                />
              </div>
              <p className="text-[14px]" style={{ color: 'var(--nz-ink)' }}>{recallResult.feedback}</p>
              {recallResult.missingPoint && (
                <p className="text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
                  Reinforce: {recallResult.missingPoint}
                </p>
              )}
            </div>
          )}

          {Array.isArray(artifact.recapPoints) && artifact.recapPoints.length > 0 && (
            <div className="border-t pt-3" style={{ borderColor: 'var(--nz-border)' }}>
              <button
                type="button"
                onClick={() => setShowKeyPoints((v) => !v)}
                className="text-[12px] font-medium transition hover:opacity-80"
                style={{ color: 'var(--nz-ink-muted)' }}
              >
                {showKeyPoints ? 'Hide key points' : 'Show key points'}
              </button>
              {showKeyPoints && (
                <ul className="mt-2.5 space-y-1.5">
                  {artifact.recapPoints.map((pt, i) => (
                    <li key={i} className="flex gap-2.5 text-[14px]" style={{ color: 'var(--nz-ink)' }}>
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full" style={{ background: 'var(--nz-accent)' }} />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Post Draft Studio */}
      {artifact.mode === 'post' && (
        <div className="nz-surface space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div className="flex gap-1 p-1" style={{ background: 'var(--nz-surface-elevated)', borderRadius: 'var(--nz-radius-pill)' }}>
              {(['x', 'linkedin'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPostTab(t)}
                  className="min-h-8 px-3.5 text-[12px] font-medium transition"
                  style={{
                    borderRadius: 'var(--nz-radius-pill)',
                    background: postTab === t ? 'var(--nz-btn-primary-bg)' : 'transparent',
                    color: postTab === t ? 'var(--nz-btn-primary-ink)' : 'var(--nz-ink-muted)',
                  }}
                >
                  {t === 'x' ? 'X Post' : 'LinkedIn'}
                </button>
              ))}
            </div>

            {postTab === 'x' ? (
              <div className="flex items-center gap-2">
                <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
                  {MAX_X_CHARS - editableX.length}
                </span>
                <svg className="h-6 w-6 -rotate-90" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r={xRingR} fill="none" stroke="var(--nz-border)" strokeWidth="2" />
                  <circle
                    cx="12"
                    cy="12"
                    r={xRingR}
                    fill="none"
                    stroke={xRatio > 0.9 ? 'var(--nz-accent)' : 'var(--nz-ink)'}
                    strokeWidth="2"
                    strokeDasharray={xRingC}
                    strokeDashoffset={xRingC * (1 - xRatio)}
                  />
                </svg>
              </div>
            ) : (
              <span className="nz-mono text-[12px] tabular-nums" style={{ color: 'var(--nz-ink-muted)' }}>
                {editableLi.length} chars
              </span>
            )}
          </div>

          <textarea
            value={activeDraft}
            maxLength={postTab === 'x' ? MAX_X_CHARS : 2000}
            onChange={(e) =>
              postTab === 'x' ? setEditableX(e.target.value) : setEditableLi(e.target.value)
            }
            rows={postTab === 'x' ? 4 : 6}
            className="w-full resize-none p-4 text-[15px] leading-[1.55] outline-none"
            style={{
              background: 'var(--nz-surface-elevated)',
              color: 'var(--nz-ink)',
              borderRadius: 'var(--nz-radius)',
              border: '1px solid var(--nz-border)',
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy(activeDraft)}
              className="nz-btn-primary flex min-h-11 items-center gap-2 px-5 text-[14px] font-medium"
            >
              {copied ? <Check className="h-4 w-4" strokeWidth={2.2} /> : <Copy className="h-4 w-4" strokeWidth={1.6} />}
              {copied ? 'Copied' : 'Copy post'}
            </button>
            {postTab === 'x' && (
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(editableX)}`}
                target="_blank"
                rel="noreferrer"
                className="nz-pill flex min-h-11 items-center gap-1.5 px-4 text-[14px] font-medium"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.6} />
                Open on X
              </a>
            )}
          </div>
        </div>
      )}

      {/* Focus Timer */}
      {(artifact.mode === 'gym' || artifact.mode === 'skill' || artifact.mode === 'general') && (
        <FocusTimer
          initialSeconds={
            artifact.timerSeconds || (artifact.durationMinutes ? artifact.durationMinutes * 60 : 600)
          }
          workSeconds={artifact.workSeconds || 45}
          restSeconds={artifact.restSeconds || 30}
          enableWorkRest={artifact.mode === 'gym'}
          onCompleteMove={onToggleComplete}
          completed={completed}
          title={artifact.title}
        />
      )}

      {translateError && (
        <div
          role="alert"
          className="px-4 py-3 text-[13px]"
          style={{
            background: 'var(--nz-accent-soft)',
            color: 'var(--nz-accent-text)',
            borderRadius: 'var(--nz-radius)',
            border: '1px solid var(--nz-accent)',
          }}
        >
          {translateError}
        </div>
      )}

      {translatedText && (
        <div className="nz-surface space-y-1.5 p-4" style={{ color: 'var(--nz-ink)' }}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-medium" style={{ color: 'var(--nz-accent-text)' }}>
              {translatedLang ? `Translated to ${translatedLang}` : 'Translation'}
            </span>
            <button
              type="button"
              onClick={() => {
                setTranslatedText(null);
                setTranslatedLang(null);
              }}
              className="text-[12px] transition hover:opacity-80"
              style={{ color: 'var(--nz-ink-muted)' }}
            >
              Clear
            </button>
          </div>
          <p className="whitespace-pre-line text-[14px] leading-[1.6]">{translatedText}</p>
        </div>
      )}

      {/* High-impact, calm Personalize card (anti-slop: soft surface tint, zero glow, single action button) */}
      {onClarifyPlan && onRebuildWithAnswers && (
        <div className="space-y-2.5">
          {!clarifyOpen ? (
            <button
              type="button"
              onClick={handleOpenClarify}
              className="group flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition sm:px-5"
              style={{
                background: 'var(--nz-accent-soft)',
                border: '1px solid color-mix(in srgb, var(--nz-accent) 44%, transparent)',
                borderRadius: 'var(--nz-radius)',
              }}
            >
              <div className="flex min-w-0 items-start gap-3">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--nz-accent-text)' }}
                  strokeWidth={1.6}
                />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium leading-snug" style={{ color: 'var(--nz-ink)' }}>
                    Plan feel off?
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug" style={{ color: 'var(--nz-ink-muted)' }}>
                    Answer 3 quick questions to tailor this to you.
                  </p>
                </div>
              </div>
              <span
                className="inline-flex min-h-9 shrink-0 items-center whitespace-nowrap px-4 text-[13px] font-medium transition group-hover:opacity-90"
                style={{
                  background: 'var(--nz-accent)',
                  color: 'var(--nz-accent-ink)',
                  borderRadius: 'var(--nz-radius-pill)',
                }}
              >
                Personalize
              </span>
            </button>
          ) : (
            <div className="nz-surface space-y-4 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                  Sharpen this plan
                </p>
                <button
                  type="button"
                  onClick={() => setClarifyOpen(false)}
                  className="text-[12px]"
                  style={{ color: 'var(--nz-ink-muted)' }}
                >
                  Close
                </button>
              </div>
              {clarifyLoading ? (
                <div className="flex items-center gap-2 py-2 text-[13px]" style={{ color: 'var(--nz-ink-muted)' }}>
                  <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
                  Preparing quick questions
                </div>
              ) : clarifyError ? (
                <p className="text-[13px]" style={{ color: 'var(--nz-accent-text)' }}>{clarifyError}</p>
              ) : (
                <>
                  <div className="space-y-3">
                    {clarifyQs.map((q) => (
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
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyClarify}
                      disabled={Object.keys(clarifyAnswers).length === 0 && !clarifyExtra.trim()}
                      className="nz-btn-primary min-h-9 px-4 text-[13px] font-medium disabled:opacity-40"
                    >
                      Rebuild tailored plan
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Talk Back / Adjust Plan (multi-turn coach) */}
      <div className="space-y-2 pt-1">
        <form
          onSubmit={handleAdjustSubmit}
          className="nz-surface flex items-center gap-1.5 p-1.5 pl-4 transition-colors"
          style={{
            borderRadius: 'var(--nz-radius-pill)',
            borderColor: adjustRecording ? 'var(--nz-accent)' : undefined,
          }}
        >
          {adjustRecording ? (
            <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 text-[14px]" style={{ color: 'var(--nz-ink)' }}>
              <span className="flex h-2.5 w-2.5 shrink-0 animate-pulse rounded-full" style={{ background: 'var(--nz-accent)' }} />
              <span className="truncate">Listening, tap stop when done</span>
              <span className="nz-mono ml-auto pr-1 text-[12px] tabular-nums" style={{ color: 'var(--nz-accent-text)' }}>
                0:{String(adjustSec).padStart(2, '0')}
              </span>
            </div>
          ) : adjusting ? (
            <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-[14px]" style={{ color: 'var(--nz-ink-muted)' }}>
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
              <span className="truncate">Updating plan with your note...</span>
            </div>
          ) : (
            <input
              type="text"
              value={adjustText}
              onChange={(e) => setAdjustText(e.target.value)}
              placeholder="Talk back: adjust or correct topic"
              disabled={adjusting}
              className="min-h-10 min-w-0 flex-1 bg-transparent text-[14px] outline-none"
              style={{ color: 'var(--nz-ink)' }}
            />
          )}
          <button
            type="button"
            onClick={toggleAdjustVoice}
            disabled={adjusting}
            aria-label={adjustRecording ? 'Stop voice adjustment' : 'Speak plan adjustment'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
              adjustRecording ? 'nz-beacon' : ''
            }`}
            style={{
              background: adjustRecording ? 'var(--nz-accent)' : 'var(--nz-surface-elevated)',
              color: adjustRecording ? 'var(--nz-accent-ink)' : 'var(--nz-ink)',
              border: adjustRecording ? 'none' : '1px solid var(--nz-border)',
            }}
          >
            {adjustRecording ? (
              <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.6} />
            ) : (
              <Mic className="h-3.5 w-3.5" strokeWidth={1.6} />
            )}
          </button>
          <button
            type="submit"
            disabled={adjusting || adjustRecording || !adjustText.trim()}
            aria-label="Update plan"
            className="nz-btn-primary flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-40"
          >
            {adjusting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.6} />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.6} />
            )}
          </button>
        </form>
        {adjustNote && !adjustError && (
          <p className="px-2 text-[12px]" style={{ color: 'var(--nz-ink-muted)' }}>
            {adjustNote}
          </p>
        )}
        {adjustError && (
          <p className="px-2 text-[12px]" style={{ color: 'var(--nz-accent-text)' }}>
            {adjustError}
          </p>
        )}
      </div>

      {/* Bottom Action Dock — symmetric 2-col + full-width Mark done on phone, crisp single row on desktop */}
      <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
        {canShrinkAgain && (
          <button
            type="button"
            onClick={handleShrink}
            disabled={shrinking}
            className="nz-pill flex min-h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-[13px] font-medium disabled:opacity-50 sm:w-auto sm:px-4"
          >
            {shrinking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.6} />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.6} />
            )}
            {shrinking ? 'Shrinking' : 'Make it smaller'}
          </button>
        )}

        <div className={`relative ${canShrinkAgain ? '' : 'col-span-2 sm:col-span-1'}`}>
          <button
            type="button"
            onClick={() => setTranslateOpen((v) => !v)}
            disabled={translating}
            className="nz-pill nz-beacon flex min-h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-[13px] font-medium disabled:opacity-50 sm:w-auto sm:px-4"
            style={{ color: 'var(--nz-ink)', borderColor: 'var(--nz-border-strong)' }}
          >
            {translating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
            ) : (
              <Languages className="h-3.5 w-3.5" style={{ color: 'var(--nz-accent)' }} strokeWidth={1.6} />
            )}
            Translate
          </button>

          {translateOpen && (
            <>
              <div
                className="fixed inset-0 z-40 hidden sm:block"
                onClick={() => setTranslateOpen(false)}
              />
              <div
                role="listbox"
                aria-label="Translate to language"
                className="nz-modal absolute bottom-12 left-0 z-50 hidden max-h-64 w-56 overflow-y-auto p-1.5 sm:block"
              >
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => handlePickTranslate(lang.code)}
                    className="nz-row flex min-h-10 w-full items-center justify-between px-3 text-left text-[13px]"
                    style={{ borderRadius: 'var(--nz-radius)', color: 'var(--nz-ink)' }}
                  >
                    <span>{lang.label}</span>
                    <span className="text-[12px] opacity-80" style={{ color: 'var(--nz-ink-muted)' }}>
                      {lang.nativeLabel}
                    </span>
                  </button>
                ))}
              </div>
              {createPortal(
                <div className="sm:hidden">
                  <div
                    className="fixed inset-0 z-[55] bg-black/60 backdrop-blur-sm"
                    onClick={() => setTranslateOpen(false)}
                  />
                  <div
                    role="listbox"
                    aria-label="Translate to language"
                    className="nz-modal fixed inset-x-3 bottom-4 z-[60] max-h-[65dvh] overflow-y-auto p-1.5"
                  >
                    <div
                      className="flex items-center justify-between px-3 py-2"
                      style={{ borderBottom: '1px solid var(--nz-border)' }}
                    >
                      <span className="text-[13px] font-medium" style={{ color: 'var(--nz-ink)' }}>
                        Translate to
                      </span>
                      <button
                        type="button"
                        onClick={() => setTranslateOpen(false)}
                        className="text-[12px]"
                        style={{ color: 'var(--nz-ink-muted)' }}
                      >
                        Close
                      </button>
                    </div>
                    {languages.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => handlePickTranslate(lang.code)}
                        className="nz-row flex min-h-11 w-full items-center justify-between px-3 text-left text-[14px]"
                        style={{ borderRadius: 'var(--nz-radius)', color: 'var(--nz-ink)' }}
                      >
                        <span>{lang.label}</span>
                        <span className="text-[13px] opacity-80" style={{ color: 'var(--nz-ink-muted)' }}>
                          {lang.nativeLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>,
                document.body
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleComplete}
          className={`col-span-2 flex min-h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap px-4 text-[13px] font-medium transition sm:col-span-1 sm:ml-auto sm:w-auto ${
            completed ? 'nz-accent-badge' : 'nz-pill'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
          {completed ? 'Completed' : 'Mark done'}
        </button>
      </div>

      <PipelineTraceDrawer
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        diagnosis={diagnosis}
        trace={pipelineTrace}
      />
    </div>
  );
}
