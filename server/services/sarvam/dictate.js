// Sarvam Product 8: Dictate (POST /v2/dictate)
// Turns speech (up to 30s, <=10 MB) into clean, punctuated, ready-to-send text
// with filler removal — used for Post drafts and clean Talk Back voice adjustments.
// Gotchas:
// - Odia is `or-IN` on Dictate (not `od-IN`).
// - Always check `degraded`: degraded clips fall back to raw transcript and are NOT billed.
// - Send `style` as a JSON string multipart part; never send empty-string parts or trailing slash.

import { recordCreditEvent } from '../../db.js';
import { GuardrailError, LIMITS, requireApiKey, withSarvamRetry } from '../../middleware/guardrails.js';

const DICTATE_URL = 'https://api.sarvam.ai/v2/dictate';
const COST_PER_MIN_INR = 0.5;

function normalizeDictateMime(mimeType = '') {
  const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean.includes('mp4') || clean.includes('m4a') || clean.includes('aac')) {
    return { mime: 'audio/mp4', ext: 'm4a' };
  }
  if (clean.includes('wav')) return { mime: 'audio/wav', ext: 'wav' };
  if (clean.includes('mpeg') || clean.includes('mp3')) return { mime: 'audio/mpeg', ext: 'mp3' };
  if (clean.includes('ogg') || clean.includes('opus')) return { mime: 'audio/ogg', ext: 'ogg' };
  return { mime: 'audio/webm', ext: 'webm' };
}

function mapDictateLanguage(code) {
  if (!code || code === 'auto') return 'auto';
  if (code === 'od-IN') return 'or-IN'; // Dictate expects or-IN for Odia
  return code;
}

export async function dictateClip({
  buffer,
  filename = 'dictate.webm',
  mimeType = 'audio/webm',
  languageCode = 'auto',
  mode = 'codemix',
  stylePreset = 'clean',
  styleRules = '',
  durationSec,
}) {
  if (!buffer || buffer.length === 0) {
    throw new GuardrailError('Empty audio recording.', 400, 'EMPTY_AUDIO');
  }
  if (durationSec && durationSec > LIMITS.maxAudioSeconds + 2) {
    throw new GuardrailError(
      `Dictate clips are limited to ${LIMITS.maxAudioSeconds} seconds.`,
      400,
      'AUDIO_TOO_LONG'
    );
  }

  const { mime, ext } = normalizeDictateMime(mimeType);
  const safeName = filename.includes('.') ? filename : `dictate.${ext}`;
  const lang = mapDictateLanguage(languageCode);
  const apiKey = requireApiKey();

  const styleObj = { preset: stylePreset };
  if (styleRules && String(styleRules).trim()) {
    styleObj.rules = String(styleRules).trim().slice(0, 2000);
  }

  const data = await withSarvamRetry(
    async () => {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), safeName);
      form.append('language_code', lang);
      form.append('mode', mode);
      form.append('style', JSON.stringify(styleObj));

      const res = await fetch(DICTATE_URL, {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
        },
        body: form,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const err = new Error(`Dictate failed (${res.status}): ${body.slice(0, 200)}`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'dictate-v1' }
  );

  const degraded = data.degraded ?? null;
  const approxMinutes = Math.max(0.1, (durationSec || Math.max(3, buffer.length / 16000)) / 60);
  // Degraded clips are NOT billed by Sarvam
  const estimatedCostInr = degraded ? 0 : Number((approxMinutes * COST_PER_MIN_INR).toFixed(4));

  recordCreditEvent({
    service: 'dictate-v1',
    units: Number(approxMinutes.toFixed(2)),
    unitType: 'minutes',
    estimatedCostInr,
    note: degraded ? `Dictate degraded (${degraded})` : `Dictate ${lang}`,
  });

  return {
    text: String(data.text || data.transcript || '').trim(),
    rawTranscript: String(data.transcript || data.text || '').trim(),
    languageCode: data.language_code || lang,
    degraded,
    mimeType: mime,
    estimatedCostInr,
  };
}
