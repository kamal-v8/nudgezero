// Credit Shield: protects your 1,000 Sarvam credits from spam/bots without
// locking out real users or Sarvam judges (no login wall required!).
//
// Layers:
// 1. Trust proxy + per-IP sliding-window rate limits + 3s cooldown.
// 2. Automatic date-aware daily cap: tighter pre-judging (Dec 25-29),
//    relaxed automatically for Sarvam judges starting Dec 30, 2026 00:00 IST.
// 3. Hard lifetime spend ceiling (default Rs 250) so reserve credits stay safe.
// 4. Built-in demo-pill cache: exact repeated sample-pill clicks cost Rs 0.
// 5. Same-origin check in production on POST endpoints.

import { getCreditSummary } from '../db.js';

// Dec 30, 2026 00:00:00 IST == Dec 29, 2026 18:30:00 UTC
const JUDGING_START_MS = Date.parse('2026-12-29T18:30:00Z');

const CONFIG = {
  preJudgeDailyCapInr: Number(process.env.DAILY_CREDIT_CAP_INR || 30),
  judgingDailyCapInr: Number(process.env.JUDGING_DAILY_CAP_INR || 150),
  hardLifetimeCapInr: Number(process.env.HARD_SPEND_CAP_INR || 250),
  cooldownMs: 3000,
  windowMs: 60 * 60 * 1000, // 1 hour
  demoCacheTtlMs: 12 * 60 * 60 * 1000, // 12 hours
};

// Exact texts of the 4 built-in 1-tap sample pills (safe to cache).
const CACHEABLE_DEMO_TEXTS = new Set([
  'Gym ge hogakke aagthilla, full tired aagide, phone scroll maadthidini',
  'Sarvam hackathon ka Day 2 update post karna hai par blank page dekh ke dar lag raha hai',
  'Stopped reading chapter 4 last week, forgot everything so I do not feel like opening the book again',
  'I want to study CUDA kernels and inference optimization today but the docs feel way too big to start',
]);

const ipBuckets = new Map(); // key -> number[] timestamps
const ipLastHit = new Map(); // ip -> timestamp ms
const demoCache = new Map(); // cacheKey -> { expiresAt, payload }

export function isJudgingWindow(nowMs = Date.now()) {
  return nowMs >= JUDGING_START_MS;
}

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function pruneTimestamps(arr, cutoff) {
  return arr.filter((ts) => ts > cutoff);
}

export function getShieldStatus() {
  const judging = isJudgingWindow();
  const summary = getCreditSummary();
  const todayIso = new Date().toISOString().slice(0, 10);
  const dailyCap = judging ? CONFIG.judgingDailyCapInr : CONFIG.preJudgeDailyCapInr;

  // Estimate today's spend from recent events (plus full DB fallback in getTodaySpentInr)
  return {
    judgingWindowActive: judging,
    activeDailyCapInr: dailyCap,
    hardLifetimeCapInr: CONFIG.hardLifetimeCapInr,
    totalSpentInr: summary.totalSpentInr,
    cachedDemoEntries: demoCache.size,
    todayIso,
  };
}

export function isAllowedOrigin(req) {
  if (process.env.NODE_ENV !== 'production') return true;
  const origin = req.get('origin');
  if (!origin) return true; // Allows direct curl / server checks (rate-limited separately)
  const host = req.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host === host) return true;
    const extras = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return extras.includes(origin) || extras.includes(parsedOrigin.host);
  } catch {
    return false;
  }
}

export function checkRateLimit(bucketName, { preLimit, judgeLimit, enforceCooldown = false }) {
  return (req, res, next) => {
    if (!isAllowedOrigin(req)) {
      return res.status(403).json({
        error: 'Cross-origin request blocked.',
        code: 'ORIGIN_BLOCKED',
      });
    }

    const now = Date.now();
    const ip = getClientIp(req);

    // Optional judge passkey bypass (if Kamal configures JUDGE_PASSKEY privately)
    const judgeKey = process.env.JUDGE_PASSKEY?.trim();
    const suppliedKey = req.get('x-judge-key') || req.query?.judgeKey || '';
    if (judgeKey && suppliedKey === judgeKey) {
      return next();
    }

    if (enforceCooldown) {
      const last = ipLastHit.get(ip) || 0;
      if (now - last < CONFIG.cooldownMs) {
        return res.status(429).json({
          error: 'Give it a couple seconds before starting the next move.',
          code: 'COOLDOWN',
        });
      }
      ipLastHit.set(ip, now);
    }

    const maxRequests = isJudgingWindow(now) ? judgeLimit : preLimit;
    const key = `${bucketName}:${ip}`;
    const cutoff = now - CONFIG.windowMs;
    const hits = pruneTimestamps(ipBuckets.get(key) || [], cutoff);

    if (hits.length >= maxRequests) {
      return res.status(429).json({
        error: 'Demo limit reached for this hour. Try again in a bit.',
        code: 'RATE_LIMITED',
      });
    }

    hits.push(now);
    ipBuckets.set(key, hits);
    next();
  };
}

export function enforceSpendCaps(getTodaySpentFn) {
  return (req, res, next) => {
    const judgeKey = process.env.JUDGE_PASSKEY?.trim();
    const suppliedKey = req.get('x-judge-key') || req.query?.judgeKey || '';
    if (judgeKey && suppliedKey === judgeKey) {
      return next();
    }

    const summary = getCreditSummary();
    if (summary.totalSpentInr >= CONFIG.hardLifetimeCapInr) {
      return res.status(503).json({
        error: 'Live demo budget paused to preserve hackathon judging capacity.',
        code: 'HARD_CAP_REACHED',
      });
    }

    const dailyCap = isJudgingWindow()
      ? CONFIG.judgingDailyCapInr
      : CONFIG.preJudgeDailyCapInr;
    const todaySpent = typeof getTodaySpentFn === 'function' ? getTodaySpentFn() : summary.totalSpentInr;

    if (todaySpent >= dailyCap) {
      return res.status(429).json({
        error: 'Today’s live demo quota is full. Come back after midnight IST or try a built-in sample.',
        code: 'DAILY_CAP_REACHED',
      });
    }

    next();
  };
}

export function makeDemoCacheKey({ text, languageCode, modeOverride }) {
  const clean = String(text || '').trim();
  if (!CACHEABLE_DEMO_TEXTS.has(clean)) return null;
  return `${languageCode || 'auto'}::${modeOverride || 'auto'}::${clean}`;
}

export function getCachedDemo(key) {
  if (!key) return null;
  const hit = demoCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    demoCache.delete(key);
    return null;
  }
  return hit.payload;
}

export function setCachedDemo(key, payload) {
  if (!key || !payload) return;
  demoCache.set(key, {
    expiresAt: Date.now() + CONFIG.demoCacheTtlMs,
    payload,
  });
}
