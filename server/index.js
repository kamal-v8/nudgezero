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
  getCreditSummary,
  getSessionById,
  listSessions,
  saveSession,
  toggleSessionComplete,
} from './db.js';
import {
  GuardrailError,
  LIMITS,
  extractHttpStatus,
} from './middleware/guardrails.js';
import { extractBookExcerpt } from './services/sarvam/documentAi.js';
import { generateExecutionArtifact } from './services/sarvam/llm105b.js';
import { diagnoseProcrastination } from './services/sarvam/prism.js';
import { transcribeAudio } from './services/sarvam/saaras.js';
import { identifyLanguage, translateText } from './services/sarvam/translate.js';
import { synthesizeSpeech } from './services/sarvam/tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Ensure .env is loaded even when started from server/
if (!process.env.SARVAM_API_KEY) {
  const dotenv = await import('dotenv');
  dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
}

const app = express();
const PORT = Number(process.env.PORT || 3001);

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

// Health check — never exposes API key, unreleased TTS model ID, or preview URL.
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'nudgezero-server',
    hasApiKey: Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY !== 'your_sarvam_api_key_here'),
    indicLanguages: INDIC_LANGUAGE_COUNT,
    ttsLabel: "Sarvam's latest TTS model",
    products: [
      'saaras-v4',
      'sarvam-prism',
      'sarvam-105b',
      'tts',
      'translate',
      'document-ai',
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

app.get('/api/credits', (_req, res) => {
  res.json(getCreditSummary());
});

app.get('/api/sessions', (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  res.json({ sessions: listSessions(limit) });
});

app.patch('/api/sessions/:id/complete', (req, res) => {
  const id = Number(req.params.id);
  const existing = getSessionById(id);
  if (!existing) return res.status(404).json({ error: 'Session not found.' });
  const updated = toggleSessionComplete(id, req.body?.completed !== false);
  res.json({ session: updated });
});

// Core NudgeZero Pipeline:
// Voice (Saaras v4) OR Text -> Language ID (optional) -> Prism Diagnosis
// -> Sarvam 105B Artifact -> Env-Configured TTS -> SQLite persistence
app.post('/api/nudge', audioUpload.single('audio'), async (req, res) => {
  try {
    const requestedLang = req.body?.languageCode || 'en-IN';
    const modeOverride = req.body?.modeOverride || 'auto';
    const generateAudio = req.body?.generateAudio !== 'false' && req.body?.generateAudio !== false;
    const durationSec = req.body?.durationSec ? Number(req.body.durationSec) : undefined;
    let transcript = String(req.body?.text || '').trim();
    let inputType = req.file ? 'voice' : 'text';
    let detectedLanguage = requestedLang;
    let totalCost = 0;

    if (req.file) {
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
    }

    if (!transcript) {
      throw new GuardrailError('Please speak a short rant or enter what you are avoiding.', 400, 'EMPTY_INPUT');
    }

    // Run Language ID when user picks auto or types text
    if (requestedLang === 'auto' || !req.file) {
      try {
        const lid = await identifyLanguage(transcript);
        detectedLanguage = lid.languageCode;
        totalCost += lid.estimatedCostInr;
      } catch {
        // Non-fatal fallback
        detectedLanguage = requestedLang === 'auto' ? 'en-IN' : requestedLang;
      }
    }

    const targetLang = resolveLanguage(requestedLang === 'auto' ? detectedLanguage : requestedLang);

    // 2. Prism probabilistic diagnosis
    const diagnosis = await diagnoseProcrastination(transcript);
    totalCost += diagnosis.estimatedCostInr;

    // 3. Sarvam 105B executable artifact
    const generated = await generateExecutionArtifact({
      transcript,
      diagnosis,
      languageCode: targetLang.code,
      modeOverride,
    });
    totalCost += generated.estimatedCostInr;

    // 4. Env-configured TTS spoken nudge
    let tts = {
      audioBase64: null,
      mimeType: 'audio/wav',
      chars: 0,
      estimatedCostInr: 0,
      providerLabel: "Sarvam's latest TTS model",
    };

    if (generateAudio && generated.spokenScript) {
      tts = await synthesizeSpeech({
        text: generated.spokenScript,
        languageCode: targetLang.code,
        isBookRecap: generated.mode === 'books',
      });
      totalCost += tts.estimatedCostInr;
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
      audioMime: tts.audioBase64 ? tts.mimeType : null,
      hasAudio: Boolean(tts.audioBase64),
      estimatedCostInr: Number(totalCost.toFixed(4)),
    });

    res.json({
      session: saved,
      diagnosis,
      artifact: generated.artifact,
      spokenScript: generated.spokenScript,
      audio: tts.audioBase64
        ? {
            base64: tts.audioBase64,
            mimeType: tts.mimeType,
            providerLabel: tts.providerLabel,
          }
        : null,
      estimatedCostInr: Number(totalCost.toFixed(4)),
      credits: getCreditSummary(),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Books Mode: Upload up to 3-page PDF/image -> Document AI extract -> 60s spoken recap + recall question
app.post('/api/books/analyze', docUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      throw new GuardrailError('Upload a book page photo (PNG/JPEG) or a PDF (max 3 pages).', 400, 'MISSING_FILE');
    }
    const targetLang = resolveLanguage(req.body?.languageCode || 'en-IN');
    const note = String(req.body?.note || '').trim();
    const generateAudio = req.body?.generateAudio !== 'false' && req.body?.generateAudio !== false;

    const docResult = await extractBookExcerpt({
      buffer: req.file.buffer,
      filename: req.file.originalname || 'chapter.pdf',
      mimeType: req.file.mimetype || 'application/pdf',
      languageCode: targetLang.code,
    });

    let totalCost = docResult.estimatedCostInr;
    const summaryInput = note
      ? `I want to resume reading this book. Note: ${note}. Chapter: ${docResult.extracted?.chapter_title || 'Uploaded excerpt'}`
      : `Give me a quick recap of this uploaded book excerpt so I stop stalling and resume reading: ${docResult.extracted?.chapter_title || 'Uploaded excerpt'}`;

    const diagnosis = await diagnoseProcrastination(summaryInput);
    totalCost += diagnosis.estimatedCostInr;

    const generated = await generateExecutionArtifact({
      transcript: summaryInput,
      diagnosis: { ...diagnosis, mode: 'books' },
      languageCode: targetLang.code,
      modeOverride: 'books',
      bookContext: docResult.extracted,
    });
    totalCost += generated.estimatedCostInr;

    let tts = {
      audioBase64: null,
      mimeType: 'audio/wav',
      estimatedCostInr: 0,
      providerLabel: "Sarvam's latest TTS model",
    };

    if (generateAudio && generated.spokenScript) {
      tts = await synthesizeSpeech({
        text: generated.spokenScript,
        languageCode: targetLang.code,
        isBookRecap: true,
      });
      totalCost += tts.estimatedCostInr;
    }

    const saved = saveSession({
      inputType: 'book',
      languageCode: targetLang.code,
      detectedLanguage: docResult.languageCode,
      transcript: docResult.extracted?.chapter_title || req.file.originalname || 'Book excerpt',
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
      audioMime: tts.audioBase64 ? tts.mimeType : null,
      hasAudio: Boolean(tts.audioBase64),
      estimatedCostInr: Number(totalCost.toFixed(4)),
    });

    res.json({
      session: saved,
      extracted: docResult.extracted,
      pagesProcessed: docResult.pagesProcessed,
      diagnosis,
      artifact: saved.artifact,
      spokenScript: generated.spokenScript,
      audio: tts.audioBase64
        ? {
            base64: tts.audioBase64,
            mimeType: tts.mimeType,
            providerLabel: tts.providerLabel,
          }
        : null,
      estimatedCostInr: Number(totalCost.toFixed(4)),
      credits: getCreditSummary(),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Translate any artifact text across the 10 Indian languages
app.post('/api/translate', async (req, res) => {
  try {
    const { text, sourceLanguageCode = 'auto', targetLanguageCode = 'hi-IN' } = req.body || {};
    if (!text) throw new GuardrailError('Missing text to translate.', 400, 'EMPTY_TEXT');
    const result = await translateText({ text, sourceLanguageCode, targetLanguageCode });
    res.json({ ...result, credits: getCreditSummary() });
  } catch (err) {
    handleError(res, err);
  }
});

// On-demand TTS playback
app.post('/api/tts', async (req, res) => {
  try {
    const { text, languageCode = 'en-IN', isBookRecap = false } = req.body || {};
    if (!text) throw new GuardrailError('Missing text for TTS.', 400, 'EMPTY_TEXT');
    const result = await synthesizeSpeech({ text, languageCode, isBookRecap });
    res.json({ ...result, credits: getCreditSummary() });
  } catch (err) {
    handleError(res, err);
  }
});

// Serve built PWA in production
const clientDist = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`NudgeZero server listening on http://localhost:${PORT}`);
});
