// Sarvam Product 3: Sarvam 105B (Chat Completions)
// Generates strict JSON for the executable artifact + a concise spoken script
// written in the target Indian language's native script.
// Avoids the `content=None` gotcha by disabling reasoning (`reasoning_effort: null`)
// and keeping a `reasoning_content` fallback + generous max_tokens.

import { resolveLanguage } from '../../config/languages.js';
import { recordCreditEvent } from '../../db.js';
import { withSarvamRetry } from '../../middleware/guardrails.js';
import { getSarvamClient } from './client.js';

const INPUT_COST_PER_1M = 10.0;
const OUTPUT_COST_PER_1M = 25.0;

function extractJsonObject(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let text = raw.trim();
  // Strip ```json ... ``` fences if present
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function modeSchemaInstruction(mode) {
  switch (mode) {
    case 'gym':
      return `{
  "title": "Short punchy workout title",
  "durationMinutes": 15,
  "firstPhysicalAction": "Exact 10-second physical move to start right now",
  "exercises": [
    { "name": "Exercise name", "sets": 3, "reps": "10 reps or 45s", "note": "Simple form cue" }
  ],
  "timerSeconds": 900,
  "spokenScript": "Calm, punchy 2-3 sentence voice nudge (max 320 chars) in the target language."
}`;
    case 'books':
      return `{
  "title": "Book / Chapter recap title",
  "durationMinutes": 5,
  "recapPoints": ["Point 1", "Point 2", "Point 3"],
  "recallQuestion": "One crisp active-recall question from the chapter",
  "answerHint": "Short hint if user gets stuck",
  "nextPageGoal": "Tiny next reading target (e.g. Read next 3 pages)",
  "timerSeconds": 300,
  "spokenScript": "60-second style spoken recap + the single recall question (max 900 chars) in the target language."
}`;
    case 'skill':
      return `{
  "title": "10-minute micro-drill title",
  "durationMinutes": 10,
  "firstPhysicalAction": "Exact literal first action (open file / run cmd)",
  "steps": [
    { "label": "Step 1 concrete action", "minutes": 3 },
    { "label": "Step 2 concrete action", "minutes": 4 },
    { "label": "Step 3 concrete action", "minutes": 3 }
  ],
  "timerSeconds": 600,
  "spokenScript": "Calm, punchy 2-3 sentence voice nudge (max 320 chars) in the target language."
}`;
    case 'post':
      return `{
  "title": "Social post draft title",
  "platform": "X / LinkedIn",
  "hook": "Opening punchy line",
  "draft": "Ready-to-publish crisp post draft (zero fluff, no cringe hashtags)",
  "hashtags": ["tag1", "tag2"],
  "spokenScript": "Calm, punchy 2-3 sentence voice nudge (max 320 chars) in the target language."
}`;
    default:
      return `{
  "title": "Immediate next action",
  "durationMinutes": 10,
  "firstPhysicalAction": "Exact 10-second physical move right now",
  "steps": [
    { "label": "Step 1", "minutes": 3 },
    { "label": "Step 2", "minutes": 4 },
    { "label": "Step 3", "minutes": 3 }
  ],
  "timerSeconds": 600,
  "spokenScript": "Calm, punchy 2-3 sentence voice nudge (max 320 chars) in the target language."
}`;
  }
}

export async function generateExecutionArtifact({
  transcript,
  diagnosis,
  languageCode = 'en-IN',
  modeOverride,
  bookContext = null,
}) {
  const client = getSarvamClient();
  const lang = resolveLanguage(languageCode);
  const mode = modeOverride && modeOverride !== 'auto' ? modeOverride : diagnosis?.mode || 'general';
  const isIndic = lang.code !== 'en-IN';
  const isBook = mode === 'books';

  const systemPrompt = [
    'You are NudgeZero, a minimalist anti-procrastination execution agent grounded in Pychyl & Sirois mood-regulation psychology.',
    'Never lecture, never mention streaks or guilt. Remove friction immediately by creating a concrete executable artifact.',
    'Return ONLY a single valid JSON object matching the exact schema requested. No markdown fences, no extra prose.',
    isIndic
      ? `Write "spokenScript" strictly in ${lang.label} (${lang.code}) using native script (keep technical loanwords in Latin if natural). Keep JSON keys in English. Keep artifact text in ${lang.label} (or clean English if technical code terms appear).`
      : 'Write all values in crisp, calm, zero-fluff English.',
  ].join('\n');

  const userPrompt = [
    `USER VOICE RANT: ${transcript}`,
    `PRISM DIAGNOSIS: blocker=${diagnosis?.blockerType || 'other'} (p=${diagnosis?.blockerProbability ?? 0.5}), should_shrink=${diagnosis?.shouldShrink ?? true} (p=${diagnosis?.shrinkProbability ?? 0.5}), friction=${diagnosis?.frictionScore ?? 2}/4`,
    `MODE: ${mode}`,
    bookContext ? `BOOK EXCERPT (parsed via Document AI): ${JSON.stringify(bookContext).slice(0, 2200)}` : '',
    `STRICT JSON SCHEMA:\n${modeSchemaInstruction(mode)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await withSarvamRetry(
    async () =>
      client.chat.completions({
        model: 'sarvam-105b',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.35,
        max_tokens: isBook ? 1400 : 1000,
        reasoning_effort: null,
      }),
    { label: 'sarvam-105b' }
  );

  const message = response.choices?.[0]?.message || {};
  const rawContent = message.content || message.reasoning_content || '';
  const parsed = extractJsonObject(rawContent);

  const usage = response.usage || {};
  const inputTokens = Number(usage.prompt_tokens || Math.ceil((systemPrompt.length + userPrompt.length) / 4));
  const outputTokens = Number(usage.completion_tokens || Math.ceil(rawContent.length / 4));
  const estimatedCostInr = Number(
    ((inputTokens / 1_000_000) * INPUT_COST_PER_1M + (outputTokens / 1_000_000) * OUTPUT_COST_PER_1M).toFixed(6)
  );

  recordCreditEvent({
    service: 'sarvam-105b',
    units: inputTokens + outputTokens,
    unitType: 'tokens',
    estimatedCostInr,
    note: `Artifact ${mode} (${lang.code})`,
  });

  if (parsed && typeof parsed === 'object') {
    const spokenScript = String(parsed.spokenScript || parsed.firstPhysicalAction || parsed.title || '').trim();
    const artifact = { ...parsed, mode };
    if (mode === 'post' && artifact.draft) {
      artifact.charCount = String(artifact.draft).length;
    }
    return {
      mode,
      artifact,
      spokenScript,
      inputTokens,
      outputTokens,
      estimatedCostInr,
    };
  }

  // Safe fallback artifact if JSON parse ever fails
  const fallbackScript = String(rawContent).slice(0, 280).trim() || 'Start with the smallest 2-minute step right now.';
  return {
    mode,
    artifact: {
      mode,
      title: 'Start Small — 5-Minute Move',
      durationMinutes: 5,
      firstPhysicalAction: fallbackScript,
      steps: [{ label: fallbackScript, minutes: 5 }],
      timerSeconds: 300,
      spokenScript: fallbackScript,
    },
    spokenScript: fallbackScript,
    inputTokens,
    outputTokens,
    estimatedCostInr,
  };
}
