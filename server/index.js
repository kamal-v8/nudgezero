import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INDIC_LANGUAGE_COUNT,
  SUPPORTED_LANGUAGES,
  resolveLanguage,
} from './config/languages.js';
import {
  clearAllSessions,
  getCreditSummary,
  getMotionStats,
  getSessionById,
  getStorageEngine,
  getTodaySpentInr,
  listSessions,
  listSessionsWithEmbeddings,
  restoreSessions,
  saveSession,
  saveSessionEmbedding,
  toggleSessionComplete,
  updateSessionArtifact,
} from './db.js';
import {
  checkRateLimit,
  enforceSpendCaps,
  getCachedDemo,
  getShieldStatus,
  makeDemoCacheKey,
  setCachedDemo,
} from './middleware/creditShield.js';
import {
  GuardrailError,
  LIMITS,
  extractHttpStatus,
} from './middleware/guardrails.js';
import { dictateClip } from './services/sarvam/dictate.js';
import { extractBookExcerpt } from './services/sarvam/documentAi.js';
import { embedText, findBestMemoryMatch } from './services/sarvam/embeddings.js';
import {
  checkBookRecall,
  generateClarifyQuestions,
  generateExecutionArtifact,
  refineArtifact,
  shrinkArtifactFurther,
} from './services/sarvam/llm105b.js';
import { diagnoseProcrastination } from './services/sarvam/prism.js';
import { transcribeAudio } from './services/sarvam/saaras.js';
import { identifyLanguage, translateText } from './services/sarvam/translate.js';
import { PUBLIC_TTS_LABEL, synthesizeSpeech } from './services/sarvam/tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.SARVAM_API_KEY) {
  const dotenv = await import('dotenv');
  dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
}

const app = express();
const PORT = Number(process.env.PORT || 3001);
// Trust Railway / reverse proxy headers so per-IP rate limits see real client IPs
app.set('trust proxy', 1);

const nudgeLimit = checkRateLimit('nudge', { preLimit: 10, judgeLimit: 30, enforceCooldown: true });
const bookLimit = checkRateLimit('books', { preLimit: 3, judgeLimit: 10, enforceCooldown: true });
const utilityLimit = checkRateLimit('utility', { preLimit: 15, judgeLimit: 40 });
const spendGuard = enforceSpendCaps(getTodaySpentInr);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true,
  })
);
app.use(express.json({ limit: '2mb' }));

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITS.maxAudioBytes },
});

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITS.maxDocBytes },
});

function handleError(res, err) {
  if (err instanceof GuardrailError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  const status = extractHttpStatus(err) || 500;
  return res.status(status >= 400 && status < 600 ? status : 500).json({
    error: err?.message || 'Unexpected server error.',
  });
}

// Health check: never exposes API key, unreleased TTS model ID, or preview URL.
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'nudgezero-server',
    storage: getStorageEngine(),
    hasApiKey: Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY !== 'your_sarvam_api_key_here'),
    indicLanguages: INDIC_LANGUAGE_COUNT,
    ttsLabel: PUBLIC_TTS_LABEL,
    products: [
      'saaras-v4',
      'sarvam-prism',
      'sarvam-105b',
      'sarvam-tts',
      'translate',
      'document-ai',
      'embeddinggemma-2',
      'dictate-v1',
    ],
    limits: {
      maxAudioSeconds: LIMITS.maxAudioSeconds,
      maxTtsChars: LIMITS.maxTtsChars,
      maxBookTtsChars: LIMITS.maxBookTtsChars,
      maxDocAiPages: LIMITS.maxDocAiPages,
    },
  });
});

app.get('/api/languages', (_req, res) => {
  res.json({
    indicCount: INDIC_LANGUAGE_COUNT,
    languages: SUPPORTED_LANGUAGES,
  });
});

function isAdminRequest(req) {
  const configured = process.env.ADMIN_TOKEN?.trim();
  if (configured) {
    const provided = req.get('x-admin-token') || req.query?.token || '';
    return provided === configured;
  }
  // If no ADMIN_TOKEN is configured, allow localhost only in non-production
  const host = String(req.hostname || '').toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  return process.env.NODE_ENV !== 'production' && isLocal;
}

