// Sarvam Product 3: Sarvam 105B (Chat Completions)
// Generates strict JSON for executable artifacts, 2-minute ultra-minimal shrink,
// and Books Mode active-recall checks.
// Avoids the `content=None` gotcha via `reasoning_effort: null` + fallback.

import { resolveLanguage } from '../../config/languages.js';
import { recordCreditEvent } from '../../db.js';
import { withSarvamRetry } from '../../middleware/guardrails.js';
import { getSarvamClient } from './client.js';

const INPUT_COST_PER_1M = 10.0;
const OUTPUT_COST_PER_1M = 25.0;
const MAX_X_POST_CHARS = 260;

function extractJsonObject(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let text = raw.trim();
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

function clampXDraft(text) {
  const cleaned = String(text || '').replace(/\u2014/g, ', ').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= MAX_X_POST_CHARS) return cleaned;
  const sliced = cleaned.slice(0, MAX_X_POST_CHARS - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > MAX_X_POST_CHARS * 0.7 ? sliced.slice(0, lastSpace) : sliced).trim() + '.';
}

function stripEmDashesDeep(value) {
  if (typeof value === 'string') {
    return value.replace(/\s*\u2014\s*/g, ': ').replace(/\u2013/g, '-');
  }
  if (Array.isArray(value)) return value.map(stripEmDashesDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripEmDashesDeep(v);
    return out;
  }
  return value;
}

function modeSchemaInstruction(mode) {
  switch (mode) {
    case 'gym':
      return `{
  "title": "<short 3-5 word workout name tailored to user energy>",
  "durationMinutes": 15,
  "firstPhysicalAction": "<one literal 10-second physical move to start right now>",
  "exercises": [
    { "name": "<specific movement>", "sets": 3, "reps": "<e.g. 10 reps or 45s>", "note": "<brief form cue>" }
  ],
  "workSeconds": 45,
  "restSeconds": 30,
  "timerSeconds": 900,
  "spokenScript": "<calm, grounded 2-3 sentence spoken nudge under 320 chars in the target language>"
}`;
    case 'books':
      return `{
  "title": "<book or chapter recap title specific to user input>",
  "durationMinutes": 5,
  "recapPoints": ["<specific key idea 1>", "<specific key idea 2>", "<specific key idea 3>"],
  "recallQuestion": "<one crisp active-recall question from the chapter>",
  "answerHint": "<short hint if the reader gets stuck>",
  "nextPageGoal": "<tiny reading goal, e.g. Read next 3 pages>",
  "timerSeconds": 300,
  "spokenScript": "<60-second style spoken recap ending with the single recall question, under 900 chars>"
}`;
    case 'skill':
      return `{
  "title": "<short 3-6 word name for this 10-minute practice drill>",
  "durationMinutes": 10,
  "firstPhysicalAction": "<literal first action: open a specific file, tab, or command>",
  "steps": [
    { "label": "<concrete verb-first step tailored to the skill>", "minutes": 3 },
    { "label": "<second concrete hands-on step>", "minutes": 4 },
    { "label": "<third tiny wrap-up or check step>", "minutes": 3 }
  ],
  "timerSeconds": 600,
  "spokenScript": "<calm, grounded 2-3 sentence spoken nudge under 320 chars in the target language>"
}`;
    case 'post':
      return `{
  "title": "<short 3-5 word post topic title>",
  "platform": "X / LinkedIn",
  "hook": "<sharp opening line>",
  "xDraft": "<sharp zero-fluff X post strictly under 240 chars, no hashtag spam>",
  "linkedInDraft": "<grounded 3-5 line LinkedIn post expanding the same insight>",
  "hashtags": ["tag1", "tag2"],
  "spokenScript": "<calm, grounded 2-3 sentence spoken nudge under 320 chars in the target language>"
}`;
    default:
      return `{
  "title": "<short 3-6 word title naming the exact task the user mentioned>",
  "durationMinutes": 10,
  "firstPhysicalAction": "<one literal 10-second physical move tailored to what the user said>",
  "steps": [
    { "label": "<concrete verb-first action to start the task>", "minutes": 3 },
    { "label": "<concrete core progress action for this task>", "minutes": 4 },
    { "label": "<concrete finishing or checkpoint action>", "minutes": 3 }
  ],
  "timerSeconds": 600,
  "spokenScript": "<calm, grounded 2-3 sentence spoken nudge under 320 chars in the target language>"
}`;
  }
}

