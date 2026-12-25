// Sarvam Product 1: Saaras v4 (Speech-to-Text)
// REST endpoint limit is 30 seconds. Uses `codemix` or `transcribe` across
// English + 10 Indian languages (Odia = `od-IN` on REST).

import { recordCreditEvent } from '../../db.js';
import {
  enforceAudioDuration,
  requireApiKey,
  withSarvamRetry,
} from '../../middleware/guardrails.js';

const STT_URL = 'https://api.sarvam.ai/speech-to-text';
const COST_PER_MIN_INR = 0.49;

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

  const data = await withSarvamRetry(
    async () => {
      const form = new FormData();
      const blob = new Blob([buffer], { type: mimeType || 'audio/webm' });
      form.append('file', blob, filename);
      form.append('model', 'saaras:v4');
      form.append('mode', mode);
      // Pass explicit language_code when chosen (helps short audio < 3s).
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
    note: `STT ${mode} (${languageCode || 'auto'})`,
  });

  return {
    transcript: String(data.transcript || '').trim(),
    languageCode: data.language_code || languageCode || 'en-IN',
    mode,
    estimatedCostInr,
  };
}