// Admin-only credit telemetry: never exposed publicly on Railway
app.get('/api/credits', (req, res) => {
  if (!isAdminRequest(req)) {
    return res.status(403).json({ error: 'Private endpoint.' });
  }
  res.json({
    ...getCreditSummary(),
    todaySpentInr: getTodaySpentInr(),
    shield: getShieldStatus(),
  });
});

app.get('/api/stats', (_req, res) => {
  res.json(getMotionStats());
});

function sanitizeSessionForPublic(s) {
  if (!s) return s;
  const { estimatedCostInr: _c, ...rest } = s;
  const cleanTrace = Array.isArray(rest.pipelineTrace)
    ? rest.pipelineTrace.map(({ estimatedCostInr: _ec, ...t }) => t)
    : [];
  return { ...rest, pipelineTrace: cleanTrace };
}

function sanitizeTraceForPublic(trace) {
  if (!Array.isArray(trace)) return [];
  return trace.map(({ estimatedCostInr: _ec, ...t }) => t);
}

app.get('/api/sessions', (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  res.json({ sessions: listSessions(limit).map(sanitizeSessionForPublic) });
});

app.patch('/api/sessions/:id/complete', (req, res) => {
  const id = Number(req.params.id);
  const existing = getSessionById(id);
  if (!existing) return res.status(404).json({ error: 'Session not found.' });
  const updated = toggleSessionComplete(id, req.body?.completed !== false);
  res.json({ session: sanitizeSessionForPublic(updated), stats: getMotionStats() });
});

app.delete('/api/sessions', (_req, res) => {
  const backup = clearAllSessions();
  res.json({ cleared: backup.length, backup, stats: getMotionStats() });
});

app.post('/api/sessions/restore', (req, res) => {
  const restored = restoreSessions(req.body?.backup || []);
  res.json({ sessions: restored.map(sanitizeSessionForPublic), stats: getMotionStats() });
});

