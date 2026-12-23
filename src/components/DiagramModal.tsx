import { useState } from 'react';
import { X, BookOpen } from 'lucide-react';
import { FIG_MAP } from '../data/figMap';

interface DiagramModalProps {
  figNums: number[];
  initialFig?: number;
  title: string;
  onClose: () => void;
}

export function DiagramModal({ figNums, initialFig, title, onClose }: DiagramModalProps) {
  const available = figNums.filter((n) => Boolean(FIG_MAP[n]));
  const [activeFig, setActiveFig] = useState<number>(
    initialFig && FIG_MAP[initialFig] ? initialFig : available[0] ?? 1
  );
  const [failed, setFailed] = useState(false);

  const src = FIG_MAP[activeFig];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#221B15]/60 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Original 1921 diagram for ${title}`}
    >
      <div
        className="w-full max-w-lg bg-[#FCF9F2] border border-[#DDD2BE] rounded-md shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#DDD2BE]">
          <div className="min-w-0">
            <p className="font-display text-xl font-semibold text-[#221B15] truncate">
              Original 1921 Plate — Fig. {activeFig}
            </p>
            <p className="text-xs text-[#625445] truncate">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded text-[#625445] hover:text-[#221B15] hover:bg-[#ECE3D2] transition-colors cursor-pointer shrink-0"
            aria-label="Close diagram"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-[#F5EFE3] flex flex-col items-center">
          {src && !failed ? (
            <img
              src={src}
              alt={`Scanned diagram Figure ${activeFig} from Capablanca's Chess Fundamentals`}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full max-w-[360px] h-auto rounded-[2px] border border-[#DDD2BE] bg-white shadow-sm mix-blend-multiply"
            />
          ) : (
            <div className="w-full max-w-[340px] aspect-square rounded border border-[#DDD2BE] bg-[#ECE3D2] flex flex-col items-center justify-center text-[#625445] p-6 text-center">
              <BookOpen className="w-8 h-8 mb-2 opacity-60" />
              <p className="text-sm font-medium">Scanned plate Fig. {activeFig} unavailable</p>
              <p className="text-xs mt-1">Use the interactive board to study this position.</p>
            </div>
          )}

          {available.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4">
              {available.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    setFailed(false);
                    setActiveFig(num);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-notation transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    num === activeFig
                      ? 'bg-[#7B2D26] text-[#FCF9F2]'
                      : 'bg-[#FCF9F2] border border-[#DDD2BE] text-[#625445] hover:text-[#221B15]'
                  }`}
                >
                  Fig. {num}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
