// Sarvam Product 1: Saaras v4 (Speech-to-Text)
// REST endpoint limit is 30 seconds. Uses `codemix` or `transcribe` across
// English + 10 Indian languages (Odia = `od-IN` on REST).
// Normalizes MediaRecorder MIME types across Chrome, Firefox, and Safari.

import { recordCreditEvent } from '../../db.js';
import {
  enforceAudioDuration,
  requireApiKey,
  withSarvamRetry,
} from '../../middleware/guardrails.js';

const STT_URL = 'https://api.sarvam.ai/speech-to-text';
const COST_PER_MIN_INR = 0.49;

function normalizeAudioUpload(mimeType = '', originalName = 'rant.webm') {
  const base = String(mimeType).split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/x-m4a' || base === 'audio/m4a' || /\.m4a$|\.mp4$/i.test(originalName)) {
    return { cleanMime: 'audio/mp4', filename: 'rant.mp4' };
  }
  if (base === 'audio/ogg' || base === 'application/ogg' || /\.ogg$/i.test(originalName)) {
    return { cleanMime: 'audio/ogg', filename: 'rant.ogg' };
  }
  if (base === 'audio/wav' || base === 'audio/x-wav' || /\.wav$/i.test(originalName)) {
    return { cleanMime: 'audio/wav', filename: 'rant.wav' };
  }
  if (base === 'audio/mpeg' || base === 'audio/mp3' || /\.mp3$/i.test(originalName)) {
    return { cleanMime: 'audio/mpeg', filename: 'rant.mp3' };
  }
  return { cleanMime: 'audio/webm', filename: 'rant.webm' };
}

export async function transcribeAudio({
  buffer,
  filename = 'rant.webm',
  mimeType = 'audio/webm',
  languageCode,
  mode = 'codemix',
  durationSec,
}) {
  enforceAudioDuration(durationSec);
  const apiKey = requireApiKey();
  const normalized = normalizeAudioUpload(mimeType, filename);

  const data = await withSarvamRetry(
    async () => {
      const form = new FormData();
      const blob = new Blob([buffer], { type: normalized.cleanMime });
      form.append('file', blob, normalized.filename);
      form.append('model', 'saaras:v4');
      form.append('mode', mode);
      if (languageCode && languageCode !== 'auto') {
        form.append('language_code', languageCode);
      }

      const res = await fetch(STT_URL, {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
        },
        body: form,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const err = new Error(`Saaras v4 STT failed (${res.status}): ${body.slice(0, 240)}`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'saaras:v4' }
  );

  const billableMinutes = Math.max(0.1, Number(durationSec || 10) / 60);
  const estimatedCostInr = Number((billableMinutes * COST_PER_MIN_INR).toFixed(4));

  recordCreditEvent({
    service: 'saaras-v4',
    units: Number(billableMinutes.toFixed(2)),
    unitType: 'min',
    estimatedCostInr,
    note: `STT ${mode} (${languageCode || 'auto'}, ${normalized.cleanMime})`,
  });

  return {
    transcript: String(data.transcript || '').trim(),
    languageCode: data.language_code || languageCode || 'en-IN',
    mode,
    mimeType: normalized.cleanMime,
    estimatedCostInr,
  };
}
