// Credit & reliability guardrails for Sarvam AI API calls.
// - Hard caps keep the 1,000-credit hackathon budget safe.
// - HTTP 402 stops immediately (no retry can fix exhausted credits).
// - HTTP 429 / 503 retry with exponential backoff (max 2 retries).
// - Document AI polling interval is always >= 5 seconds.

export const LIMITS = {
  maxAudioSeconds: Math.min(30, Number(process.env.MAX_AUDIO_SECONDS || 30)), // Saaras v4 REST limit is 30s
  maxAudioBytes: 8 * 1024 * 1024, // 8 MB
  maxTtsChars: Number(process.env.MAX_TTS_CHARS || 500),
  maxBookTtsChars: Number(process.env.MAX_BOOK_TTS_CHARS || 1200),
  maxDocAiPages: Number(process.env.MAX_DOC_AI_PAGES || 3),
  maxDocBytes: 10 * 1024 * 1024, // 10 MB
  minPollIntervalMs: 5000,
  estimatedBudget: Number(process.env.ESTIMATED_CREDIT_BUDGET || 1000),
};

export class GuardrailError extends Error {
  constructor(message, statusCode = 400, code = 'GUARDRAIL_ERROR') {
    super(message);
    this.name = 'GuardrailError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function extractHttpStatus(err) {
  if (!err) return 0;
  return Number(
    err.statusCode ??
    err.status ??
    err.response?.status ??
    0
  );
}

export async function withSarvamRetry(fn, { label = 'sarvam', maxRetries = 2, baseDelayMs = 800 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = extractHttpStatus(err);

      // 402 = exhausted credits: fail immediately, never retry.
      if (status === 402) {
        throw new GuardrailError(
          `Sarvam credits exhausted (HTTP 402 during ${label}). Stopped immediately with zero retries.`,
          402,
          'CREDITS_EXHAUSTED'
        );
      }

      // 403 = invalid or missing key: do not retry.
      if (status === 403 || status === 401) {
        throw new GuardrailError(
          `Sarvam authentication failed (HTTP ${status} during ${label}). Check SARVAM_API_KEY in .env.`,
          status,
          'AUTH_ERROR'
        );
      }

      const retryable = status === 429 || status === 502 || status === 503;
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }

      const delay = baseDelayMs * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export function enforceAudioDuration(durationSec) {
  if (durationSec === undefined || durationSec === null || Number.isNaN(Number(durationSec))) {
    return;
  }
  const sec = Number(durationSec);
  if (sec > LIMITS.maxAudioSeconds) {
    throw new GuardrailError(
      `Audio is ${sec.toFixed(1)}s. Hard cap is ${LIMITS.maxAudioSeconds}s to match Saaras v4 REST limit and protect credits.`,
      400,
      'AUDIO_TOO_LONG'
    );
  }
}

export function clampTtsText(text, { isBookRecap = false } = {}) {
  const cleaned = String(text || '').trim().replace(/\s+/g, ' ');
  const cap = isBookRecap ? LIMITS.maxBookTtsChars : LIMITS.maxTtsChars;
  if (cleaned.length <= cap) return cleaned;
  const sliced = cleaned.slice(0, cap);
  const lastPeriod = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('।'), sliced.lastIndexOf('?'), sliced.lastIndexOf('!'));
  return lastPeriod > cap * 0.6 ? sliced.slice(0, lastPeriod + 1) : sliced.trim();
}

export function estimatePdfPageCount(buffer) {
  // Lightweight, dependency-free PDF page count heuristic (counts `/Type /Page` entries excluding `/Pages`).
  const text = buffer.toString('latin1');
  const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 1;
}

export function enforceDocPageCap(buffer, mimeType) {
  if (mimeType === 'application/pdf') {
    const pages = estimatePdfPageCount(buffer);
    if (pages > LIMITS.maxDocAiPages) {
      throw new GuardrailError(
        `PDF appears to have ${pages} pages. Hard cap is ${LIMITS.maxDocAiPages} pages per upload to protect credits.`,
        400,
        'TOO_MANY_PAGES'
      );
    }
    return pages;
  }
  // Single image counts as 1 page.
  return 1;
}

export function requireApiKey() {
  const key = process.env.SARVAM_API_KEY;
  if (!key || key === 'your_sarvam_api_key_here') {
    throw new GuardrailError(
      'SARVAM_API_KEY is not configured. Copy .env.example to .env and add your key.',
      500,
      'MISSING_API_KEY'
    );
  }
  return key;
}
