import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';

interface VoiceOrbProps {
  maxSeconds?: number;
  disabled?: boolean;
  isProcessing?: boolean;
  onAudioReady: (blob: Blob, durationSec: number) => void;
  onError: (msg: string) => void;
}

export function VoiceOrb({
  maxSeconds = 30,
  disabled = false,
  isProcessing = false,
  onAudioReady,
  onError,
}: VoiceOrbProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  function vibrate(ms: number | number[]) {
    try {
      if ('vibrate' in navigator) navigator.vibrate(ms);
    } catch {
      // Haptics optional
    }
  }

  function cleanupAudio() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLevel(0);
  }

  useEffect(() => {
    return () => {
      cleanupAudio();
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function startRecording() {
    if (disabled || isProcessing || recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const durationSec = Math.max(0.5, (Date.now() - startedAtRef.current) / 1000);
        const type = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        cleanupAudio();
        setRecording(false);
        setElapsed(0);
        if (blob.size > 200) {
          vibrate([15, 30, 15]);
          onAudioReady(blob, Math.min(maxSeconds, durationSec));
        }
      };

      // Live Web Audio amplitude ring
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tickWave = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        setLevel(Math.min(1, avg / 95));
        rafRef.current = requestAnimationFrame(tickWave);
      };
      tickWave();

      startedAtRef.current = Date.now();
      setRecording(true);
      setElapsed(0);
      vibrate(25);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        const sec = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(sec);
        if (sec >= maxSeconds) {
          stopRecording();
        }
      }, 100);
    } catch {
      cleanupAudio();
      setRecording(false);
      onError('Microphone permission denied or unavailable. You can type your rant below instead.');
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }

  const progress = Math.min(1, elapsed / maxSeconds);
  const ringRadius = 70;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);
  const pulseScale = recording ? 1 + level * 0.14 : 1;

  return (
    <div className="flex flex-col items-center justify-center py-4">
      <div className="relative flex h-44 w-44 items-center justify-center">
        {/* Progress ring (30s Saaras v4 REST cap) */}
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 160 160">
          <circle
            cx="80"
            cy="80"
            r={ringRadius}
            fill="none"
            stroke="rgb(39 39 42)"
            strokeWidth="3"
          />
          {recording && (
            <circle
              cx="80"
              cy="80"
              r={ringRadius}
              fill="none"
              stroke="rgb(250 250 250)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-100"
            />
          )}
        </svg>

        {/* Tactile breathing halo */}
        {recording && (
          <div
            className="absolute h-28 w-28 rounded-full border border-zinc-500/50 transition-transform duration-75"
            style={{ transform: `scale(${1.05 + level * 0.35})` }}
          />
        )}

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={disabled || isProcessing}
          aria-label={recording ? 'Stop recording' : 'Tap to speak'}
          className={`relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full transition-all duration-150 select-none ${
            isProcessing
              ? 'cursor-wait border border-zinc-700 bg-zinc-900 text-zinc-400'
              : recording
              ? 'bg-zinc-50 text-zinc-950 shadow-[0_0_40px_rgba(255,255,255,0.22)]'
              : 'border border-zinc-700 bg-zinc-900 text-zinc-50 hover:border-zinc-400 hover:bg-zinc-800 active:scale-95'
          }`}
          style={{ transform: `scale(${pulseScale})` }}
        >
          {isProcessing ? (
            <Loader2 className="h-8 w-8 animate-spin" />
          ) : recording ? (
            <Square className="h-7 w-7 fill-current" />
          ) : (
            <Mic className="h-8 w-8" />
          )}
        </button>
      </div>

      <div className="mt-2 text-center">
        {isProcessing ? (
          <p className="font-mono text-xs tracking-wide text-zinc-400">
            LISTENING → DIAGNOSING → BUILDING
          </p>
        ) : recording ? (
          <p className="font-mono text-xs text-zinc-200">
            {elapsed.toFixed(1)}s / {maxSeconds}s · tap to execute
          </p>
        ) : (
          <p className="text-xs text-zinc-500">
            Tap & rant what you&apos;re avoiding <span className="text-zinc-600">(max {maxSeconds}s)</span>
          </p>
        )}
      </div>
    </div>
  );
}
