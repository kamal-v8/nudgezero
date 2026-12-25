import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';

interface VoiceOrbProps {
  maxSeconds?: number;
  disabled?: boolean;
  isProcessing?: boolean;
  onAudioReady: (blob: Blob, durationSec: number) => void;
  onUserGesture?: () => void;
  onError: (msg: string) => void;
  onMicDenied?: () => void;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export function VoiceOrb({
  maxSeconds = 30,
  disabled = false,
  isProcessing = false,
  onAudioReady,
  onUserGesture,
  onError,
  onMicDenied,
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
      // Optional haptics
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
    onUserGesture?.();

    if (!navigator.mediaDevices?.getUserMedia) {
      onError('Voice capture is unavailable in this browser. Type below instead.');
      onMicDenied?.();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const durationSec = Math.max(0.5, (Date.now() - startedAtRef.current) / 1000);
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        cleanupAudio();
        setRecording(false);
        setElapsed(0);
        if (blob.size > 200) {
          vibrate([15, 30, 15]);
          onAudioReady(blob, Math.min(maxSeconds, durationSec));
        }
      };

      try {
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
      } catch {
        // Continue recording cleanly without amplitude ring
      }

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
      onError('Microphone access was denied. Type below instead.');
      onMicDenied?.();
    }
  }

  function stopRecording() {
    onUserGesture?.();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }

  const remainingSec = Math.max(0, Math.ceil(maxSeconds - elapsed));
  const progress = Math.min(1, elapsed / maxSeconds);
  const ringRadius = 70;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center justify-center py-4">
      <div className="relative flex h-40 w-40 items-center justify-center">
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 160 160">
          <circle
            cx="80"
            cy="80"
            r={ringRadius}
            fill="none"
            stroke="#1D1D1D"
            strokeWidth="2"
          />
          {recording && (
            <circle
              cx="80"
              cy="80"
              r={ringRadius}
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-100"
            />
          )}
        </svg>

        {recording && (
          <div
            className="absolute h-28 w-28 rounded-full bg-[#1D1D1D] transition-transform duration-75"
            style={{ transform: `scale(${1 + level * 0.25})` }}
          />
        )}

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={disabled || isProcessing}
          aria-label={recording ? 'Stop recording' : 'Start speaking'}
          className={`relative z-10 flex h-24 w-24 items-center justify-center rounded-full transition duration-150 select-none ${
            isProcessing
              ? 'cursor-wait bg-[#141414] text-[#8E8E93]'
              : recording
              ? 'bg-[#F4F4F5] text-[#0A0A0A]'
              : 'bg-[#141414] text-[#F4F4F5] hover:bg-[#1D1D1D]'
          }`}
        >
          {isProcessing ? (
            <Loader2 className="h-7 w-7 animate-spin" strokeWidth={1.6} />
          ) : recording ? (
            <Square className="h-6 w-6 fill-current" strokeWidth={1.6} />
          ) : (
            <Mic className="h-7 w-7" strokeWidth={1.6} />
          )}
        </button>
      </div>

      <p className="mt-3 text-[13px] font-normal text-[#8E8E93]">
        {isProcessing ? (
          'Building your next move'
        ) : recording ? (
          <span className="font-mono text-[#F4F4F5]">{`00:${String(remainingSec).padStart(2, '0')} left`}</span>
        ) : (
          'Tap to speak'
        )}
      </p>
    </div>
  );
}
