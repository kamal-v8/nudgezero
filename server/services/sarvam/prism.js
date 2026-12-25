// Sarvam Product 2: Sarvam Prism (Decisions API — POST /v2/systemone)
// Batches blocker_type, mode, should_shrink, and friction_score in ONE call
// so `state` is billed once (₹4 / 1M input tokens, ₹0 output tokens).
// Gates on raw top probability (`probabilities[choice]` / `noul`), NOT rescaled `confidence`.

import { recordCreditEvent } from '../../db.js';
import { withSarvamRetry } from '../../middleware/guardrails.js';
import { getSarvamClient } from './client.js';

const COST_PER_1M_INPUT_INR = 4.0;

const BLOCKER_LABELS = {
  ambiguity: 'Ambiguity',
  activation_dread: 'Activation Dread',
  perfectionism: 'Perfectionism',
  delayed_reward: 'Delayed Reward',
  other: 'Mixed / Other',
};

const MODE_OPTIONS = new Set(['gym', 'books', 'skill', 'post']);

export async function diagnoseProcrastination(transcript) {
  const client = getSarvamClient();
  const state = String(transcript || '').trim();

  const response = await withSarvamRetry(
    async () =>
      client.decisions.create({
        model: 'sarvam-prism',
        state,
        questions: {
          blocker_type: {
            type: 'choice',
            instructions:
              'Which psychological procrastination blocker is the user mainly experiencing based on Pychyl & Sirois mood-regulation?',
            criteria: {
              ambiguity:
                'Task feels vague, too big, or the user does not know the literal first step',
              activation_dread:
                'Low energy, resistance, fatigue, or emotional dread about physically starting',
              perfectionism:
                'Fear of judgment, blank-page anxiety, overthinking quality, or delaying posting/sharing',
              delayed_reward:
                'Boredom, distraction, or slow payoff (e.g., reading, studying long material, losing focus)',
              other: 'Off-topic message or none of the above clearly applies',
            },
          },
          mode: {
            type: 'choice',
            instructions: 'Which execution mode best fits the task the user wants to get done (ignore passive distractions like scrolling)?',
            criteria: {
              gym: 'User explicitly wants to work out, hit the gym, exercise, walk, run, stretch, lift weights, or do physical fitness',
              books: 'User wants to read a book, chapter, page, novel, article, summarize reading notes, or remember what they read',
              skill: 'User wants to learn a skill, code, study, practice, debug, or build a project',
              post: 'User wants to write, draft, or publish a social media post, tweet, LinkedIn post, or blog article (NOT passively scrolling)',
              other: 'General everyday chore, email, errand, or unclear task outside the four modes',
            },
          },
          should_shrink: {
            type: 'noul',
            instructions:
              'Should this task be shrunk into a smaller 10-to-15-minute minimum viable action so the user starts immediately?',
            criteria: {
              true: 'User sounds overwhelmed, tired, stalled, anxious, or procrastinating and needs a tiny start',
              false: 'User is energized, specific, and already ready for a normal full session',
            },
          },
          friction_score: {
            type: 'score',
            instructions: 'How high is the starting friction right now?',
            criteria: ['trivial', 'mild', 'moderate', 'high', 'overwhelming'],
          },
        },
      }),
    { label: 'sarvam-prism' }
  );

  const answers = response.answers || {};
  const blockerAns = answers.blocker_type || {};
  const modeAns = answers.mode || {};
  const shrinkAns = answers.should_shrink || {};
  const frictionAns = answers.friction_score || {};

  const blockerType = blockerAns.choice || 'other';
  const blockerProbability = Number(
    blockerAns.probabilities?.[blockerType] ?? 0.5
  );

  const rawMode = modeAns.choice || 'other';
  const modeProbability = Number(modeAns.probabilities?.[rawMode] ?? 0.5);
  const mode = MODE_OPTIONS.has(rawMode) ? rawMode : 'general';

  const shrinkProbability = Number(shrinkAns.noul ?? 0.5);
  const shouldShrink = shrinkProbability >= 0.5;

  const frictionScore = Number(Number(frictionAns.score ?? 2).toFixed(2));
  const roundedIdx = String(Math.min(4, Math.max(0, Math.round(frictionScore))));
  const frictionLabel = frictionAns.legend?.[roundedIdx] || 'moderate';

  const inputTokens = Number(response.usage?.input_tokens || Math.ceil(state.length / 4) + 180);
  const estimatedCostInr = Number(((inputTokens / 1_000_000) * COST_PER_1M_INPUT_INR).toFixed(6));

  recordCreditEvent({
    service: 'sarvam-prism',
    units: inputTokens,
    unitType: 'tokens',
    estimatedCostInr,
    note: `Diagnosed ${blockerType} / ${mode} (p=${blockerProbability.toFixed(2)})`,
  });

  return {
    blockerType,
    blockerLabel: BLOCKER_LABELS[blockerType] || 'Mixed / Other',
    blockerProbability: Number(blockerProbability.toFixed(3)),
    blockerDistribution: blockerAns.probabilities || {},
    mode,
    rawMode,
    modeProbability: Number(modeProbability.toFixed(3)),
    modeDistribution: modeAns.probabilities || {},
    shouldShrink,
    shrinkProbability: Number(shrinkProbability.toFixed(3)),
    frictionScore,
    frictionLabel,
    inputTokens,
    estimatedCostInr,
  };
}
