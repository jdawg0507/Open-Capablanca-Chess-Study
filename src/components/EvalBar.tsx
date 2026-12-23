import { evalToWhiteBarPercent, formatEvalScore } from '../hooks/useStockfish';

interface EvalBarProps {
  scoreCp: number | null;
  mate: number | null;
  orientation: 'w' | 'b';
  active: boolean;
}

export function EvalBar({ scoreCp, mate, orientation, active }: EvalBarProps) {
  const whitePct = active ? evalToWhiteBarPercent(scoreCp, mate) : 50;
  const label = active ? formatEvalScore(scoreCp, mate) : '—';
  const whiteOnBottom = orientation === 'w';
  const whiteLeads = mate !== null ? (mate === 0 ? !Object.is(mate, -0) : mate > 0) : (scoreCp ?? 0) >= 0;

  return (
    <div
      className="relative w-7 sm:w-8 shrink-0 rounded-[4px] overflow-hidden border border-[#6b492f]/35 bg-[#2A2018] flex flex-col"
      aria-label={`Stockfish evaluation ${label}`}
      title={`Engine evaluation: ${label}`}
    >
      {/* White portion */}
      <div
        className="w-full bg-[#F7F1E3] transition-[height] duration-300 ease-out"
        style={{
          height: `${whiteOnBottom ? 100 - whitePct : whitePct}%`,
          backgroundColor: whiteOnBottom ? '#2A2018' : '#F7F1E3',
        }}
      />
      <div
        className="w-full transition-[height] duration-300 ease-out flex-1"
        style={{
          backgroundColor: whiteOnBottom ? '#F7F1E3' : '#2A2018',
        }}
      />

      {/* Midline marker */}
      <div className="absolute left-0 right-0 top-1/2 h-px bg-[#8A6242]/45 pointer-events-none" />

      {/* Evaluation numeric badge */}
      <span
        className={`absolute left-0 right-0 text-center font-notation text-[9px] font-semibold leading-none pointer-events-none ${
          whiteLeads === whiteOnBottom
            ? 'bottom-1.5 text-[#221B15]'
            : 'top-1.5 text-[#F5EFE3]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