// Core NudgeZero Pipeline:
// Voice (Saaras v4) OR Text -> Language ID -> Prism Diagnosis -> Sarvam 105B
// -> Sarvam TTS -> SQLite persistence + per-step pipeline trace
app.post('/api/nudge', nudgeLimit, audioUpload.single('audio'), async (req, res) => {
  const pipelineTrace = [];
  try {
    const requestedLang = req.body?.languageCode || 'en-IN';
    const modeOverride = req.body?.modeOverride || 'auto';
    const generateAudio = req.body?.generateAudio !== 'false' && req.body?.generateAudio !== false;
    const durationSec = req.body?.durationSec ? Number(req.body.durationSec) : undefined;
    let contextAnswers = null;
    if (req.body?.contextAnswers) {
      try {
        contextAnswers =
          typeof req.body.contextAnswers === 'string'
            ? JSON.parse(req.body.contextAnswers)
            : req.body.contextAnswers;
      } catch {
        contextAnswers = null;
      }
    }
    const hasContext = contextAnswers && Object.keys(contextAnswers).length > 0;
    let transcript = String(req.body?.text || '').trim();
    const inputType = req.file ? 'voice' : 'text';
    let detectedLanguage = requestedLang;
    let totalCost = 0;

    // Serve exact repeated built-in sample-pill clicks from cache (Rs 0!)
    const demoKey = !req.file && generateAudio && !hasContext
      ? makeDemoCacheKey({ text: transcript, languageCode: requestedLang, modeOverride })
      : null;
    const cachedDemo = getCachedDemo(demoKey);
    if (cachedDemo) {
      return res.json({ ...cachedDemo, stats: getMotionStats(), cached: true });
    }

    // Check daily + hard spend caps only when we are actually going to call Sarvam
    let spendAllowed = false;
    spendGuard(req, res, () => { spendAllowed = true; });
    if (!spendAllowed) return;

    if (req.file) {
      const t0 = Date.now();
      const stt = await transcribeAudio({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'rant.webm',
        mimeType: req.file.mimetype || 'audio/webm',
        languageCode: requestedLang === 'auto' ? undefined : requestedLang,
        mode: 'codemix',
        durationSec,
      });
      transcript = stt.transcript;
      detectedLanguage = stt.languageCode;
      totalCost += stt.estimatedCostInr;
      pipelineTrace.push({
        service: 'Saaras v4',
        step: 'Speech-to-Text',
        latencyMs: Date.now() - t0,
        estimatedCostInr: stt.estimatedCostInr,
        detail: `${stt.languageCode} (${stt.mimeType})`,
      });
    }

    if (!transcript) {
      throw new GuardrailError('Please speak a short rant or enter what you are avoiding.', 400, 'EMPTY_INPUT');
    }

    if (requestedLang === 'auto' || !req.file) {
      const t0 = Date.now();
      try {
        const lid = await identifyLanguage(transcript);
        detectedLanguage = lid.languageCode;
        totalCost += lid.estimatedCostInr;
        pipelineTrace.push({
          service: 'Mayura / Translate LID',
          step: 'Language ID',
          latencyMs: Date.now() - t0,
          estimatedCostInr: lid.estimatedCostInr,
          detail: `Detected ${lid.languageCode}`,
        });
      } catch {
        detectedLanguage = requestedLang === 'auto' ? 'en-IN' : requestedLang;
      }
    }

    const targetLang = resolveLanguage(requestedLang === 'auto' ? detectedLanguage : requestedLang);

    // 1b. Normalize non-English text to English via Sarvam Translate before Prism
    // so Indic scripts (Kannada, Tamil, Hindi, etc.) classify accurately.
    let prismInput = transcript;
    if (targetLang.code !== 'en-IN' || (detectedLanguage && detectedLanguage !== 'en-IN')) {
      const tTrans = Date.now();
      try {
        const srcCode =
          detectedLanguage && detectedLanguage !== 'auto'
            ? detectedLanguage
            : targetLang.code;
        const normalized = await translateText({
          text: transcript,
          sourceLanguageCode: srcCode,
          targetLanguageCode: 'en-IN',
        });
        if (normalized.translatedText) {
          prismInput = normalized.translatedText;
        }
        totalCost += normalized.estimatedCostInr;
        pipelineTrace.push({
          service: 'Mayura / Sarvam Translate',
          step: 'Normalize for Prism',
          latencyMs: Date.now() - tTrans,
          estimatedCostInr: normalized.estimatedCostInr,
          detail: `${srcCode} -> en-IN`,
        });
      } catch {
        // Non-fatal fallback: classify original text
        prismInput = transcript;
      }
    }

    // 2. Prism probabilistic diagnosis (runs on English-normalized text when Indic)
    const tPrism = Date.now();
    const diagnosis = await diagnoseProcrastination(prismInput);
    totalCost += diagnosis.estimatedCostInr;
    pipelineTrace.push({
      service: 'Sarvam Prism',
      step: 'Blocker Diagnosis',
      latencyMs: Date.now() - tPrism,
      estimatedCostInr: diagnosis.estimatedCostInr,
      detail: `${diagnosis.blockerType} ${(diagnosis.blockerProbability * 100).toFixed(0)}%, ${diagnosis.mode} ${(diagnosis.modeProbability * 100).toFixed(0)}%, shrink ${(diagnosis.shrinkProbability * 100).toFixed(0)}%`,
    });

    // 2b. EmbeddingGemma 2 semantic memory lookup against past moves
    let queryVector = [];
    let memoryMatch = null;
    const tEmbed = Date.now();
    try {
      const emb = await embedText(prismInput || transcript, { kind: 'query' });
      queryVector = emb.vector || [];
      totalCost += emb.estimatedCostInr || 0;
      const past = listSessionsWithEmbeddings(50);
      memoryMatch = findBestMemoryMatch(queryVector, past);
      pipelineTrace.push({
        service: 'EmbeddingGemma 2',
        step: 'Memory Match',
        latencyMs: Date.now() - tEmbed,
        estimatedCostInr: emb.estimatedCostInr || 0,
        detail: memoryMatch
          ? `${memoryMatch.similarityPct}% match (${memoryMatch.completed ? 'completed' : 'past'})`
          : `Indexed (${queryVector.length}d)`,
      });
    } catch {
      // Non-fatal: continue without memory recall
    }

    // 3. Sarvam 105B executable artifact
    const llmInput =
      prismInput !== transcript
        ? `${transcript}\n(English meaning: ${prismInput})`
        : transcript;
    const tLlm = Date.now();
    const generated = await generateExecutionArtifact({
      transcript: llmInput,
      diagnosis,
      languageCode: targetLang.code,
      modeOverride,
      contextAnswers,
    });
    totalCost += generated.estimatedCostInr;
    pipelineTrace.push({
      service: 'Sarvam 105B',
      step: 'Action Artifact',
      latencyMs: Date.now() - tLlm,
      estimatedCostInr: generated.estimatedCostInr,
      detail: `${generated.mode} (${generated.inputTokens + generated.outputTokens} tokens)`,
    });

    // 4. Env-configured Sarvam TTS spoken nudge
    let tts = {
      audioBase64: null,
      mimeType: 'audio/wav',
      chars: 0,
      estimatedCostInr: 0,
      providerLabel: PUBLIC_TTS_LABEL,
    };

    if (generateAudio && generated.spokenScript) {
      const tTts = Date.now();
      tts = await synthesizeSpeech({
        text: generated.spokenScript,
        languageCode: targetLang.code,
        isBookRecap: generated.mode === 'books',
      });
      totalCost += tts.estimatedCostInr;
      pipelineTrace.push({
        service: PUBLIC_TTS_LABEL,
        step: 'Voice Nudge',
        latencyMs: Date.now() - tTts,
        estimatedCostInr: tts.estimatedCostInr,
        detail: `${tts.chars} chars (${targetLang.code})`,
      });
    }

    const saved = saveSession({
      inputType,
      languageCode: targetLang.code,
      detectedLanguage,
      transcript,
      mode: generated.mode,
      blockerType: diagnosis.blockerType,
      shouldShrink: diagnosis.shouldShrink,
      shrinkProbability: diagnosis.shrinkProbability,
      blockerProbability: diagnosis.blockerProbability,
      modeProbability: diagnosis.modeProbability,
      frictionScore: diagnosis.frictionScore,
      artifact: generated.artifact,
      spokenScript: generated.spokenScript,
      pipelineTrace,
      audioMime: tts.audioBase64 ? tts.mimeType : null,
      hasAudio: Boolean(tts.audioBase64),
      estimatedCostInr: Number(totalCost.toFixed(4)),
    });

    if (queryVector.length > 0 && saved?.id) {
      saveSessionEmbedding(saved.id, queryVector);
    }

    const responsePayload = {
      session: sanitizeSessionForPublic(saved),
      diagnosis,
      artifact: generated.artifact,
      spokenScript: generated.spokenScript,
      memoryMatch,
      pipelineTrace: sanitizeTraceForPublic(pipelineTrace),
      audio: tts.audioBase64
        ? {
            base64: tts.audioBase64,
            mimeType: tts.mimeType,
            providerLabel: tts.providerLabel,
          }
        : null,
      stats: getMotionStats(),
    };
    if (demoKey) setCachedDemo(demoKey, responsePayload);
    res.json(responsePayload);
  } catch (err) {
    handleError(res, err);
  }
});

