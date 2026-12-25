import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, 'data', 'nudgezero.db');
const dbPath = process.env.SQLITE_PATH
  ? path.resolve(__dirname, '..', process.env.SQLITE_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    input_type TEXT NOT NULL DEFAULT 'voice',
    language_code TEXT NOT NULL DEFAULT 'en-IN',
    detected_language TEXT,
    transcript TEXT NOT NULL,
    mode TEXT NOT NULL,
    blocker_type TEXT NOT NULL,
    should_shrink INTEGER NOT NULL DEFAULT 1,
    shrink_probability REAL NOT NULL DEFAULT 0.5,
    blocker_probability REAL NOT NULL DEFAULT 0.5,
    mode_probability REAL NOT NULL DEFAULT 0.5,
    friction_score REAL NOT NULL DEFAULT 2.0,
    artifact_json TEXT NOT NULL,
    spoken_script TEXT NOT NULL,
    audio_mime TEXT,
    has_audio INTEGER NOT NULL DEFAULT 0,
    estimated_cost_inr REAL NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS credit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    service TEXT NOT NULL,
    units REAL NOT NULL DEFAULT 0,
    unit_type TEXT NOT NULL DEFAULT 'call',
    estimated_cost_inr REAL NOT NULL DEFAULT 0,
    note TEXT
  );
`);

export function recordCreditEvent({ service, units = 1, unitType = 'call', estimatedCostInr = 0, note = '' }) {
  const stmt = db.prepare(`
    INSERT INTO credit_events (service, units, unit_type, estimated_cost_inr, note)
    VALUES (?, ?, ?, ?, ?)
  `);
  stmt.run(service, Number(units), unitType, Number(estimatedCostInr), String(note).slice(0, 160));
}

export function getCreditSummary(budget = Number(process.env.ESTIMATED_CREDIT_BUDGET || 1000)) {
  const totals = db.prepare(`
    SELECT
      COALESCE(SUM(estimated_cost_inr), 0) AS total_spent,
      COUNT(*) AS total_calls
    FROM credit_events
  `).get();

  const byService = db.prepare(`
    SELECT
      service,
      COUNT(*) AS calls,
      COALESCE(SUM(units), 0) AS total_units,
      MAX(unit_type) AS unit_type,
      COALESCE(SUM(estimated_cost_inr), 0) AS spent_inr
    FROM credit_events
    GROUP BY service
    ORDER BY spent_inr DESC
  `).all();

  const recent = db.prepare(`
    SELECT id, created_at, service, units, unit_type, estimated_cost_inr, note
    FROM credit_events
    ORDER BY id DESC
    LIMIT 12
  `).all();

  const totalSpent = Number((totals?.total_spent || 0).toFixed(4));
  return {
    budget,
    totalSpentInr: totalSpent,
    remainingEst: Number(Math.max(0, budget - totalSpent).toFixed(4)),
    totalCalls: totals?.total_calls || 0,
    byService: byService.map((row) => ({
      ...row,
      spent_inr: Number(Number(row.spent_inr).toFixed(4)),
    })),
    recent,
  };
}

export function saveSession(entry) {
  const stmt = db.prepare(`
    INSERT INTO sessions (
      input_type, language_code, detected_language, transcript,
      mode, blocker_type, should_shrink, shrink_probability,
      blocker_probability, mode_probability, friction_score,
      artifact_json, spoken_script, audio_mime, has_audio, estimated_cost_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    entry.inputType || 'voice',
    entry.languageCode || 'en-IN',
    entry.detectedLanguage || null,
    entry.transcript,
    entry.mode,
    entry.blockerType,
    entry.shouldShrink ? 1 : 0,
    Number(entry.shrinkProbability || 0),
    Number(entry.blockerProbability || 0),
    Number(entry.modeProbability || 0),
    Number(entry.frictionScore || 0),
    JSON.stringify(entry.artifact),
    entry.spokenScript || '',
    entry.audioMime || null,
    entry.hasAudio ? 1 : 0,
    Number(entry.estimatedCostInr || 0)
  );

  return getSessionById(Number(result.lastInsertRowid));
}

export function getSessionById(id) {
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!row) return null;
  return formatSessionRow(row);
}

export function listSessions(limit = 20) {
  const rows = db.prepare('SELECT * FROM sessions ORDER BY id DESC LIMIT ?').all(limit);
  return rows.map(formatSessionRow);
}

export function toggleSessionComplete(id, completed = true) {
  const stmt = db.prepare(`
    UPDATE sessions
    SET completed = ?, completed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
    WHERE id = ?
  `);
  const flag = completed ? 1 : 0;
  stmt.run(flag, flag, id);
  return getSessionById(id);
}

function formatSessionRow(row) {
  let artifact = {};
  try {
    artifact = JSON.parse(row.artifact_json);
  } catch {
    artifact = {};
  }
  return {
    id: row.id,
    createdAt: row.created_at,
    inputType: row.input_type,
    languageCode: row.language_code,
    detectedLanguage: row.detected_language,
    transcript: row.transcript,
    diagnosis: {
      mode: row.mode,
      blockerType: row.blocker_type,
      shouldShrink: Boolean(row.should_shrink),
      shrinkProbability: row.shrink_probability,
      blockerProbability: row.blocker_probability,
      modeProbability: row.mode_probability,
      frictionScore: row.friction_score,
    },
    artifact,
    spokenScript: row.spoken_script,
    audioMime: row.audio_mime,
    hasAudio: Boolean(row.has_audio),
    estimatedCostInr: row.estimated_cost_inr,
    completed: Boolean(row.completed),
    completedAt: row.completed_at,
  };
}
