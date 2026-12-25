import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Languages,
  Loader2,
  Volume2,
} from 'lucide-react';
import type { AudioPayload, ExecutionArtifact, LanguageOption } from '../types';
import { FocusTimer } from './FocusTimer';

interface ActionArtifactCardProps {
  artifact: ExecutionArtifact;
  spokenScript: string;
  audio: AudioPayload | null;
  languages: LanguageOption[];
  completed: boolean;
  onToggleComplete: () => void;
  onTranslate: (targetCode: string, text: string) => Promise<string>;
}

export function ActionArtifactCard({
  artifact,
  spokenScript,
  audio,
  languages,
  completed,
  onToggleComplete,
  onTranslate,
}: ActionArtifactCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [targetLang, setTargetLang] = useState('hi-IN');

  useEffect(() => {
    setCheckedSteps({});
    setShowHint(false);
    setTranslatedText(null);
    setCopied(false);
  }, [artifact.title, artifact.draft]);

  useEffect(() => {
    if (audio?.base64 && audioRef.current) {
      audioRef.current.src = `data:${audio.mimeType};base64,${audio.base64}`;
      audioRef.current.play().catch(() => {
        // Mobile browsers may require user tap to play audio
      });
    }
  }, [audio?.base64, audio?.mimeType]);

  function handleReplay() {
    if (!audioRef.current || !audio?.base64) return;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(() => {});
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function handleTranslateClick() {
    const sourceText = artifact.draft || spokenScript || artifact.firstPhysicalAction || artifact.title;
    if (!sourceText) return;
    setTranslating(true);
    try {
      const result = await onTranslate(targetLang, sourceText);
      setTranslatedText(result);
    } finally {
      setTranslating(false);
    }
  }

  return (
    <div className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] tracking-widest text-zinc-500 uppercase">
            {artifact.mode} execution artifact
            {artifact.durationMinutes ? ` · ${artifact.durationMinutes} min` : ''}
          </p>
          <h2 className="mt-1 text-lg font-semibold leading-snug text-zinc-50">
            {artifact.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onToggleComplete}
          className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
            completed
              ? 'border-zinc-100 bg-zinc-100 text-zinc-950'
              : 'border-zinc-700 text-zinc-300 hover:border-zinc-400'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {completed ? 'Done' : 'Mark done'}
        </button>
      </div>

      {/* Audio Nudge Player */}
      {(audio?.base64 || spokenScript) && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] tracking-widest text-zinc-500 uppercase">
              {audio?.providerLabel || "Sarvam's latest TTS model"}
            </span>
            {audio?.base64 && (
              <button
                type="button"
                onClick={handleReplay}
                className="flex items-center gap-1 rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:bg-zinc-900"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Play
              </button>
            )}
          </div>
          {spokenScript && (
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">“{spokenScript}”</p>
          )}
          <audio ref={audioRef} className="hidden" />
        </div>
      )}

      {/* First physical 10s move */}
      {artifact.firstPhysicalAction && (
        <div className="rounded-2xl bg-zinc-100 px-3.5 py-2.5 text-zinc-950">
          <p className="font-mono text-[10px] tracking-wider uppercase opacity-60">
            Do this in the next 10 seconds
          </p>
          <p className="mt-0.5 text-sm font-semibold">{artifact.firstPhysicalAction}</p>
        </div>
      )}

      {/* GYM mode exercises */}
      {Array.isArray(artifact.exercises) && artifact.exercises.length > 0 && (
        <div className="space-y-2">
          {artifact.exercises.map((ex, i) => (
            <div
              key={i}
              className="flex items-start justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5"
            >
              <div>
                <p className="text-sm font-medium text-zinc-100">{ex.name}</p>
                {ex.note && <p className="text-xs text-zinc-500">{ex.note}</p>}
              </div>
              <span className="shrink-0 font-mono text-xs text-zinc-300">
                {ex.sets}×{ex.reps}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* SKILL / GENERAL checkable steps */}
      {Array.isArray(artifact.steps) && artifact.steps.length > 0 && (
        <div className="space-y-2">
          {artifact.steps.map((step, i) => {
            const checked = Boolean(checkedSteps[i]);
            return (
              <button
                key={i}
                type="button"
                onClick={() => setCheckedSteps((prev) => ({ ...prev, [i]: !prev[i] }))}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                  checked
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-500 line-through'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked ? 'border-zinc-100 bg-zinc-100 text-zinc-950' : 'border-zinc-600'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  {step.label}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {step.minutes}m
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* BOOKS mode recap + recall question */}
      {Array.isArray(artifact.recapPoints) && artifact.recapPoints.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
          <p className="font-mono text-[10px] tracking-widest text-zinc-500 uppercase">
            60s Recap {artifact.pagesProcessed ? `· ${artifact.pagesProcessed}p parsed` : ''}
          </p>
          <ul className="space-y-1.5 text-sm text-zinc-200">
            {artifact.recapPoints.map((pt, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-zinc-600">—</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
          {artifact.recallQuestion && (
            <div className="mt-3 border-t border-zinc-900 pt-3">
              <p className="font-mono text-[10px] tracking-widest text-zinc-500 uppercase">
                Active recall question
              </p>
              <p className="mt-1 text-sm font-medium text-zinc-100">{artifact.recallQuestion}</p>
              {artifact.answerHint && (
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="mt-2 text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
                >
                  {showHint ? artifact.answerHint : 'Reveal hint'}
                </button>
              )}
            </div>
          )}
          {artifact.nextPageGoal && (
            <p className="pt-1 font-mono text-[11px] text-zinc-400">
              Next tiny goal: {artifact.nextPageGoal}
            </p>
          )}
        </div>
      )}

      {/* POST mode draft */}
      {artifact.draft && (
        <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-widest text-zinc-500 uppercase">
              {artifact.platform || 'X / LinkedIn'} Draft · {artifact.draft.length} chars
            </span>
            <button
              type="button"
              onClick={() => handleCopy(artifact.draft!)}
              className="flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-semibold text-zinc-950 transition hover:bg-white"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
            {artifact.draft}
          </p>
        </div>
      )}

      {/* Timer for Gym / Skill / Books / General */}
      {artifact.mode !== 'post' && (
        <FocusTimer
          initialSeconds={artifact.timerSeconds || (artifact.durationMinutes ? artifact.durationMinutes * 60 : 600)}
          label={artifact.mode === 'gym' ? 'Workout / Rest Timer' : 'Focus Timer'}
        />
      )}

      {/* Instant Translation Bar (Mayura / Sarvam Translate) */}
      <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
        <Languages className="h-3.5 w-3.5 text-zinc-500" />
        <select
          value={targetLang}
          onChange={(e) => setTargetLang(e.target.value)}
          className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 outline-none focus:border-zinc-500"
        >
          {languages.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeLabel} ({lang.label})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleTranslateClick}
          disabled={translating}
          className="flex items-center gap-1 rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-200 transition hover:border-zinc-400 disabled:opacity-50"
        >
          {translating && <Loader2 className="h-3 w-3 animate-spin" />}
          Translate
        </button>
      </div>

      {translatedText && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3 text-sm leading-relaxed text-zinc-200">
          {translatedText}
        </div>
      )}
    </div>
  );
}