// Fast smart clarifying tap-chips before generating a tailored plan
app.post('/api/nudge/clarify', utilityLimit, spendGuard, async (req, res) => {
  try {
    const { text = '', modeOverride = 'auto', languageCode = 'en-IN' } = req.body || {};
    const clean = String(text || '').trim();
    if (!clean) throw new GuardrailError('Missing rant text.', 400, 'EMPTY_INPUT');
    const lang = resolveLanguage(languageCode === 'auto' ? 'en-IN' : languageCode);
    const result = await generateClarifyQuestions({
      transcript: clean,
      mode: modeOverride === 'auto' ? 'general' : modeOverride,
      languageCode: lang.code,
    });
    res.json({ questions: result.questions });
  } catch (err) {
    handleError(res, err);
  }
});

// "Talk back / adjust": refine an active Move plan with a follow-up text or voice note
app.post('/api/nudge/refine', utilityLimit, spendGuard, audioUpload.single('audio'), async (req, res) => {
  try {
    const sessionId = req.body?.sessionId ? Number(req.body.sessionId) : null;
    const existing = sessionId ? getSessionById(sessionId) : null;
    const languageCode = req.body?.languageCode || existing?.languageCode || 'en-IN';
    let instruction = String(req.body?.instruction || '').trim();
    const extraTrace = [];
    let extraCost = 0;

    if (req.file) {
      const tDict = Date.now();
      const dict = await dictateClip({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'adjust.webm',
        mimeType: req.file.mimetype || 'audio/webm',
        languageCode: languageCode === 'auto' ? 'auto' : languageCode,
        mode: 'codemix',
        stylePreset: 'clean',
        durationSec: req.body?.durationSec ? Number(req.body.durationSec) : undefined,
      });
      instruction = dict.text;
      extraCost += dict.estimatedCostInr;
      extraTrace.push({
        service: 'Sarvam Dictate',
        step: 'Clean Voice Adjust',
        latencyMs: Date.now() - tDict,
        estimatedCostInr: dict.estimatedCostInr,
        detail: dict.degraded ? `fallback (${dict.degraded})` : dict.languageCode,
      });
    }

    if (!instruction) throw new GuardrailError('Tell me how to adjust the plan.', 400, 'EMPTY_INSTRUCTION');

    let parsedArtifact = req.body?.artifact || existing?.artifact || {};
    if (typeof parsedArtifact === 'string') {
      try { parsedArtifact = JSON.parse(parsedArtifact); } catch { parsedArtifact = {}; }
    }

    const tLlm = Date.now();
    const refined = await refineArtifact({
      transcript: req.body?.transcript || existing?.transcript || '',
      artifact: parsedArtifact,
      instruction,
      languageCode,
    });
    extraCost += refined.estimatedCostInr;
    extraTrace.push({
      service: 'Sarvam 105B',
      step: 'Adjust Plan',
      latencyMs: Date.now() - tLlm,
      estimatedCostInr: refined.estimatedCostInr,
      detail: `${refined.inputTokens + refined.outputTokens} tokens`,
    });

    let tts = { audioBase64: null, mimeType: 'audio/wav', providerLabel: PUBLIC_TTS_LABEL, estimatedCostInr: 0, chars: 0 };
    if (refined.spokenScript) {
      const tTts = Date.now();
      tts = await synthesizeSpeech({ text: refined.spokenScript, languageCode, isBookRecap: refined.artifact?.mode === 'books' });
      extraCost += tts.estimatedCostInr;
      extraTrace.push({
        service: PUBLIC_TTS_LABEL,
        step: 'Updated Voice Nudge',
        latencyMs: Date.now() - tTts,
        estimatedCostInr: tts.estimatedCostInr,
        detail: `${tts.chars} chars`,
      });
    }

    const updatedSession = sessionId
      ? updateSessionArtifact(sessionId, {
          artifact: refined.artifact,
          spokenScript: refined.spokenScript,
          extraCostInr: extraCost,
          extraTrace,
        })
      : null;

    res.json({
      session: sanitizeSessionForPublic(updatedSession),
      artifact: refined.artifact,
      spokenScript: refined.spokenScript,
      instruction,
      audio: tts.audioBase64
        ? { base64: tts.audioBase64, mimeType: tts.mimeType, providerLabel: tts.providerLabel }
        : null,
      pipelineTrace: sanitizeTraceForPublic(updatedSession?.pipelineTrace || extraTrace),
      stats: getMotionStats(),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// "Too Heavy? Shrink Again" endpoint -> cuts task down to a 2-minute ultra-minimal starter
app.post('/api/nudge/shrink', utilityLimit, spendGuard, async (req, res) => {
  try {
    const { sessionId, languageCode = 'en-IN', transcript = '', artifact = null, generateAudio = true } = req.body || {};
    const t0 = Date.now();
    const shrunk = await shrinkArtifactFurther({ transcript, artifact, languageCode });
    const trace = [
      {
        service: 'Sarvam 105B',
        step: 'Shrink to 2 Min',
        latencyMs: Date.now() - t0,
        estimatedCostInr: shrunk.estimatedCostInr,
        detail: `${shrunk.inputTokens + shrunk.outputTokens} tokens`,
      },
    ];
    let totalCost = shrunk.estimatedCostInr;

    let tts = { audioBase64: null, mimeType: 'audio/wav', chars: 0, estimatedCostInr: 0, providerLabel: PUBLIC_TTS_LABEL };
    if (generateAudio && shrunk.spokenScript) {
      const tTts = Date.now();
      tts = await synthesizeSpeech({ text: shrunk.spokenScript, languageCode });
      totalCost += tts.estimatedCostInr;
      trace.push({
        service: PUBLIC_TTS_LABEL,
        step: '2-Min Voice Nudge',
        latencyMs: Date.now() - tTts,
        estimatedCostInr: tts.estimatedCostInr,
        detail: `${tts.chars} chars (${languageCode})`,
      });
    }

    let updatedSession = null;
    if (sessionId) {
      updatedSession = updateSessionArtifact(Number(sessionId), {
        artifact: shrunk.artifact,
        spokenScript: shrunk.spokenScript,
        extraCostInr: totalCost,
        extraTrace: trace,
      });
    }

    res.json({
      session: sanitizeSessionForPublic(updatedSession),
      artifact: shrunk.artifact,
      spokenScript: shrunk.spokenScript,
      pipelineTrace: sanitizeTraceForPublic(updatedSession?.pipelineTrace || trace),
      audio: tts.audioBase64
        ? { base64: tts.audioBase64, mimeType: tts.mimeType, providerLabel: tts.providerLabel }
        : null,
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Shared Books Mode pipeline runner (used by both JSON and SSE stream routes)
async function runBookPipeline({ file, languageCode, note, generateAudio, onProgress }) {
  const targetLang = resolveLanguage(languageCode || 'en-IN');
  const pipelineTrace = [];
  let totalCost = 0;

  const tDoc = Date.now();
  const docResult = await extractBookExcerpt({
    buffer: file.buffer,
    filename: file.originalname || 'chapter.pdf',
    mimeType: file.mimetype || 'application/pdf',
    languageCode: targetLang.code,
    onProgress,
  });
  totalCost += docResult.estimatedCostInr;
  pipelineTrace.push({
    service: 'Sarvam Document AI',
    step: 'Extract Pages',
    latencyMs: Date.now() - tDoc,
    estimatedCostInr: docResult.estimatedCostInr,
    detail: `${docResult.pagesProcessed} page(s), ${targetLang.code}`,
  });

  onProgress?.({ stage: 'recapping', label: 'Generating 60s audio recap' });

  const summaryInput = note
    ? `I want to resume reading this book. Note: ${note}. Chapter: ${docResult.extracted?.chapter_title || 'Uploaded excerpt'}`
    : `Give me a quick recap of this uploaded book excerpt so I stop stalling and resume reading: ${docResult.extracted?.chapter_title || 'Uploaded excerpt'}`;

  const tPrism = Date.now();
  const diagnosis = await diagnoseProcrastination(summaryInput);
  totalCost += diagnosis.estimatedCostInr;
  pipelineTrace.push({
    service: 'Sarvam Prism',
    step: 'Blocker Diagnosis',
    latencyMs: Date.now() - tPrism,
    estimatedCostInr: diagnosis.estimatedCostInr,
    detail: `${diagnosis.blockerType} ${(diagnosis.blockerProbability * 100).toFixed(0)}%`,
  });

  const tLlm = Date.now();
  const generated = await generateExecutionArtifact({
    transcript: summaryInput,
    diagnosis: { ...diagnosis, mode: 'books' },
    languageCode: targetLang.code,
    modeOverride: 'books',
    bookContext: docResult.extracted,
  });
  totalCost += generated.estimatedCostInr;
  pipelineTrace.push({
    service: 'Sarvam 105B',
    step: '60s Recap & Question',
    latencyMs: Date.now() - tLlm,
    estimatedCostInr: generated.estimatedCostInr,
    detail: `${generated.inputTokens + generated.outputTokens} tokens`,
  });

  let tts = { audioBase64: null, mimeType: 'audio/wav', chars: 0, estimatedCostInr: 0, providerLabel: PUBLIC_TTS_LABEL };
  if (generateAudio && generated.spokenScript) {
    onProgress?.({ stage: 'synthesizing', label: 'Synthesizing voice' });
    const tTts = Date.now();
    tts = await synthesizeSpeech({
      text: generated.spokenScript,
      languageCode: targetLang.code,
      isBookRecap: true,
    });
    totalCost += tts.estimatedCostInr;
    pipelineTrace.push({
      service: PUBLIC_TTS_LABEL,
      step: 'Recap Audio',
      latencyMs: Date.now() - tTts,
      estimatedCostInr: tts.estimatedCostInr,
      detail: `${tts.chars} chars (${targetLang.code})`,
    });
  }

  const saved = saveSession({
    inputType: 'book',
    languageCode: targetLang.code,
    detectedLanguage: docResult.languageCode,
    transcript: docResult.extracted?.chapter_title || file.originalname || 'Book excerpt',
    mode: 'books',
    blockerType: diagnosis.blockerType,
    shouldShrink: diagnosis.shouldShrink,
    shrinkProbability: diagnosis.shrinkProbability,
    blockerProbability: diagnosis.blockerProbability,
    modeProbability: diagnosis.modeProbability,
    frictionScore: diagnosis.frictionScore,
    artifact: {
      ...generated.artifact,
      extracted: docResult.extracted,
      pagesProcessed: docResult.pagesProcessed,
    },
    spokenScript: generated.spokenScript,
    pipelineTrace,
    audioMime: tts.audioBase64 ? tts.mimeType : null,
    hasAudio: Boolean(tts.audioBase64),
    estimatedCostInr: Number(totalCost.toFixed(4)),
  });

  return {
    session: sanitizeSessionForPublic(saved),
    extracted: docResult.extracted,
    pagesProcessed: docResult.pagesProcessed,
    diagnosis,
    artifact: saved.artifact,
    spokenScript: generated.spokenScript,
    pipelineTrace: sanitizeTraceForPublic(pipelineTrace),
    audio: tts.audioBase64
      ? { base64: tts.audioBase64, mimeType: tts.mimeType, providerLabel: tts.providerLabel }
      : null,
    stats: getMotionStats(),
  };
}

app.post('/api/books/analyze', bookLimit, spendGuard, docUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      throw new GuardrailError('Upload a book page photo (PNG/JPEG) or a PDF (max 3 pages).', 400, 'MISSING_FILE');
    }
    const payload = await runBookPipeline({
      file: req.file,
      languageCode: req.body?.languageCode || 'en-IN',
      note: String(req.body?.note || '').trim(),
      generateAudio: req.body?.generateAudio !== 'false' && req.body?.generateAudio !== false,
    });
    res.json(payload);
  } catch (err) {
    handleError(res, err);
  }
});

// SSE version of Books Mode for live step progress in the UI
app.post('/api/books/analyze-stream', bookLimit, spendGuard, docUpload.single('file'), async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    if (!req.file) {
      sendEvent('error', { error: 'Upload a book page photo (PNG/JPEG/WebP) or a PDF (max 3 pages).' });
      return res.end();
    }
    const payload = await runBookPipeline({
      file: req.file,
      languageCode: req.body?.languageCode || 'en-IN',
      note: String(req.body?.note || '').trim(),
      generateAudio: req.body?.generateAudio !== 'false' && req.body?.generateAudio !== false,
      onProgress: (info) => sendEvent('progress', info),
    });
    sendEvent('done', payload);
    res.end();
  } catch (err) {
    sendEvent('error', { error: err?.message || 'Document AI analysis failed.' });
    res.end();
  }
});

// Books Mode active-recall check (text OR 15s spoken recall answer via Saaras v4)
app.post('/api/books/recall', nudgeLimit, spendGuard, audioUpload.single('audio'), async (req, res) => {
  try {
    const languageCode = req.body?.languageCode || 'en-IN';
    const bookTitle = String(req.body?.bookTitle || '');
    const recallQuestion = String(req.body?.recallQuestion || '');
    let recapPoints = [];
    try {
      recapPoints = JSON.parse(req.body?.recapPoints || '[]');
    } catch {
      recapPoints = [];
    }
    let userAnswer = String(req.body?.answer || '').trim();
    const trace = [];
    let totalCost = 0;

    if (req.file) {
      const tStt = Date.now();
      const stt = await transcribeAudio({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'recall.webm',
        mimeType: req.file.mimetype || 'audio/webm',
        languageCode: languageCode === 'auto' ? undefined : languageCode,
        mode: 'codemix',
        durationSec: Math.min(15, Number(req.body?.durationSec || 15)),
      });
      userAnswer = stt.transcript;
      totalCost += stt.estimatedCostInr;
      trace.push({
        service: 'Saaras v4',
        step: 'Recall Audio STT',
        latencyMs: Date.now() - tStt,
        estimatedCostInr: stt.estimatedCostInr,
        detail: `${stt.languageCode}`,
      });
    }

    if (!userAnswer) {
      throw new GuardrailError('Speak or type your recall answer first.', 400, 'EMPTY_RECALL');
    }

    const tLlm = Date.now();
    const feedback = await checkBookRecall({
      bookTitle,
      recapPoints,
      recallQuestion,
      userAnswer,
      languageCode,
    });
    totalCost += feedback.estimatedCostInr;
    trace.push({
      service: 'Sarvam 105B',
      step: 'Recall Check',
      latencyMs: Date.now() - tLlm,
      estimatedCostInr: feedback.estimatedCostInr,
      detail: `Score ${feedback.score}/100`,
    });

    res.json({
      transcript: userAnswer,
      feedback,
      trace: sanitizeTraceForPublic(trace),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Clean voice-to-text dictation (filler removal + punctuation) via Sarvam Dictate
app.post('/api/dictate', utilityLimit, spendGuard, audioUpload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      throw new GuardrailError('Please attach an audio recording to dictate.', 400, 'EMPTY_AUDIO');
    }
    const languageCode = req.body?.languageCode || 'auto';
    const stylePreset = req.body?.stylePreset || 'clean';
    const result = await dictateClip({
      buffer: req.file.buffer,
      filename: req.file.originalname || 'dictate.webm',
      mimeType: req.file.mimetype || 'audio/webm',
      languageCode,
      mode: 'codemix',
      stylePreset,
      styleRules: req.body?.styleRules || '',
      durationSec: req.body?.durationSec ? Number(req.body.durationSec) : undefined,
    });
    const { estimatedCostInr: _c, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    handleError(res, err);
  }
});

// Translate any artifact text across the 10 Indian languages
app.post('/api/translate', utilityLimit, spendGuard, async (req, res) => {
  try {
    const { text, sourceLanguageCode = 'auto', targetLanguageCode = 'hi-IN' } = req.body || {};
    if (!text) throw new GuardrailError('Missing text to translate.', 400, 'EMPTY_TEXT');
    const result = await translateText({ text, sourceLanguageCode, targetLanguageCode });
    const { estimatedCostInr: _c, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    handleError(res, err);
  }
});

// On-demand TTS playback
app.post('/api/tts', utilityLimit, spendGuard, async (req, res) => {
  try {
    const { text, languageCode = 'en-IN', isBookRecap = false } = req.body || {};
    if (!text) throw new GuardrailError('Missing text for TTS.', 400, 'EMPTY_TEXT');
    const result = await synthesizeSpeech({ text, languageCode, isBookRecap });
    const { estimatedCostInr: _c, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    handleError(res, err);
  }
});

// Serve built PWA in production (SPA fallback for non-/api routes)
const clientDist = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found.' });
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`NudgeZero server listening on http://0.0.0.0:${PORT}`);
});
