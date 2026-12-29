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
  "title": "<short 3-5 word workout name tailored to user energy & location>",
  "durationMinutes": 20,
  "firstPhysicalAction": "<one literal 10-second physical move to start right now>",
  "exercises": [
    { "name": "<warm-up move>", "sets": 1, "reps": "90s", "note": "<brief joint/breath cue>" },
    { "name": "<compound movement>", "sets": 3, "reps": "<e.g. 10-12 reps>", "note": "<exact form cue>" },
    { "name": "<second movement>", "sets": 3, "reps": "<e.g. 12 reps or 40s>", "note": "<exact form cue>" },
    { "name": "<finisher or stretch>", "sets": 2, "reps": "<e.g. 30-45s>", "note": "<cool-down cue>" }
  ],
  "workSeconds": 45,
  "restSeconds": 30,
  "timerSeconds": 1200,
  "spokenScript": "<grounded, encouraging 2-3 sentence coach script under 340 chars referencing their exact situation>"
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
  "title": "<specific 4-7 word title naming the exact concept or drill>",
  "durationMinutes": 15,
  "quickBrief": "<2-3 crisp plain-English sentences teaching the core idea or analogy right here so the user understands it in 20 seconds WITHOUT leaving to Google it>",
  "firstPhysicalAction": "<one concrete starter action done immediately using the brief above>",
  "steps": [
    { "label": "<concrete verb-first step 1>", "minutes": 3, "detail": "<exact concept, example, command, or mini-comparison to look at>" },
    { "label": "<concrete verb-first step 2>", "minutes": 4, "detail": "<exact thing to trace, write down, or run>" },
    { "label": "<concrete verb-first step 3>", "minutes": 4, "detail": "<concrete hands-on mini-example or breakdown>" },
    { "label": "<concrete verb-first step 4>", "minutes": 4, "detail": "<1-sentence self-check or mini-exercise to lock it in>" }
  ],
  "doneCheck": "<1 concrete check proving this clicked today, e.g. explain X vs Y in one sentence>",
  "timerSeconds": 900,
  "spokenScript": "<grounded, useful 2-3 sentence spoken kickoff teaching the single core hook and kicking off step 1, under 340 chars>"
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
  "title": "<specific 4-7 word title naming the exact task the user mentioned>",
  "durationMinutes": 15,
  "quickBrief": "<2 crisp sentences giving a real starting angle, mental model, or tiny example so the user is NOT stuck figuring out where to start>",
  "firstPhysicalAction": "<one concrete starter action tailored to what the user said>",
  "steps": [
    { "label": "<concrete verb-first action 1>", "minutes": 3, "detail": "<exact detail or tiny example showing how>" },
    { "label": "<concrete core progress action 2>", "minutes": 4, "detail": "<exact thing to write, trace, or complete>" },
    { "label": "<concrete follow-through action 3>", "minutes": 4, "detail": "<exact next check or piece>" },
    { "label": "<concrete wrap-up action 4>", "minutes": 4, "detail": "<quick self-check or checkpoint>" }
  ],
  "doneCheck": "<1 concrete sentence stating what real progress looks like when done>",
  "timerSeconds": 900,
  "spokenScript": "<grounded, practical 2-3 sentence spoken kickoff under 340 chars in the target language>"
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
  contextAnswers = null,
}) {
  const lang = resolveLanguage(languageCode);
  const mode = modeOverride && modeOverride !== 'auto' ? modeOverride : diagnosis?.mode || 'general';
  const isIndic = lang.code !== 'en-IN';
  const isBook = mode === 'books';

  const systemPrompt = [
    'You are NudgeZero, a sharp, genuinely practical anti-procrastination execution coach grounded in Pychyl & Sirois mood-regulation psychology.',
    'Never lecture, never mention streaks or guilt. Do NOT use em-dashes in any text.',
    'CRITICAL QUALITY BAR: NEVER give hollow meta-advice like "search Google", "open a browser and look it up", "read one sentence", "close the tab", or "and stop". Users ask you so they do NOT have to figure out how to start alone.',
    'When the user wants to learn, read, or understand a topic (even if they say "I am lazy" or "simplify it"): ACTUALLY teach the core hook right inside "quickBrief" using a crisp plain-English analogy, then break the session into 4 ordered, concrete steps with specific "detail" guidance (real sub-concepts, comparisons, mini-commands, or questions) and a tangible "doneCheck". Make it feel small AND genuinely worth doing.',
    'Never output generic placeholders like "Step 1", "Step 2". Return ONLY a single valid JSON object matching the exact schema requested. No markdown fences, no extra prose.',
    isIndic
      ? `Write "spokenScript" strictly in ${lang.label} (${lang.code}) using native script (keep technical loanwords in Latin if natural). Keep JSON keys in English. Write user-facing artifact fields (title, quickBrief, firstPhysicalAction, steps, doneCheck, exercises, recapPoints, recallQuestion, xDraft, linkedInDraft) in ${lang.label} using native script so the entire card is localized.`
      : 'Write all values in crisp, calm, concrete, zero-fluff English.',
  ].join('\n');

  const contextBlock =
    contextAnswers && Object.keys(contextAnswers).length > 0
      ? `USER CLARIFICATIONS (strictly honor these constraints — especially durationMinutes and timerSeconds = durationMinutes * 60!): ${JSON.stringify(contextAnswers)}`
      : '';

  const userPrompt = [
    `USER INPUT: ${transcript}`,
    contextBlock,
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
    maxTokens: isBook ? 1550 : 1500,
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
    'Cut it down to a genuine 2-minute mini-win that takes almost zero willpower AND still delivers real value (NEVER tell them to just Google it, read one sentence, or close the tab).',
    'For learning/reading tasks, teach one crisp takeaway inside "quickBrief" and give 2 tiny concrete micro-steps with "detail".',
    'No guilt, no lecturing, no em-dashes. Return ONLY valid JSON.',
    isIndic
      ? `Write all user-facing values and spokenScript in ${lang.label} (${lang.code}) native script.`
      : 'Write crisp, calm, practical English.',
  ].join('\n');

  const userPrompt = [
    `ORIGINAL RANT: ${transcript || ''}`,
    `PREVIOUS PLAN: ${JSON.stringify(artifact || {}).slice(0, 1200)}`,
    mode === 'gym'
      ? `STRICT JSON:\n{\n  "title": "2-Minute Minimum Move",\n  "durationMinutes": 2,\n  "firstPhysicalAction": "Tiny 10-second physical action",\n  "exercises": [{ "name": "Single ultra-easy move", "sets": 1, "reps": "10 reps or 60s", "note": "Just start" }],\n  "workSeconds": 45,\n  "restSeconds": 15,\n  "timerSeconds": 120,\n  "spokenScript": "Short calm 2-sentence nudge under 220 chars."\n}`
      : `STRICT JSON:\n{\n  "title": "2-Minute Starter",\n  "durationMinutes": 2,\n  "quickBrief": "<1-2 crisp sentences giving one real idea or analogy right here>",\n  "firstPhysicalAction": "One tiny concrete starting action",\n  "steps": [\n    { "label": "Tiny concrete step 1", "minutes": 1, "detail": "Exact thing to read or trace from the brief above" },\n    { "label": "Tiny check step 2", "minutes": 1, "detail": "1-sentence takeaway or tiny mental test" }\n  ],\n  "doneCheck": "Say the core idea in your own words in 1 sentence",\n  "timerSeconds": 120,\n  "spokenScript": "Short calm 2-sentence nudge under 220 chars."\n}`,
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

// Fast smart domain-specific clarifying questions so vague rants get a tailored, solid plan.
export async function generateClarifyQuestions({ transcript, mode = 'general', languageCode = 'en-IN' }) {
  const lang = resolveLanguage(languageCode);
  const isIndic = lang.code !== 'en-IN';
  const lower = String(transcript || '').toLowerCase();
  const inferredHint =
    mode !== 'general'
      ? mode
      : /learn|study|read|book|chapter|infer|python|cuda|ml|math|exam|engineer|understand|explain|notes/.test(lower)
      ? 'skill'
      : /gym|workout|run|walk|exercise|pushup|squat|tired/.test(lower)
      ? 'gym'
      : /post|tweet|linkedin|write|blog|thread/.test(lower)
      ? 'post'
      : 'general';

  const exampleSchema =
    inferredHint === 'gym'
      ? `{
  "questions": [
    { "key": "setting", "label": "Where are you?", "options": ["Home", "Gym", "Outside"] },
    { "key": "energy", "label": "Energy right now?", "options": ["Exhausted", "Bored", "Sore"] },
    { "key": "focus", "label": "What kind of move?", "options": ["Walk/stretch", "Bodyweight", "Weights"] },
    { "key": "time", "label": "How much time?", "options": ["10 min", "20 min", "30 min"] }
  ]
}`
      : inferredHint === 'post'
      ? `{
  "questions": [
    { "key": "platform", "label": "Where will you post?", "options": ["X", "LinkedIn", "Both"] },
    { "key": "tone", "label": "What tone fits?", "options": ["Direct", "Story", "Technical"] },
    { "key": "angle", "label": "Core takeaway?", "options": ["Lesson learned", "Hot take", "Build update"] }
  ]
}`
      : `{
  "questions": [
    { "key": "level", "label": "Your starting level?", "options": ["Zero basics", "Know concepts", "Revising"] },
    { "key": "format", "label": "Best way to learn?", "options": ["Simple analogy", "Worked example", "Step-by-step"] },
    { "key": "goal", "label": "What counts as a win?", "options": ["Big picture", "Solve 1 problem", "Make quick notes"] },
    { "key": "time", "label": "How much time?", "options": ["10 min", "15 min", "30 min"] }
  ]
}`;

  const systemPrompt = [
    'You are NudgeZero. Before generating a plan, ask 3 or 4 super-short, DOMAIN-SPECIFIC clarifying questions with 3 crisp clickable choices each so your plan is genuinely solid and tailored.',
    'Do NOT ask generic filler like "Where are you?" for a coding/reading/learning question. Ask about level, format, exact goal, and time.',
    'Keep each question under 6 words and each option 1-3 words. No em-dashes. Return ONLY valid JSON.',
    isIndic
      ? `Write question labels and option labels in ${lang.label} (${lang.code}) native script, keep "key" in English.`
      : 'Write crisp English.',
  ].join('\n');

  const userPrompt = [
    `USER RANT: ${transcript}`,
    `LIKELY MODE: ${inferredHint}`,
    `STRICT JSON SCHEMA (adapt labels/options specifically to the user's topic!):\n${exampleSchema}`,
  ].join('\n\n');

  const { parsed, inputTokens, outputTokens, estimatedCostInr } = await runJsonChat({
    systemPrompt,
    userPrompt,
    maxTokens: 480,
    note: `Clarify ${inferredHint} (${lang.code})`,
  });

  const questions = Array.isArray(parsed?.questions)
    ? parsed.questions
        .slice(0, 4)
        .filter((q) => q && q.label && Array.isArray(q.options) && q.options.length >= 2)
        .map((q, idx) => ({
          key: String(q.key || `q${idx + 1}`),
          label: String(q.label),
          options: q.options.slice(0, 4).map((o) => String(o)),
        }))
    : [];

  return { questions, inputTokens, outputTokens, estimatedCostInr };
}

// "Talk back / adjust": updates an existing Move plan based on user's follow-up note or voice reply.
export async function refineArtifact({ transcript, artifact, instruction, languageCode = 'en-IN' }) {
  const lang = resolveLanguage(languageCode);
  const prevMode = artifact?.mode || 'general';
  const isIndic = lang.code !== 'en-IN';
  const lowerInst = String(instruction || '').toLowerCase();
  const gymDismissed =
    /\b(finished|done with|completed|already did|already went|did my|skip|no|not|instead of|forget|stop|drop|after)\s+(the\s+|my\s+)?(gym|workout|exercise|training)\b/.test(
      lowerInst
    ) || /\b(gym|workout|exercise)\s+(is\s+)?(done|finished|complete|completed|over)\b/.test(lowerInst);
  const mentionsReadingOrStudy =
    /\b(read|reading|book|chapter|study|studying|learn|learning|republic|plato|explain|summary|notes|python|code|cuda|ml|skill|math|exam|concept|understand|focus)\b/.test(
      lowerInst
    );
  const mentionsGym =
    !gymDismissed &&
    /\b(gym|workout|squat|pushup|exercise|dumbbell|bodyweight|leg day|chest|stretch|cardio|walk)\b/.test(
      lowerInst
    );
  const wantsPost = /\b(tweet|linkedin|x post|thread|draft post)\b/.test(lowerInst);
  const targetMode = wantsPost
    ? 'post'
    : mentionsReadingOrStudy && !mentionsGym
    ? 'skill'
    : mentionsGym && !mentionsReadingOrStudy
    ? 'gym'
    : gymDismissed && prevMode === 'gym'
    ? 'skill'
    : prevMode;

  const systemPrompt = [
    'You are NudgeZero updating an existing action plan based on the user follow-up instruction.',
    'USER ADJUSTMENT is the HIGHEST PRIORITY OVERRIDE.',
    'CRITICAL RULES:',
    '1. NEVER only rewrite "spokenScript" while leaving "exercises" or "steps" unchanged. Every adjustment MUST visibly rewrite the actionable checklist items, title, duration, and first action to reflect the NEW information (completed steps, time constraints, swapped topic, or preferences).',
    '2. If the user says they already did part of the task, remove what is done and give ONLY the remaining next steps.',
    '3. If the user corrects a misunderstood topic or shifts focus (e.g., reading a book instead of gym, or ML inference instead of influence), COMPLETELY discard the old checklist and build a brand-new plan for the requested topic.',
    '4. NEVER invent dates, months, times, or details the user did not say (no random "not March" or fake deadlines).',
    '5. Never give hollow advice like "search Google" or "close the tab", and never repeat duplicate words in the title. Do NOT use em-dashes. Return ONLY valid JSON matching the exact mode schema.',
    isIndic
      ? `Write all user-facing values and spokenScript in ${lang.label} (${lang.code}) native script.`
      : 'Write crisp, practical, accurate English.',
  ].join('\n');

  const userPrompt = [
    `USER ADJUSTMENT (HIGHEST PRIORITY OVERRIDE): ${instruction}`,
    `ORIGINAL RANT: ${transcript || ''}`,
    `TARGET MODE: ${targetMode} (previous mode: ${prevMode})`,
    `CURRENT PLAN (update visibly — replace completely if topic/progress shifted): ${JSON.stringify(artifact || {}).slice(0, 1800)}`,
    `STRICT JSON SCHEMA:\n${modeSchemaInstruction(targetMode)}`,
  ].join('\n\n');

  const { parsed, inputTokens, outputTokens, estimatedCostInr } = await runJsonChat({
    systemPrompt,
    userPrompt,
    maxTokens: targetMode === 'books' ? 1550 : 1500,
    note: `Refine ${targetMode} (${lang.code})`,
  });

  if (parsed && typeof parsed === 'object') {
    const updated = { ...parsed, mode: targetMode };
    if (targetMode !== 'gym') delete updated.exercises;
    if (targetMode === 'gym') delete updated.steps;
    if (targetMode === 'post') {
      const xRaw = updated.xDraft || updated.draft || '';
      updated.xDraft = clampXDraft(xRaw);
      updated.draft = updated.xDraft;
      updated.linkedInDraft = String(updated.linkedInDraft || xRaw).trim();
      updated.charCount = updated.xDraft.length;
    }
    const spokenScript = String(updated.spokenScript || updated.firstPhysicalAction || updated.title || '').trim();
    return { artifact: updated, spokenScript, inputTokens, outputTokens, estimatedCostInr };
  }

  return {
    artifact,
    spokenScript: String(artifact?.spokenScript || 'Plan kept as is. Try a shorter constraint.'),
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
