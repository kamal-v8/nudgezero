import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, Pause, Play, Square } from 'lucide-react';
import type {
  AudioPayload,
  Diagnosis,
  ExecutionArtifact,
  LanguageOption,
  PipelineTraceItem,
  RecallFeedback,
} from '../types';
import { FocusTimer } from './FocusTimer';
import { PipelineTraceDrawer } from './PipelineTraceDrawer';

interface ActionArtifactCardProps {
  diagnosis: Diagnosis;
  artifact: ExecutionArtifact;
  spokenScript: string;
  audio: AudioPayload | null;
  pipelineTrace: PipelineTraceItem[];
  totalCostInr: number;
  languages: LanguageOption[];
  completed: boolean;
  autoPlay: boolean;
  onToggleComplete: () => void;
  onTranslate: (targetCode: string, text: string) => Promise<string>;
  onShrinkFurther: () => Promise<void>;
  onCheckRecall: (payload: { answer?: string; audioBlob?: Blob; durationSec?: number }) => Promise<RecallFeedback>;
  onUserGesture?: () => void;
}

const MAX_X_CHARS = 260;

const BLOCKER_PLAIN: Record<string, string> = {
  ambiguity: 'Unclear first step',
  activation_dread: 'Hard to start',
  perfectionism: 'Perfectionism',
  delayed_reward: 'Delayed reward',
  other: 'Friction',
};

