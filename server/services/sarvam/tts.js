// Sarvam Product 4: Env-Configured Text-to-Speech (Bulbul / latest preview TTS)
// CONFIDENTIALITY RULE:
// - Model ID and optional base URL are read strictly from `.env`.
// - Never log, print, or expose `SARVAM_TTS_MODEL` or `SARVAM_TTS_BASE_URL` in
//   responses, error messages, or UI payloads.
// - Always return the safe public label "Sarvam's latest TTS model".

import { resolveLanguage } from '../../config/languages.js';
import { recordCreditEvent } from '../../db.js';
import {
  clampTtsText,
  requireApiKey,
  withSarvamRetry,
} from '../../middleware/guardrails.js';

const PUBLIC_TTS_LABEL = "Sarvam's latest TTS model";
const DEFAULT_PUBLIC_MODEL = 'bulbul:v4-flash';
const DEFAULT_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
const COST_PER_1K_CHARS_INR = 2.0;

function resolveTtsEndpoint() {
  const customBase = process.env.SARVAM_TTS_BASE_URL?.trim();
  if (!customBase) return DEFAULT_TTS_URL;
  const normalized = customBase.replace(/\/+$/, '');
  return normalized.endsWith('/text-to-speech')
    ? normalized
    : `${normalized}/text-to-speech`;
}

export async function synthesizeSpeech({
  text,
  languageCode = 'en-IN',
  isBookRecap = false,
  pace = 1.0,
}) {
  const apiKey = requireApiKey();
  const model = process.env.SARVAM_TTS_MODEL?.trim() || DEFAULT_PUBLIC_MODEL;
  const customSpeaker = process.env.SARVAM_TTS_SPEAKER?.trim();
  const lang = resolveLanguage(languageCode);
  const safeText = clampTtsText(text, { isBookRecap });

  if (!safeText) {
    return {
      audioBase64: null,
      mimeType: 'audio/wav',
      chars: 0,
      estimatedCostInr: 0,
      providerLabel: PUBLIC_TTS_LABEL,
    };
  }

  const endpoint = resolveTtsEndpoint();
  const payload = {
    text: safeText,
    language_code: lang.code,
    model,
    speaker: customSpeaker || lang.ttsSpeaker,
    enable_preprocessing: true,
    pace: Math.min(1.5, Math.max(0.7, Number(pace) || 1.0)),
    output_audio_codec: 'wav',
  };

  const data = await withSarvamRetry(
    async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        // Deliberately omit endpoint URL and model ID from error message.
        const err = new Error(`TTS synthesis failed (HTTP ${res.status}).`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'tts' }
  );

  const audioBase64 = Array.isArray(data.audios) ? data.audios[0] || null : null;
  const chars = safeText.length;
  const estimatedCostInr = Number(((chars / 1000) * COST_PER_1K_CHARS_INR).toFixed(4));

  recordCreditEvent({
    service: 'tts',
    units: chars,
    unitType: 'chars',
    estimatedCostInr,
    note: `${PUBLIC_TTS_LABEL} (${lang.code})`,
  });

  return {
    audioBase64,
    mimeType: 'audio/wav',
    chars,
    estimatedCostInr,
    providerLabel: PUBLIC_TTS_LABEL,
    languageCode: lang.code,
  };
}
