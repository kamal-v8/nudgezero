// Sarvam Product 6: Document AI (Sarvam Vision)
// Powers Books Mode: parses uploaded book pages/PDFs (hard-capped at 3 pages)
// using `doc_ai.extract()` with a strict schema for clean JSON output.
// JS SDK gotchas respected:
// - `file` is always a list of files.
// - `getStatus(job_id)` / `getResults(job_id)` take positional `job_id`.
// - Param name is `language` (NOT `language_code`).
// - `schema` is a JSON string.
// - Poll interval is strictly >= 5 seconds.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveLanguage } from '../../config/languages.js';
import { recordCreditEvent } from '../../db.js';
import {
  LIMITS,
  enforceDocPageCap,
  withSarvamRetry,
} from '../../middleware/guardrails.js';
import { getSarvamClient } from './client.js';

const TERMINAL_STATES = new Set(['completed', 'partially_completed', 'failed', 'rejected']);
const COST_PER_PAGE_BASIC_INR = 1.0;

const BOOK_EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    chapter_title: {
      type: 'string',
      description: 'Title or heading of the book chapter or page excerpt',
    },
    summary_points: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concise bullet points capturing the core ideas on these pages',
    },
    key_concept: {
      type: 'string',
      description: 'The single most important mental model or takeaway',
    },
    quote: {
      type: 'string',
      description: 'One memorable line or passage directly from the text, if present',
    },
  },
};

export async function extractBookExcerpt({
  buffer,
  filename = 'chapter.pdf',
  mimeType = 'application/pdf',
  languageCode = 'en-IN',
  maxWaitMs = 90_000,
  onProgress,
}) {
  const estimatedPages = enforceDocPageCap(buffer, mimeType);
  const lang = resolveLanguage(languageCode);
  const client = getSarvamClient();

  const ext = path.extname(filename) || (mimeType === 'application/pdf' ? '.pdf' : '.png');
  const tmpPath = path.join(os.tmpdir(), `nudgezero-doc-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  fs.writeFileSync(tmpPath, buffer);

  try {
    onProgress?.({ stage: 'uploading', label: 'Uploading page to Sarvam Document AI' });
    const job = await withSarvamRetry(
      async () =>
        client.docAi.extract({
          file: [fs.createReadStream(tmpPath)],
          schema: JSON.stringify(BOOK_EXTRACT_SCHEMA),
          language: lang.code,
          output_format: 'json',
          mode: 'basic',
        }),
      { label: 'doc-ai-extract' }
    );

    const jobId = job.job_id;
    const deadline = Date.now() + maxWaitMs;
    let statusObj = null;
    let pollCount = 0;

    onProgress?.({ stage: 'extracting', label: 'Extracting text (Sarvam Document AI)' });
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, LIMITS.minPollIntervalMs));
      pollCount += 1;
      statusObj = await withSarvamRetry(
        async () => client.docAi.getStatus(jobId),
        { label: 'doc-ai-status' }
      );
      const st = String(statusObj.status || '').toLowerCase();
      if (TERMINAL_STATES.has(st)) {
        break;
      }
      onProgress?.({
        stage: 'extracting',
        label: `Extracting text (Sarvam Document AI, ${pollCount * 5}s)`,
      });
    }

    const finalState = String(statusObj?.status || '').toLowerCase();
    if (finalState !== 'completed' && finalState !== 'partially_completed') {
      throw new Error(`Document AI job ${finalState || 'timed_out'}.`);
    }

    const results = await withSarvamRetry(
      async () => client.docAi.getResults(jobId),
      { label: 'doc-ai-results' }
    );

    const pagesProcessed = Number(statusObj?.pages_processed || estimatedPages);
    const estimatedCostInr = Number((pagesProcessed * COST_PER_PAGE_BASIC_INR).toFixed(4));

    recordCreditEvent({
      service: 'document-ai',
      units: pagesProcessed,
      unitType: 'pages',
      estimatedCostInr,
      note: `Extract book (${lang.code}, ${pagesProcessed}p)`,
    });

    return {
      jobId,
      pagesProcessed,
      languageCode: lang.code,
      extracted: results.result || {},
      estimatedCostInr,
    };
  } finally {
    fs.unlink(tmpPath, () => {});
  }
}