export function ActionArtifactCard({
  artifact,
  spokenScript,
  audio,
  diagnosis,
  pipelineTrace,
  totalCostInr,
  languages,
  completed,
  autoPlay,
  onToggleComplete,
  onTranslate,
  onShrinkFurther,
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
  const [translating, setTranslating] = useState(false);
  const [shrinking, setShrinking] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);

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
    setTranslateOpen(false);
    setCopied(false);
    setPostTab('x');
    setRecallText('');
    setRecallResult(null);
    setEditableX((artifact.xDraft || artifact.draft || '').slice(0, MAX_X_CHARS));
    setEditableLi(artifact.linkedInDraft || artifact.draft || '');
  }, [artifact.title, artifact.xDraft, artifact.draft, artifact.linkedInDraft]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audio?.base64) return;
    el.src = `data:${audio.mimeType};base64,${audio.base64}`;
    if (autoPlay) {
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }, [audio?.base64, audio?.mimeType, autoPlay]);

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
      // Clipboard optional
    }
  }

  async function handlePickTranslate(targetCode: string) {
    setTranslateOpen(false);
    const activePost = postTab === 'linkedin' ? editableLi : editableX;
    const sourceText = activePost || spokenScript || artifact.firstPhysicalAction || artifact.title;
    if (!sourceText) return;
    setTranslating(true);
    try {
      const result = await onTranslate(targetCode, sourceText);
      setTranslatedText(result);
    } finally {
      setTranslating(false);
    }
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

  const blockerText = BLOCKER_PLAIN[diagnosis.blockerType] || 'Friction';
  const blockerPct = Math.round((diagnosis.blockerProbability || 0) * 100);
  const canShrinkAgain =
    (artifact.mode === 'gym' || artifact.mode === 'skill' || artifact.mode === 'general') &&
    !artifact.isShrunkTwice;
  const activeDraft = postTab === 'linkedin' ? editableLi : editableX;

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[24px] leading-[1.2] font-medium tracking-tight text-[#F4F4F5]">
            {artifact.title}
          </h1>
          {artifact.mode !== 'gym' && artifact.mode !== 'skill' && artifact.mode !== 'general' && (
            <button
              type="button"
              onClick={onToggleComplete}
              className="min-h-11 shrink-0 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#F4F4F5] transition hover:bg-[#1D1D1D]"
            >
              {completed ? 'Done' : 'Mark done'}
            </button>
          )}
        </div>
        <p className="text-[13px] font-normal text-[#8E8E93]">
          {blockerText}, {blockerPct}%
          {artifact.durationMinutes ? ` and shrunk to ${artifact.durationMinutes} min` : ''}
        </p>
      </div>

      {/* Inline Audio Strip */}
      {(audio?.base64 || spokenScript) && (
        <div className="flex items-start gap-3 rounded-2xl bg-[#141414] p-4">
          {audio?.base64 && (
            <button
              type="button"
              onClick={toggleAudio}
              aria-label={playing ? 'Pause nudge' : 'Play nudge'}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1D1D1D] text-[#F4F4F5] transition hover:bg-[#222222]"
            >
              {playing ? (
                <Pause className="h-4 w-4" strokeWidth={1.6} />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={1.6} />
              )}
            </button>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[15px] leading-[1.5] font-normal text-[#F4F4F5]">
              {spokenScript}
            </p>
            {audio?.base64 && (
              <button
                type="button"
                onClick={toggleAudio}
                className="mt-1 text-[13px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
              >
                {playing ? 'Pause nudge' : 'Replay nudge'}
              </button>
            )}
          </div>
          <audio
            ref={audioRef}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            className="hidden"
          />
        </div>
      )}

      {/* First physical step */}
      {artifact.firstPhysicalAction && (
        <p className="text-[15px] font-medium text-[#F4F4F5]">
          First: {artifact.firstPhysicalAction}
        </p>
      )}

      {/* Gym Exercises */}
      {Array.isArray(artifact.exercises) && artifact.exercises.length > 0 && (
        <div className="divide-y divide-[#222222] rounded-2xl bg-[#141414] px-4">
          {artifact.exercises.map((ex, i) => {
            const checked = Boolean(checkedItems[i]);
            return (
              <button
                key={i}
                type="button"
                onClick={() => setCheckedItems((prev) => ({ ...prev, [i]: !prev[i] }))}
                className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left transition"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      checked ? 'bg-[#F4F4F5] text-[#0A0A0A]' : 'bg-[#1D1D1D]'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                  </span>
                  <div>
                    <p
                      className={`text-[15px] font-normal ${
                        checked ? 'text-[#8E8E93] line-through' : 'text-[#F4F4F5]'
                      }`}
                    >
                      {ex.name}
                    </p>
                    {ex.note && <p className="text-[13px] text-[#8E8E93]">{ex.note}</p>}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[13px] text-[#8E8E93]">
                  {ex.sets}x{ex.reps}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Skill / General Checklist */}
      {Array.isArray(artifact.steps) && artifact.steps.length > 0 && (
        <div className="divide-y divide-[#222222] rounded-2xl bg-[#141414] px-4">
          {artifact.steps.map((step, i) => {
            const checked = Boolean(checkedItems[i]);
            return (
              <button
                key={i}
                type="button"
                onClick={() => setCheckedItems((prev) => ({ ...prev, [i]: !prev[i] }))}
                className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left"
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      checked ? 'bg-[#F4F4F5] text-[#0A0A0A]' : 'bg-[#1D1D1D]'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                  </span>
                  <span
                    className={`text-[15px] font-normal ${
                      checked ? 'text-[#8E8E93] line-through' : 'text-[#F4F4F5]'
                    }`}
                  >
                    {step.label}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[13px] text-[#8E8E93]">
                  {step.minutes}m
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Books Recap + Active Recall */}
      {artifact.mode === 'books' && (
        <div className="space-y-4 rounded-2xl bg-[#141414] p-5">
          {artifact.recallQuestion && (
            <div className="space-y-2">
              <p className="text-[13px] text-[#8E8E93]">Recall check</p>
              <p className="text-[15px] font-medium text-[#F4F4F5]">
                {artifact.recallQuestion}
              </p>
              {artifact.answerHint && (
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="text-[13px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
                >
                  {showHint ? artifact.answerHint : 'Show hint'}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleRecallSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={recallText}
              onChange={(e) => setRecallText(e.target.value)}
              placeholder="Write or speak your answer"
              className="min-h-11 min-w-0 flex-1 rounded-full bg-[#1D1D1D] px-4 text-[15px] text-[#F4F4F5] placeholder:text-[#8E8E93] outline-none"
            />
            <button
              type="button"
              onClick={toggleRecallVoice}
              aria-label="Speak answer"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${
                recallRecording
                  ? 'bg-[#F4F4F5] text-[#0A0A0A]'
                  : 'bg-[#1D1D1D] text-[#8E8E93] hover:text-[#F4F4F5]'
              }`}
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
              className="min-h-11 shrink-0 rounded-full bg-[#F4F4F5] px-5 text-[15px] font-medium text-[#0A0A0A] transition hover:opacity-90 disabled:opacity-40"
            >
              {checkingRecall ? 'Checking' : 'Check'}
            </button>
          </form>

          {recallResult && (
            <div className="space-y-1 rounded-xl bg-[#1D1D1D] p-4">
              <p className="text-[13px] text-[#8E8E93]">
                {recallResult.verdict} <span className="font-mono">{recallResult.score}%</span>
              </p>
              <p className="text-[15px] text-[#F4F4F5]">{recallResult.feedback}</p>
              {recallResult.missingPoint && (
                <p className="text-[13px] text-[#8E8E93]">{recallResult.missingPoint}</p>
              )}
            </div>
          )}

          {Array.isArray(artifact.recapPoints) && artifact.recapPoints.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowKeyPoints((v) => !v)}
                className="min-h-11 text-[13px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
              >
                {showKeyPoints ? 'Hide key points' : 'Show key points'}
              </button>
              {showKeyPoints && (
                <ul className="mt-2 space-y-2">
                  {artifact.recapPoints.map((pt, i) => (
                    <li key={i} className="text-[15px] font-normal text-[#F4F4F5]">
                      {pt}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Post Draft */}
      {artifact.mode === 'post' && (
        <div className="space-y-4 rounded-2xl bg-[#141414] p-5">
          <div className="flex items-center justify-between">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setPostTab('x')}
                className={`min-h-11 rounded-full px-4 text-[13px] font-medium transition ${
                  postTab === 'x'
                    ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                    : 'text-[#8E8E93] hover:text-[#F4F4F5]'
                }`}
              >
                X
              </button>
              <button
                type="button"
                onClick={() => setPostTab('linkedin')}
                className={`min-h-11 rounded-full px-4 text-[13px] font-medium transition ${
                  postTab === 'linkedin'
                    ? 'bg-[#1D1D1D] text-[#F4F4F5]'
                    : 'text-[#8E8E93] hover:text-[#F4F4F5]'
                }`}
              >
                LinkedIn
              </button>
            </div>
            <span className="font-mono text-[13px] text-[#8E8E93]">
              {postTab === 'x' ? `${editableX.length}/${MAX_X_CHARS}` : `${editableLi.length}`}
            </span>
          </div>

          <textarea
            value={activeDraft}
            maxLength={postTab === 'x' ? MAX_X_CHARS : 2000}
            onChange={(e) =>
              postTab === 'x' ? setEditableX(e.target.value) : setEditableLi(e.target.value)
            }
            rows={postTab === 'x' ? 4 : 6}
            className="w-full resize-none rounded-xl bg-[#1D1D1D] p-4 text-[15px] leading-[1.5] text-[#F4F4F5] outline-none"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleCopy(activeDraft)}
              className="min-h-11 rounded-full bg-[#F4F4F5] px-5 text-[15px] font-medium text-[#0A0A0A] transition hover:opacity-90"
            >
              {copied ? 'Copied' : 'Copy post'}
            </button>
            {postTab === 'x' && (
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(editableX)}`}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center rounded-full px-3 text-[15px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
              >
                Open on X
              </a>
            )}
          </div>
        </div>
      )}

      {/* Timer for Gym / Skill / General */}
      {(artifact.mode === 'gym' || artifact.mode === 'skill' || artifact.mode === 'general') && (
        <div className="rounded-2xl bg-[#141414] p-5">
          <FocusTimer
            initialSeconds={
              artifact.timerSeconds || (artifact.durationMinutes ? artifact.durationMinutes * 60 : 600)
            }
            workSeconds={artifact.workSeconds || 45}
            restSeconds={artifact.restSeconds || 30}
            enableWorkRest={artifact.mode === 'gym'}
            onCompleteMove={onToggleComplete}
            completed={completed}
          />
        </div>
      )}

      {/* Quiet Bottom Action Row */}
      <div className="flex flex-wrap items-center gap-2 pt-2">
        {canShrinkAgain && (
          <button
            type="button"
            onClick={handleShrink}
            disabled={shrinking}
            className="flex min-h-11 items-center gap-2 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#F4F4F5] transition hover:bg-[#1D1D1D] disabled:opacity-50"
          >
            {shrinking && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.6} />}
            {shrinking ? 'Shrinking' : 'Make it smaller'}
          </button>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setTranslateOpen((v) => !v)}
            disabled={translating}
            className="flex min-h-11 items-center gap-2 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#8E8E93] transition hover:bg-[#1D1D1D] hover:text-[#F4F4F5]"
          >
            {translating && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.6} />}
            Translate
          </button>

          {translateOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setTranslateOpen(false)} />
              <div className="absolute bottom-12 left-0 z-40 max-h-64 w-52 overflow-y-auto rounded-2xl bg-[#141414] p-1.5">
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handlePickTranslate(lang.code)}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-[15px] font-normal text-[#8E8E93] transition hover:bg-[#1D1D1D] hover:text-[#F4F4F5]"
                  >
                    <span>{lang.label}</span>
                    <span className="text-[13px]">{lang.nativeLabel}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {(artifact.mode === 'gym' || artifact.mode === 'skill' || artifact.mode === 'general') && (
          <button
            type="button"
            onClick={onToggleComplete}
            className="min-h-11 rounded-full px-3 text-[13px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
          >
            {completed ? 'Completed' : 'Mark done'}
          </button>
        )}

        <button
          type="button"
          onClick={() => setTraceOpen(true)}
          className="ml-auto min-h-11 rounded-full px-3 text-[13px] font-medium text-[#8E8E93] transition hover:text-[#F4F4F5]"
        >
          How this ran
        </button>
      </div>

      {translatedText && (
        <div className="rounded-2xl bg-[#141414] p-4 text-[15px] leading-[1.5] text-[#F4F4F5]">
          {translatedText}
        </div>
      )}

      <PipelineTraceDrawer
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        diagnosis={diagnosis}
        trace={pipelineTrace}
        totalCostInr={totalCostInr}
      />
    </div>
  );
}
