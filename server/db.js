import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, 'data', 'nudgezero.db');
const dbPath = process.env.SQLITE_PATH
  ? path.resolve(__dirname, '..', process.env.SQLITE_PATH)
  : defaultDbPath;
const jsonPath = path.resolve(path.dirname(dbPath), 'nudgezero-data.json');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

// Load built-in node:sqlite when available (Node 22.5+/24+/26+).
// Gracefully fall back to a lightweight JSON store so production deploys never crash.
let sqliteDb = null;
let storageEngine = 'json';

try {
  const sqliteMod = await import('node:sqlite');
  if (sqliteMod?.DatabaseSync) {
    sqliteDb = new sqliteMod.DatabaseSync(dbPath);
    sqliteDb.exec(`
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
        trace_json TEXT NOT NULL DEFAULT '[]',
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

    const cols = sqliteDb.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name);
    if (!cols.includes('trace_json')) {
      sqliteDb.exec("ALTER TABLE sessions ADD COLUMN trace_json TEXT NOT NULL DEFAULT '[]'");
    }
    if (!cols.includes('embedding_json')) {
      sqliteDb.exec("ALTER TABLE sessions ADD COLUMN embedding_json TEXT NOT NULL DEFAULT '[]'");
    }
    storageEngine = 'sqlite';
  }
} catch {
  sqliteDb = null;
  storageEngine = 'json';
}

function readJsonStore() {
  try {
    if (fs.existsSync(jsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      return {
        nextSessionId: Number(parsed.nextSessionId || 1),
        nextEventId: Number(parsed.nextEventId || 1),
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        creditEvents: Array.isArray(parsed.creditEvents) ? parsed.creditEvents : [],
      };
    }
  } catch {
    // Reinitialize corrupted store safely
  }
  return { nextSessionId: 1, nextEventId: 1, sessions: [], creditEvents: [] };
}

function writeJsonStore(store) {
  const tmp = `${jsonPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, jsonPath);
}

export function getStorageEngine() {
  return storageEngine;
}

export function recordCreditEvent({ service, units = 1, unitType = 'call', estimatedCostInr = 0, note = '' }) {
  const cleanNote = String(note).slice(0, 160);
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO credit_events (service, units, unit_type, estimated_cost_inr, note) VALUES (?, ?, ?, ?, ?)`
      )
      .run(service, Number(units), unitType, Number(estimatedCostInr), cleanNote);
    return;
  }

  const store = readJsonStore();
  store.creditEvents.push({
    id: store.nextEventId++,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    service,
    units: Number(units),
    unit_type: unitType,
    estimated_cost_inr: Number(estimatedCostInr),
    note: cleanNote,
  });
  writeJsonStore(store);
}

export function getCreditSummary(budget = Number(process.env.ESTIMATED_CREDIT_BUDGET || 1000)) {
  if (sqliteDb) {
    const totals = sqliteDb
      .prepare(`SELECT COALESCE(SUM(estimated_cost_inr), 0) AS total_spent, COUNT(*) AS total_calls FROM credit_events`)
      .get();

    const byService = sqliteDb
      .prepare(`
        SELECT service, COUNT(*) AS calls, COALESCE(SUM(units), 0) AS total_units,
               MAX(unit_type) AS unit_type, COALESCE(SUM(estimated_cost_inr), 0) AS spent_inr
        FROM credit_events
        GROUP BY service
        ORDER BY spent_inr DESC
      `)
      .all();

    const recent = sqliteDb
      .prepare(`
        SELECT id, created_at, service, units, unit_type, estimated_cost_inr, note
        FROM credit_events
        ORDER BY id DESC
        LIMIT 12
      `)
      .all();

    const totalSpent = Number((totals?.total_spent || 0).toFixed(4));
    return {
      budget,
      totalSpentInr: totalSpent,
      remainingEst: Number(Math.max(0, budget - totalSpent).toFixed(4)),
      totalCalls: totals?.total_calls || 0,
      byService: byService.map((row) => ({ ...row, spent_inr: Number(Number(row.spent_inr).toFixed(4)) })),
      recent,
    };
  }

  const store = readJsonStore();
  const grouped = new Map();
  let totalSpent = 0;
  for (const ev of store.creditEvents) {
    totalSpent += Number(ev.estimated_cost_inr || 0);
    const cur = grouped.get(ev.service) || {
      service: ev.service,
      calls: 0,
      total_units: 0,
      unit_type: ev.unit_type,
      spent_inr: 0,
    };
    cur.calls += 1;
    cur.total_units += Number(ev.units || 0);
    cur.spent_inr += Number(ev.estimated_cost_inr || 0);
    grouped.set(ev.service, cur);
  }
  const cleanTotal = Number(totalSpent.toFixed(4));
  return {
    budget,
    totalSpentInr: cleanTotal,
    remainingEst: Number(Math.max(0, budget - cleanTotal).toFixed(4)),
    totalCalls: store.creditEvents.length,
    byService: Array.from(grouped.values())
      .map((r) => ({ ...r, spent_inr: Number(r.spent_inr.toFixed(4)) }))
      .sort((a, b) => b.spent_inr - a.spent_inr),
    recent: [...store.creditEvents].reverse().slice(0, 12),
  };
}

export function getTodaySpentInr() {
  const todayIso = new Date().toISOString().slice(0, 10);
  if (sqliteDb) {
    const row = sqliteDb
      .prepare(`SELECT COALESCE(SUM(estimated_cost_inr), 0) AS spent FROM credit_events WHERE date(created_at) = date('now')`)
      .get();
    return Number((row?.spent || 0).toFixed(4));
  }
  const store = readJsonStore();
  let sum = 0;
  for (const ev of store.creditEvents) {
    if (String(ev.created_at || '').startsWith(todayIso)) {
      sum += Number(ev.estimated_cost_inr || 0);
    }
  }
  return Number(sum.toFixed(4));
}

export function getMotionStats() {
  const todayIso = new Date().toISOString().slice(0, 10);
  if (sqliteDb) {
    const todayCompleted = sqliteDb
      .prepare(`SELECT COUNT(*) AS count FROM sessions WHERE completed = 1 AND date(completed_at) = date('now')`)
      .get();
    const todayStarted = sqliteDb
      .prepare(`SELECT COUNT(*) AS count FROM sessions WHERE date(created_at) = date('now')`)
      .get();
    const totalCompleted = sqliteDb.prepare(`SELECT COUNT(*) AS count FROM sessions WHERE completed = 1`).get();
    const totalSessions = sqliteDb.prepare(`SELECT COUNT(*) AS count FROM sessions`).get();
    return {
      movesStartedToday: Number(todayCompleted?.count || 0),
      nudgesRunToday: Number(todayStarted?.count || 0),
      totalCompleted: Number(totalCompleted?.count || 0),
      totalSessions: Number(totalSessions?.count || 0),
    };
  }

  const store = readJsonStore();
  let movesStartedToday = 0;
  let nudgesRunToday = 0;
  let totalCompleted = 0;
  for (const s of store.sessions) {
    if (String(s.created_at || '').startsWith(todayIso)) nudgesRunToday += 1;
    if (s.completed) {
      totalCompleted += 1;
      if (String(s.completed_at || '').startsWith(todayIso)) movesStartedToday += 1;
    }
  }
  return {
    movesStartedToday,
    nudgesRunToday,
    totalCompleted,
    totalSessions: store.sessions.length,
  };
}

function formatSessionRow(row) {
  let artifact = {};
  let pipelineTrace = [];
  try {
    artifact = typeof row.artifact_json === 'string' ? JSON.parse(row.artifact_json) : row.artifact_json || {};
  } catch {
    artifact = {};
  }
  try {
    pipelineTrace = typeof row.trace_json === 'string' ? JSON.parse(row.trace_json || '[]') : row.trace_json || [];
  } catch {
    pipelineTrace = [];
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
    pipelineTrace,
    audioMime: row.audio_mime,
    hasAudio: Boolean(row.has_audio),
    estimatedCostInr: row.estimated_cost_inr,
    completed: Boolean(row.completed),
    completedAt: row.completed_at,
  };
}

export function saveSession(entry) {
  if (sqliteDb) {
    const result = sqliteDb
      .prepare(`
        INSERT INTO sessions (
          input_type, language_code, detected_language, transcript,
          mode, blocker_type, should_shrink, shrink_probability,
          blocker_probability, mode_probability, friction_score,
          artifact_json, spoken_script, trace_json, audio_mime, has_audio, estimated_cost_inr
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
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
        JSON.stringify(entry.pipelineTrace || []),
        entry.audioMime || null,
        entry.hasAudio ? 1 : 0,
        Number(entry.estimatedCostInr || 0)
      );
    return getSessionById(Number(result.lastInsertRowid));
  }

  const store = readJsonStore();
  const row = {
    id: store.nextSessionId++,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    input_type: entry.inputType || 'voice',
    language_code: entry.languageCode || 'en-IN',
    detected_language: entry.detectedLanguage || null,
    transcript: entry.transcript,
    mode: entry.mode,
    blocker_type: entry.blockerType,
    should_shrink: entry.shouldShrink ? 1 : 0,
    shrink_probability: Number(entry.shrinkProbability || 0),
    blocker_probability: Number(entry.blockerProbability || 0),
    mode_probability: Number(entry.modeProbability || 0),
    friction_score: Number(entry.frictionScore || 0),
    artifact_json: JSON.stringify(entry.artifact),
    spoken_script: entry.spokenScript || '',
    trace_json: JSON.stringify(entry.pipelineTrace || []),
    audio_mime: entry.audioMime || null,
    has_audio: entry.hasAudio ? 1 : 0,
    estimated_cost_inr: Number(entry.estimatedCostInr || 0),
    completed: 0,
    completed_at: null,
  };
  store.sessions.push(row);
  writeJsonStore(store);
  return formatSessionRow(row);
}

export function listSessionsWithEmbeddings(limit = 60, excludeId = null) {
  if (sqliteDb) {
    const rows = excludeId
      ? sqliteDb
          .prepare('SELECT * FROM sessions WHERE id != ? ORDER BY id DESC LIMIT ?')
          .all(excludeId, limit)
      : sqliteDb.prepare('SELECT * FROM sessions ORDER BY id DESC LIMIT ?').all(limit);
    return rows.map((row) => {
      const base = formatSessionRow(row);
      try {
        base.embedding = JSON.parse(row.embedding_json || '[]');
      } catch {
        base.embedding = [];
      }
      return base;
    });
  }
  const store = readJsonStore();
  return [...store.sessions]
    .reverse()
    .filter((r) => (excludeId ? r.id !== excludeId : true))
    .slice(0, limit)
    .map((row) => {
      const base = formatSessionRow(row);
      try {
        base.embedding = typeof row.embedding_json === 'string' ? JSON.parse(row.embedding_json || '[]') : row.embedding_json || [];
      } catch {
        base.embedding = [];
      }
      return base;
    });
}

export function saveSessionEmbedding(id, vector = []) {
  const payload = JSON.stringify(Array.isArray(vector) ? vector : []);
  if (sqliteDb) {
    sqliteDb.prepare('UPDATE sessions SET embedding_json = ? WHERE id = ?').run(payload, id);
    return;
  }
  const store = readJsonStore();
  const row = store.sessions.find((s) => s.id === id);
  if (!row) return;
  row.embedding_json = payload;
  writeJsonStore(store);
}

export function updateSessionArtifact(id, { artifact, spokenScript, extraCostInr = 0, extraTrace = [] }) {
  const existing = getSessionById(id);
  if (!existing) return null;
  const mergedTrace = [...(existing.pipelineTrace || []), ...extraTrace];
  const totalCost = Number((existing.estimatedCostInr + extraCostInr).toFixed(4));

  if (sqliteDb) {
    sqliteDb
      .prepare(`UPDATE sessions SET artifact_json = ?, spoken_script = ?, trace_json = ?, estimated_cost_inr = ? WHERE id = ?`)
      .run(JSON.stringify(artifact), spokenScript || existing.spokenScript, JSON.stringify(mergedTrace), totalCost, id);
    return getSessionById(id);
  }

  const store = readJsonStore();
  const row = store.sessions.find((s) => s.id === id);
  if (!row) return null;
  row.artifact_json = JSON.stringify(artifact);
  row.spoken_script = spokenScript || existing.spokenScript;
  row.trace_json = JSON.stringify(mergedTrace);
  row.estimated_cost_inr = totalCost;
  writeJsonStore(store);
  return formatSessionRow(row);
}

export function getSessionById(id) {
  if (sqliteDb) {
    const row = sqliteDb.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    return row ? formatSessionRow(row) : null;
  }
  const store = readJsonStore();
  const row = store.sessions.find((s) => s.id === id);
  return row ? formatSessionRow(row) : null;
}

export function listSessions(limit = 30) {
  if (sqliteDb) {
    const rows = sqliteDb.prepare('SELECT * FROM sessions ORDER BY id DESC LIMIT ?').all(limit);
    return rows.map(formatSessionRow);
  }
  const store = readJsonStore();
  return [...store.sessions].reverse().slice(0, limit).map(formatSessionRow);
}

export function toggleSessionComplete(id, completed = true) {
  const flag = completed ? 1 : 0;
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `UPDATE sessions SET completed = ?, completed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END WHERE id = ?`
      )
      .run(flag, flag, id);
    return getSessionById(id);
  }
  const store = readJsonStore();
  const row = store.sessions.find((s) => s.id === id);
  if (!row) return null;
  row.completed = flag;
  row.completed_at = flag ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;
  writeJsonStore(store);
  return formatSessionRow(row);
}

