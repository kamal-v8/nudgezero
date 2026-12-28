import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import type { DesignConfig } from '../designs';

interface VoiceOrbProps {
  design: DesignConfig;
  maxSeconds?: number;
  disabled?: boolean;
  isProcessing?: boolean;
  onAudioReady: (blob: Blob, durationSec: number) => void;
  onUserGesture?: () => void;
  onError: (msg: string) => void;
  onMicDenied?: () => void;
  onRecordingChange?: (recording: boolean) => void;
  energyRef?: React.MutableRefObject<number>;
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
  design,
  maxSeconds = 30,
  disabled = false,
  isProcessing = false,
  onAudioReady,
  onUserGesture,
  onError,
  onMicDenied,
  onRecordingChange,
  energyRef,
}: VoiceOrbProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const recordingRef = useRef(false);
  const processingRef = useRef(false);
  const designRef = useRef(design);
  const energyOutRef = useRef(energyRef);

  recordingRef.current = recording;
  processingRef.current = isProcessing;
  designRef.current = design;
  energyOutRef.current = energyRef;

  useEffect(() => {
    onRecordingChange?.(recording);
    if (!recording && energyOutRef.current) energyOutRef.current.current = 0;
  }, [recording, onRecordingChange]);

  function vibrate(ms: number | number[]) {
    try {
      if ('vibrate' in navigator) navigator.vibrate(ms);
    } catch {
      // Optional
    }
  }

  function cleanupAudio() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 260;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let smoothEnergy = 0;
    const timeData = new Uint8Array(128);

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const t = now * 0.001;
      const cx = size / 2;
      const cy = size / 2;
      const isRec = recordingRef.current;
      const isProc = processingRef.current;
      const d = designRef.current;

      ctx.clearRect(0, 0, size, size);

      let targetEnergy = 0;
      const analyser = analyserRef.current;
      if (isRec && analyser) {
        analyser.getByteTimeDomainData(timeData);
        let sum = 0;
        for (let i = 0; i < timeData.length; i++) {
          sum += Math.abs(timeData[i] - 128);
        }
        targetEnergy = Math.min(1, sum / timeData.length / 28);
      }
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.16;
      if (energyOutRef.current) energyOutRef.current.current = isRec ? smoothEnergy : 0;

      // Ambient halo (skipped for stark Swiss grid)
      if (d.orbStyle !== 'brutalist') {
        const glowRadius = 96 + smoothEnergy * 28 + Math.sin(t * 1.4) * 5;
        const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, glowRadius);
        grad.addColorStop(0, isRec ? d.orbAccentSoft : isProc ? d.orbProc : d.orbGlow);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Per-edition distinct geometric craft
      if (d.orbStyle === 'brutalist') {
        // Swiss crosshairs + crisp hard square frame
        ctx.save();
        ctx.strokeStyle = isRec ? d.orbAccent : d.orbRing;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - 96, cy - 96, 192, 192);
        ctx.beginPath();
        ctx.moveTo(cx - 116, cy);
        ctx.lineTo(cx + 116, cy);
        ctx.moveTo(cx, cy - 116);
        ctx.lineTo(cx, cy + 116);
        ctx.stroke();

        const boxR = 68 + smoothEnergy * 18 + Math.sin(t * 2) * (isRec ? 3 : 1.5);
        ctx.strokeStyle = isRec || isProc ? d.orbAccent : d.orbSecondary;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - boxR, cy - boxR, boxR * 2, boxR * 2);
        ctx.restore();
      } else if (d.orbStyle === 'enso') {
        // Organic hand-brushed Japanese Enso arc
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(isProc ? t * 0.6 : Math.sin(t * 0.3) * 0.08);
        const ensoR = 78 + smoothEnergy * 16 + Math.sin(t * 0.9) * 3;
        ctx.strokeStyle = isRec ? d.orbAccent : d.orbSecondary;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, ensoR, 0.25, Math.PI * 2 - 0.38);
        ctx.stroke();

        ctx.strokeStyle = d.orbTick;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, ensoR + 18, 0.9, Math.PI * 2 - 0.6);
        ctx.stroke();
        ctx.restore();
      } else if (d.orbStyle === 'astrolabe') {
        // Golden celestial astrolabe counter-rotating rings
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = d.orbRing;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 102, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(t * (isProc ? 0.8 : 0.12));
        ctx.strokeStyle = isRec ? d.orbAccent : d.orbSecondary;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 92, 62 + smoothEnergy * 18, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(-t * (isProc ? 1.3 : 0.22));
        ctx.beginPath();
        ctx.ellipse(0, 0, 62 + smoothEnergy * 18, 92, Math.PI / 4, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? d.orbAccent : d.orbTick;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 102, Math.sin(a) * 102, i % 2 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (d.orbStyle === 'radar') {
        // Emerald CRT phosphor radar sweep + concentric range rings
        ctx.save();
        ctx.translate(cx, cy);
        for (const rr of [56, 78, 100]) {
          ctx.strokeStyle = d.orbRing;
          ctx.lineWidth = 1;
          ctx.setLineDash(rr === 78 ? [4, 5] : []);
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        const sweepAngle = t * (isRec ? 2.6 : isProc ? 3.4 : 0.9);
        const sweepGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 100);
        sweepGrad.addColorStop(0, 'rgba(74, 222, 128, 0)');
        sweepGrad.addColorStop(1, isRec ? 'rgba(74, 222, 128, 0.28)' : 'rgba(74, 222, 128, 0.14)');
        ctx.fillStyle = sweepGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 100, sweepAngle - 0.55, sweepAngle);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = d.orbAccent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sweepAngle) * (100 + smoothEnergy * 16), Math.sin(sweepAngle) * (100 + smoothEnergy * 16));
        ctx.stroke();
        ctx.restore();
      } else {
        // Orbital outer ring + watch/hardware ticks
        ctx.save();
        ctx.strokeStyle = isRec ? d.orbAccentSoft : d.orbRing;
        ctx.lineWidth = d.orbStyle === 'dial' ? 1.5 : 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 98, 0, Math.PI * 2);
        ctx.stroke();

        const ticks = d.orbStyle === 'dial' ? 48 : 36;
        for (let i = 0; i < ticks; i++) {
          const angle = (i / ticks) * Math.PI * 2 + (isProc ? t * 0.55 : t * 0.04);
          const r1 = 104;
          const r2 = i % 4 === 0 ? 113 : i % 2 === 0 ? 109 : 107;
          ctx.strokeStyle = isRec && i % 2 === 0 ? d.orbAccent : d.orbTick;
          ctx.lineWidth = d.orbStyle === 'dial' && i % 4 === 0 ? 1.6 : 1;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
          ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
          ctx.stroke();
        }
        ctx.restore();

        // Living organic radial waveform
        const layers = isRec || d.orbStyle === 'aurora' ? 2 : 1;
        for (let l = 0; l < layers; l++) {
          const baseR = 66 + l * 11 + smoothEnergy * (l === 0 ? 10 : 18);
          const points = 96;
          ctx.beginPath();
          for (let i = 0; i <= points; i++) {
            const theta = (i / points) * Math.PI * 2;
            let wave =
              Math.sin(theta * 3 + t * (isProc ? 3.2 : 1.1) + l * 1.4) * (isProc ? 5 : 2.6) +
              Math.cos(theta * 5 - t * (isProc ? 2.1 : 0.8)) * (isProc ? 3 : 1.5);

            if (isRec && analyser) {
              const idx = Math.floor(((i % points) / points) * timeData.length);
              const sample = (timeData[idx] - 128) / 128;
              wave += sample * (l === 0 ? 28 : 18);
            }

            const r = baseR + wave;
            const x = cx + Math.cos(theta) * r;
            const y = cy + Math.sin(theta) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();

          if (isRec) {
            ctx.strokeStyle = l === 0 ? d.orbAccent : d.orbSecondary;
            ctx.lineWidth = l === 0 ? 2.3 : 1.4;
          } else if (isProc) {
            ctx.strokeStyle = d.orbProc;
            ctx.lineWidth = 1.9;
          } else {
            ctx.strokeStyle = l === 0 ? d.orbAccentSoft : d.orbSecondary;
            ctx.lineWidth = l === 0 ? 1.5 : 1.1;
          }
          ctx.stroke();
        }
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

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
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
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
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.85;
        source.connect(analyser);
        analyserRef.current = analyser;
      } catch {
        // Proceed without live amplitude ring
      }

      startedAtRef.current = Date.now();
      setRecording(true);
      setElapsed(0);
      vibrate(25);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        const sec = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(sec);
        if (sec >= maxSeconds) stopRecording();
      }, 100);
    } catch {
      cleanupAudio();
      setRecording(false);
      onError('Microphone access was denied. Type below or pick a sample.');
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
  const ringRadius = 114;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);
  const isSharp = design.id === 'swiss';

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative flex h-[196px] w-[196px] items-center justify-center sm:h-[260px] sm:w-[260px]">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 scale-[0.76] sm:scale-100"
        />

        {recording && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
            viewBox="0 0 260 260"
          >
            <circle
              cx="130"
              cy="130"
              r={ringRadius}
              fill="none"
              stroke="var(--nz-accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-100"
            />
          </svg>
        )}

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={disabled || isProcessing}
          aria-label={recording ? 'Stop recording' : 'Start speaking'}
          className={`relative z-10 flex h-20 w-20 items-center justify-center transition duration-200 select-none sm:h-24 sm:w-24 ${
            isSharp ? 'rounded-none' : 'rounded-full'
          } ${!recording ? 'nz-orb-idle' : ''} ${
            isProcessing ? 'cursor-wait opacity-80' : 'hover:scale-[1.03] active:scale-[0.97]'
          }`}
          style={{
            background: recording ? 'var(--nz-orb-active-bg)' : 'var(--nz-orb-bg)',
            color: recording ? 'var(--nz-orb-active-ink)' : undefined,
            border: recording ? 'none' : '1px solid var(--nz-border-strong)',
            boxShadow: isSharp ? '4px 4px 0 var(--nz-accent)' : 'var(--nz-shadow)',
          }}
        >
          {recording ? (
            <Square className="h-6 w-6 fill-current" strokeWidth={1.6} />
          ) : (
            <Mic className="h-7 w-7" strokeWidth={1.6} />
          )}
        </button>
      </div>

      <p
        className="mt-1 text-center text-[13px]"
        style={{ color: recording ? 'var(--nz-accent-text)' : 'var(--nz-ink-muted)' }}
      >
        {isProcessing ? (
          'Listening, diagnosing, building your move'
        ) : recording ? (
          <span className="nz-mono tabular-nums">
            {`00:${String(remainingSec).padStart(2, '0')} remaining, tap to finish`}
          </span>
        ) : (
          'Rant in any language'
        )}
      </p>
    </div>
  );
}
