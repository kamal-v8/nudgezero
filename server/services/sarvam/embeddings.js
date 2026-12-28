// Sarvam Product 7: Text Embeddings (embeddinggemma-2 — POST /v2/embeddings)
// Computes compact 256-dim normalized vectors (client-side Matryoshka truncation)
// to match new rants against past completed wins ("memory recall") at ~Rs 0.0001/call.

import { recordCreditEvent } from '../../db.js';
import { requireApiKey, withSarvamRetry } from '../../middleware/guardrails.js';

const EMBEDDINGS_URL = 'https://api.sarvam.ai/v2/embeddings';
const COST_PER_1M_INPUT_INR = 2.0;
const TRUNCATE_DIMS = 256;

function truncateAndNormalize(vec, dims = TRUNCATE_DIMS) {
  if (!Array.isArray(vec) || vec.length === 0) return [];
  const sliced = vec.slice(0, Math.min(dims, vec.length));
  let normSq = 0;
  for (let i = 0; i < sliced.length; i++) normSq += sliced[i] * sliced[i];
  const norm = Math.sqrt(normSq) || 1;
  return sliced.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return 0;
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

export async function embedText(text, { kind = 'query', title = 'none' } = {}) {
  const clean = String(text || '').trim().slice(0, 2000);
  if (!clean) return { vector: [], inputTokens: 0, estimatedCostInr: 0 };

  // Task prefixes required by embeddinggemma-2 for optimal retrieval similarity
  const prefixed =
    kind === 'document'
      ? `title: ${String(title || 'none').slice(0, 80)} | text: ${clean}`
      : `task: search result | query: ${clean}`;

  const apiKey = requireApiKey();
  const data = await withSarvamRetry(
    async () => {
      // Do NOT send `dimensions` — embeddinggemma-2 returns HTTP 400 if provided.
      const res = await fetch(EMBEDDINGS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          model: 'embeddinggemma-2',
          input: [prefixed],
          encoding_format: 'float',
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const err = new Error(`Embeddings failed (${res.status}): ${body.slice(0, 200)}`);
        err.statusCode = res.status;
        throw err;
      }
      return res.json();
    },
    { label: 'embeddinggemma-2' }
  );

  const rawVec = data?.data?.[0]?.embedding || [];
  const vector = truncateAndNormalize(rawVec);
  const inputTokens = Number(data?.usage?.prompt_tokens || Math.ceil(prefixed.length / 4));
  const estimatedCostInr = Number(((inputTokens / 1_000_000) * COST_PER_1M_INPUT_INR).toFixed(6));

  recordCreditEvent({
    service: 'embeddinggemma-2',
    units: inputTokens,
    unitType: 'tokens',
    estimatedCostInr,
    note: `Embed ${kind} (${vector.length}d)`,
  });

  return { vector, inputTokens, estimatedCostInr };
}

export function findBestMemoryMatch(queryVector, candidates = [], { minScore = 0.66 } = {}) {
  if (!Array.isArray(queryVector) || queryVector.length === 0 || candidates.length === 0) {
    return null;
  }

  let best = null;
  let bestRankScore = -1;

  for (const s of candidates) {
    if (!Array.isArray(s.embedding) || s.embedding.length === 0) continue;
    const sim = cosineSimilarity(queryVector, s.embedding);
    // Lightly favor completed wins over unstarted rants
    const rankScore = sim + (s.completed ? 0.06 : 0);
    if (sim >= minScore && rankScore > bestRankScore) {
      bestRankScore = rankScore;
      best = {
        id: s.id,
        title: s.artifact?.title || String(s.transcript || '').slice(0, 60),
        mode: s.diagnosis?.mode || 'general',
        completed: Boolean(s.completed),
        firstPhysicalAction: s.artifact?.firstPhysicalAction || '',
        similarityPct: Math.min(99, Math.round(sim * 100)),
      };
    }
  }
  return best;
}