export function clearAllSessions() {
  if (sqliteDb) {
    const backup = sqliteDb.prepare('SELECT * FROM sessions ORDER BY id ASC').all();
    sqliteDb.exec('DELETE FROM sessions');
    return backup.map((r) => ({ ...r }));
  }
  const store = readJsonStore();
  const backup = [...store.sessions];
  store.sessions = [];
  writeJsonStore(store);
  return backup;
}

export function restoreSessions(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return listSessions();
  if (sqliteDb) {
    const stmt = sqliteDb.prepare(`
      INSERT OR REPLACE INTO sessions (
        id, created_at, input_type, language_code, detected_language, transcript,
        mode, blocker_type, should_shrink, shrink_probability, blocker_probability,
        mode_probability, friction_score, artifact_json, spoken_script, trace_json,
        audio_mime, has_audio, estimated_cost_inr, completed, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of rows) {
      stmt.run(
        r.id, r.created_at, r.input_type, r.language_code, r.detected_language, r.transcript,
        r.mode, r.blocker_type, r.should_shrink, r.shrink_probability, r.blocker_probability,
        r.mode_probability, r.friction_score, r.artifact_json, r.spoken_script, r.trace_json || '[]',
        r.audio_mime, r.has_audio, r.estimated_cost_inr, r.completed, r.completed_at
      );
    }
    return listSessions();
  }

  const store = readJsonStore();
  const existingIds = new Set(store.sessions.map((s) => s.id));
  for (const r of rows) {
    if (!existingIds.has(r.id)) store.sessions.push(r);
  }
  store.sessions.sort((a, b) => a.id - b.id);
  writeJsonStore(store);
  return listSessions();
}
