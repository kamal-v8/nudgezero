// Sarvam Product 5: Mayura / Sarvam Translate + Language Identification (LID)
// Powers automatic language detection and instant localization across all 10 Indian languages.

import { resolveLanguage } from '../../config/languages.js';
import { recordCreditEvent } from '../../db.js';
import { requireApiKey, withSarvamRetry } from '../../middleware/guardrails.js';

const LID_URL = 'https://api.sarvam.ai/text-lid';
const TRANSLATE_URL = 'https://api.sarvam.ai/translate';
const LID_COST_PER_1K = 0.35;
const TRANSLATE_COST_PER_1K = 2.0;

export async function identifyLanguage(text) {
  const input = String(text || '').trim().slice(0, 1000);
  if (!input) {
    return { languageCode: 'en-IN', probability: 0, scriptCode: null, estimatedCostInr: 0 };
  }

  const apiKey = requireApiKey();
  const data = await withSarvamRetry(
    async () => {
      const res = await fetch(LID_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({ input }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const err = new Error(`Language ID failed (${res.status}): ${body.slice(0, 200)}`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'text-lid' }
  );

  const estimatedCostInr = Number(((input.length / 1000) * LID_COST_PER_1K).toFixed(4));
  recordCreditEvent({
    service: 'translate-lid',
    units: input.length,
    unitType: 'chars',
    estimatedCostInr,
    note: `LID -> ${data.language_code || 'unknown'}`,
  });

  return {
    languageCode: data.language_code || 'en-IN',
    scriptCode: data.script_code || null,
    estimatedCostInr,
  };
}

export async function translateText({
  text,
  sourceLanguageCode = 'auto',
  targetLanguageCode = 'hi-IN',
  mode = 'modern-colloquial',
}) {
  const input = String(text || '').trim().slice(0, 2000);
  if (!input) {
    return { translatedText: '', sourceLanguageCode, targetLanguageCode, estimatedCostInr: 0 };
  }

  const target = resolveLanguage(targetLanguageCode);
  const apiKey = requireApiKey();

  const data = await withSarvamRetry(
    async () => {
      const res = await fetch(TRANSLATE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          input,
          source_language_code: sourceLanguageCode === 'auto' ? 'auto' : resolveLanguage(sourceLanguageCode).code,
          target_language_code: target.code,
          model: 'sarvam-translate:v1',
          mode,
          enable_preprocessing: true,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const err = new Error(`Translate failed (${res.status}): ${body.slice(0, 200)}`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'translate' }
  );

  const estimatedCostInr = Number(((input.length / 1000) * TRANSLATE_COST_PER_1K).toFixed(4));
  recordCreditEvent({
    service: 'translate',
    units: input.length,
    unitType: 'chars',
    estimatedCostInr,
    note: `Translate -> ${target.code}`,
  });

  return {
    translatedText: data.translated_text || input,
    sourceLanguageCode: data.source_language_code || sourceLanguageCode,
    targetLanguageCode: target.code,
    estimatedCostInr,
  };
}
