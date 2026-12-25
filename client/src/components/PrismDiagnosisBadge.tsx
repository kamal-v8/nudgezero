import type { Diagnosis } from '../types';

const BLOCKER_NAMES: Record<string, string> = {
  ambiguity: 'Ambiguity',
  activation_dread: 'Activation Dread',
  perfectionism: 'Perfectionism',
  delayed_reward: 'Delayed Reward',
  other: 'Mixed',
};

export function PrismDiagnosisBadge({ diagnosis }: { diagnosis: Diagnosis }) {
  const blockerText = diagnosis.blockerLabel || BLOCKER_NAMES[diagnosis.blockerType] || diagnosis.blockerType;
  const blockerPct = Math.round((diagnosis.blockerProbability || 0) * 100);
  const shrinkPct = Math.round((diagnosis.shrinkProbability || 0) * 100);
  const frictionOutOf4 = Number(diagnosis.frictionScore || 0).toFixed(1);

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-3.5">
      <div className="mb-2 flex items-center justify-between text-[10px] font-medium tracking-widest text-zinc-500 uppercase">
        <span>Sarvam Prism Diagnosis</span>
        <span className="font-mono text-zinc-400">Friction {frictionOutOf4}/4</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950">
          <span>{blockerText}</span>
          <span className="font-mono text-[10px] opacity-70">{blockerPct}%</span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300">
          <span>{diagnosis.shouldShrink ? 'Shrink task' : 'Full session'}</span>
          <span className="font-mono text-[10px] text-zinc-500">{shrinkPct}%</span>
        </span>

        <span className="inline-flex items-center rounded-full border border-zinc-800 px-2.5 py-1 font-mono text-[10px] tracking-wider text-zinc-400 uppercase">
          {diagnosis.mode}
        </span>
      </div>

      {/* Subtle friction meter */}
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-zinc-100 transition-all duration-500"
          style={{ width: `${Math.min(100, Math.max(8, (diagnosis.frictionScore / 4) * 100))}%` }}
        />
      </div>
    </div>
  );
}
