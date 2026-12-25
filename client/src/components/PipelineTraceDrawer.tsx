import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Diagnosis, PipelineTraceItem } from '../types';

interface PipelineTraceDrawerProps {
  open: boolean;
  onClose: () => void;
  diagnosis: Diagnosis;
  trace: PipelineTraceItem[];
  totalCostInr: number;
}

export function PipelineTraceDrawer({
  open,
  onClose,
  diagnosis,
  trace,
  totalCostInr,
}: PipelineTraceDrawerProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl bg-[#141414] p-6">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-[15px] font-medium text-[#F4F4F5]">How this ran</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#8E8E93] transition hover:bg-[#1D1D1D] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pb-5">
          <div className="rounded-xl bg-[#1D1D1D] p-3">
            <p className="text-[13px] text-[#8E8E93]">Blocker</p>
            <p className="mt-0.5 text-[15px] font-medium text-[#F4F4F5]">
              {diagnosis.blockerType.replace(/_/g, ' ')}{' '}
              <span className="font-mono text-[13px] text-[#8E8E93]">
                {Math.round(diagnosis.blockerProbability * 100)}%
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#1D1D1D] p-3">
            <p className="text-[13px] text-[#8E8E93]">Mode</p>
            <p className="mt-0.5 text-[15px] font-medium text-[#F4F4F5]">
              {diagnosis.mode}{' '}
              <span className="font-mono text-[13px] text-[#8E8E93]">
                {Math.round(diagnosis.modeProbability * 100)}%
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#1D1D1D] p-3">
            <p className="text-[13px] text-[#8E8E93]">Shrink</p>
            <p className="mt-0.5 text-[15px] font-medium text-[#F4F4F5]">
              {diagnosis.shouldShrink ? 'Yes' : 'No'}{' '}
              <span className="font-mono text-[13px] text-[#8E8E93]">
                {Math.round(diagnosis.shrinkProbability * 100)}%
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#1D1D1D] p-3">
            <p className="text-[13px] text-[#8E8E93]">Total cost</p>
            <p className="mt-0.5 font-mono text-[15px] text-[#F4F4F5]">
              Rs {totalCostInr.toFixed(4)}
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#222222]">
          {trace.map((item, idx) => (
            <div key={`${item.service}-${idx}`} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[15px] font-normal text-[#F4F4F5]">{item.service}</p>
                <p className="text-[13px] text-[#8E8E93]">{item.step}</p>
              </div>
              <div className="shrink-0 text-right font-mono text-[13px]">
                <p className="text-[#F4F4F5]">{item.latencyMs}ms</p>
                <p className="text-[#8E8E93]">Rs {item.estimatedCostInr.toFixed(4)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