async function runJsonChat({ systemPrompt, userPrompt, maxTokens = 1000, note = 'artifact' }) {
  const client = getSarvamClient();
  const response = await withSarvamRetry(
    async () =>
      client.chat.completions({
        model: 'sarvam-105b',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.35,
        max_tokens: maxTokens,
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
    note,
  });

  return { parsed: parsed ? stripEmDashesDeep(parsed) : null, rawContent, inputTokens, outputTokens, estimatedCostInr };
}

export async function generateExecutionArtifact({
  transcript,
  diagnosis,
  languageCode = 'en-IN',
  modeOverride,
  bookContext = null,
}) {
  const lang = resolveLanguage(languageCode);
  const mode = modeOverride && modeOverride !== 'auto' ? modeOverride : diagnosis?.mode || 'general';
  const isIndic = lang.code !== 'en-IN';
  const isBook = mode === 'books';

  const systemPrompt = [
    'You are NudgeZero, a minimalist anti-procrastination execution agent grounded in Pychyl & Sirois mood-regulation psychology.',
    'Never lecture, never mention streaks or guilt. Do NOT use em-dashes in any text.',
    'Never output generic placeholders like "Step 1", "Step 2", "Immediate next action", or angle-bracket hints. Every step and title must be specific, concrete, and tailored to what the user just said.',
    'Return ONLY a single valid JSON object matching the exact schema requested. No markdown fences, no extra prose.',
    isIndic
      ? `Write "spokenScript" strictly in ${lang.label} (${lang.code}) using native script (keep technical loanwords in Latin if natural). Keep JSON keys in English. Write user-facing artifact fields (title, firstPhysicalAction, steps, exercises, recapPoints, recallQuestion, xDraft, linkedInDraft) in ${lang.label} using native script so the entire card is localized.`
      : 'Write all values in crisp, calm, zero-fluff English.',
  ].join('\n');

  const userPrompt = [
    `USER INPUT: ${transcript}`,
    `PRISM DIAGNOSIS: blocker=${diagnosis?.blockerType || 'other'} (p=${diagnosis?.blockerProbability ?? 0.5}), should_shrink=${diagnosis?.shouldShrink ?? true} (p=${diagnosis?.shrinkProbability ?? 0.5}), friction=${diagnosis?.frictionScore ?? 2}/4`,
    `MODE: ${mode}`,
    bookContext ? `BOOK EXCERPT (parsed via Document AI): ${JSON.stringify(bookContext).slice(0, 2200)}` : '',
    `STRICT JSON SCHEMA:\n${modeSchemaInstruction(mode)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const { parsed, rawContent, inputTokens, outputTokens, estimatedCostInr } = await runJsonChat({
    systemPrompt,
    userPrompt,
    maxTokens: isBook ? 1400 : 1100,
    note: `Artifact ${mode} (${lang.code})`,
  });

  if (parsed && typeof parsed === 'object') {
    const artifact = { ...parsed, mode };
    if (mode === 'post') {
      const xRaw = artifact.xDraft || artifact.draft || '';
      artifact.xDraft = clampXDraft(xRaw);
      artifact.draft = artifact.xDraft;
      artifact.linkedInDraft = String(artifact.linkedInDraft || xRaw).trim();
      artifact.charCount = artifact.xDraft.length;
    }
    const spokenScript = String(artifact.spokenScript || artifact.firstPhysicalAction || artifact.title || '').trim();
    return { mode, artifact, spokenScript, inputTokens, outputTokens, estimatedCostInr };
  }

  const fallbackScript = String(rawContent).replace(/\u2014/g, ', ').slice(0, 260).trim() || 'Start with the smallest 2-minute step right now.';
  return {
    mode,
    artifact: {
      mode,
      title: 'Start Small: 5-Minute Move',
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

// "Too Heavy? Shrink Again": Cuts Gym / Skill / General down to a 2-minute starter.
export async function shrinkArtifactFurther({ transcript, artifact, languageCode = 'en-IN' }) {
  const lang = resolveLanguage(languageCode);
  const mode = artifact?.mode || 'general';
  const isIndic = lang.code !== 'en-IN';

  const systemPrompt = [
    'You are NudgeZero. The user says the previous plan STILL feels too heavy right now.',
    'Cut it down aggressively to a 2-minute ultra-minimal starter that takes almost zero willpower (example: "Put on gym shoes and do 10 bodyweight squats").',
    'No guilt, no lecturing, no em-dashes. Return ONLY valid JSON.',
    isIndic
      ? `Write all user-facing values and spokenScript in ${lang.label} (${lang.code}) native script.`
      : 'Write crisp, calm English.',
  ].join('\n');

  const userPrompt = [
    `ORIGINAL RANT: ${transcript || ''}`,
    `PREVIOUS PLAN: ${JSON.stringify(artifact || {}).slice(0, 1000)}`,
    mode === 'gym'
      ? `STRICT JSON:\n{\n  "title": "2-Minute Minimum Move",\n  "durationMinutes": 2,\n  "firstPhysicalAction": "Tiny 10-second physical action",\n  "exercises": [{ "name": "Single ultra-easy move", "sets": 1, "reps": "10 reps or 60s", "note": "Just start" }],\n  "workSeconds": 45,\n  "restSeconds": 15,\n  "timerSeconds": 120,\n  "spokenScript": "Short calm 2-sentence nudge under 220 chars."\n}`
      : `STRICT JSON:\n{\n  "title": "2-Minute Starter",\n  "durationMinutes": 2,\n  "firstPhysicalAction": "Literal 10-second first physical step",\n  "steps": [{ "label": "One tiny step", "minutes": 2 }],\n  "timerSeconds": 120,\n  "spokenScript": "Short calm 2-sentence nudge under 220 chars."\n}`,
  ].join('\n\n');

  const { parsed, inputTokens, outputTokens, estimatedCostInr } = await runJsonChat({
    systemPrompt,
    userPrompt,
    maxTokens: 600,
    note: `Shrink 2m ${mode} (${lang.code})`,
  });

  if (parsed && typeof parsed === 'object') {
    const shrunk = { ...parsed, mode, durationMinutes: 2, timerSeconds: 120, isShrunkTwice: true };
    const spokenScript = String(shrunk.spokenScript || shrunk.firstPhysicalAction || shrunk.title).trim();
    return { artifact: shrunk, spokenScript, inputTokens, outputTokens, estimatedCostInr };
  }

  return {
    artifact: {
      mode,
      title: '2-Minute Starter',
      durationMinutes: 2,
      firstPhysicalAction: 'Do just the very first 60 seconds and allow yourself to stop after.',
      steps: [{ label: 'Open the workspace or put on shoes (1 min)', minutes: 1 }, { label: 'Do one tiny rep or line (1 min)', minutes: 1 }],
      timerSeconds: 120,
      isShrunkTwice: true,
    },
    spokenScript: 'Make it tiny. Do just the first two minutes, then decide if you want to continue.',
    inputTokens,
    outputTokens,
    estimatedCostInr,
  };
}

// Books Mode: Evaluates user's quick text or spoken active-recall answer.
export async function checkBookRecall({ bookTitle, recapPoints = [], recallQuestion, userAnswer, languageCode = 'en-IN' }) {
  const lang = resolveLanguage(languageCode);
  const isIndic = lang.code !== 'en-IN';

  const systemPrompt = [
    'You are NudgeZero checking a reader active-recall answer. Be warm, concise, honest, and specific.',
    'Do NOT use em-dashes. Return ONLY valid JSON.',
    isIndic
      ? `Write feedback, missingPoint, and verdict strictly in ${lang.label} (${lang.code}) native script.`
      : 'Write in crisp English.',
  ].join('\n');

  const userPrompt = [
    `BOOK/CHAPTER: ${bookTitle || 'Chapter excerpt'}`,
    `KEY POINTS: ${JSON.stringify(recapPoints).slice(0, 1200)}`,
    `QUESTION: ${recallQuestion || ''}`,
    `USER ANSWER: ${userAnswer || ''}`,
    `STRICT JSON:\n{\n  "score": 0,\n  "verdict": "Solid / Partial / Worth revisiting",\n  "feedback": "1-2 sentence specific feedback",\n  "missingPoint": "One key detail they can reinforce (empty string if nailed)"\n}`,
  ].join('\n\n');

  const { parsed, inputTokens, outputTokens, estimatedCostInr } = await runJsonChat({
    systemPrompt,
    userPrompt,
    maxTokens: 450,
    note: `Book recall check (${lang.code})`,
  });

  if (parsed && typeof parsed === 'object') {
    return {
      score: Math.min(100, Math.max(0, Number(parsed.score || 70))),
      verdict: String(parsed.verdict || 'Good effort'),
      feedback: String(parsed.feedback || 'You captured the core idea. Ready for the next few pages.'),
      missingPoint: String(parsed.missingPoint || ''),
      inputTokens,
      outputTokens,
      estimatedCostInr,
    };
  }

  return {
    score: 70,
    verdict: 'Good effort',
    feedback: 'Nice recall attempt. Skim the key points once and move to the next tiny page goal.',
    missingPoint: '',
    inputTokens,
    outputTokens,
    estimatedCostInr,
  };
}
