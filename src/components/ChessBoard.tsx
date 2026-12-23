import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';
import type { BoardArrow } from '../types/chess';
import { ChessPiece } from './ChessPieces';

interface ChessBoardProps {
  fen: string;
  orientation: 'w' | 'b';
  showCoordinates: boolean;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: PieceSymbol) => boolean;
  disabledHint?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

interface UserHighlight {
  square: Square;
  color: string;
}

interface UserArrow {
  from: Square;
  to: Square;
  color: string;
}

function getDrawingColor(e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }): string {
  if (e.shiftKey) return '#8E2E28'; // crimson
  if (e.altKey) return '#2D8A4E'; // emerald
  if (e.ctrlKey || e.metaKey) return '#2B628A'; // slate blue
  return '#C97A1A'; // warm amber (distinct from Stockfish pine green)
}

function squareFromPoint(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  orientation: 'w' | 'b'
): Square | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const relX = (clientX - rect.left) / rect.width;
  const relY = (clientY - rect.top) / rect.height;
  if (relX < 0 || relX >= 1 || relY < 0 || relY >= 1) return null;
  const col = Math.floor(relX * 8);
  const row = Math.floor(relY * 8);
  const fileIdx = orientation === 'w' ? col : 7 - col;
  const rankIdx = orientation === 'w' ? row : 7 - row;
  return `${FILES[fileIdx]}${RANKS[rankIdx]}` as Square;
}

function squareCenter(square: string, orientation: 'w' | 'b'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: (col + 0.5) * 100, y: (row + 0.5) * 100 };
}

function buildArrowPath(from: string, to: string, orientation: 'w' | 'b'): string | null {
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;

  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  const shaftHalfW = 9;
  const headHalfW = 24;
  const headLen = Math.min(34, dist * 0.42);
  const startPad = 18;
  const tipPad = 12;

  const sx = start.x + ux * startPad;
  const sy = start.y + uy * startPad;
  const tx = end.x - ux * tipPad;
  const ty = end.y - uy * tipPad;
  const nx = tx - ux * headLen;
  const ny = ty - uy * headLen;

  return [
    `M ${(sx + px * shaftHalfW).toFixed(1)} ${(sy + py * shaftHalfW).toFixed(1)}`,
    `L ${(nx + px * shaftHalfW).toFixed(1)} ${(ny + py * shaftHalfW).toFixed(1)}`,
    `L ${(nx + px * headHalfW).toFixed(1)} ${(ny + py * headHalfW).toFixed(1)}`,
    `L ${tx.toFixed(1)} ${ty.toFixed(1)}`,
    `L ${(nx - px * headHalfW).toFixed(1)} ${(ny - py * headHalfW).toFixed(1)}`,
    `L ${(nx - px * shaftHalfW).toFixed(1)} ${(ny - py * shaftHalfW).toFixed(1)}`,
    `L ${(sx - px * shaftHalfW).toFixed(1)} ${(sy - py * shaftHalfW).toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function ChessBoard({
  fen,
  orientation,
  showCoordinates,
  lastMove,
  arrows = [],
  interactive = true,
  onMove,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [hoverSquare, setHoverSquare] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [userArrows, setUserArrows] = useState<UserArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<UserHighlight[]>([]);
  const [arrowDraft, setArrowDraft] = useState<UserArrow | null>(null);
  const arrowDraftRef = useRef<UserArrow | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const clearDrawings = useCallback(() => {
    setUserArrows([]);
    setUserHighlights([]);
    arrowDraftRef.current = null;
    setArrowDraft(null);
  }, []);

  // Clear drawn arrows/highlights when the board position changes
  useEffect(() => {
    clearDrawings();
  }, [fen, clearDrawings]);

  // Track active right-click arrow drag across the window
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const draft = arrowDraftRef.current;
      if (!draft || !boardRef.current) return;
      const sq = squareFromPoint(e.clientX, e.clientY, boardRef.current.getBoundingClientRect(), orientation);
      if (sq && sq !== draft.to) {
        const updated: UserArrow = { ...draft, to: sq, color: getDrawingColor(e) };
        arrowDraftRef.current = updated;
        setArrowDraft(updated);
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 2) return;
      const draft = arrowDraftRef.current;
      if (!draft) return;
      arrowDraftRef.current = null;
      setArrowDraft(null);

      if (!boardRef.current) return;
      const endSq = squareFromPoint(e.clientX, e.clientY, boardRef.current.getBoundingClientRect(), orientation);
      if (!endSq) return;

      const color = getDrawingColor(e);
      if (endSq === draft.from) {
        setUserHighlights((prev) => {
          const existing = prev.find((h) => h.square === endSq);
          if (existing && existing.color === color) {
            return prev.filter((h) => h.square !== endSq);
          }
          return [...prev.filter((h) => h.square !== endSq), { square: endSq, color }];
        });
      } else {
        setUserArrows((prev) => {
          const existing = prev.find((a) => a.from === draft.from && a.to === endSq);
          if (existing && existing.color === color) {
            return prev.filter((a) => !(a.from === draft.from && a.to === endSq));
          }
          return [
            ...prev.filter((a) => !(a.from === draft.from && a.to === endSq)),
            { from: draft.from, to: endSq, color },
          ];
        });
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [orientation]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const inCheckSquare = useMemo<string | null>(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [chess]);

  const legalTargets = useMemo<Set<string>>(() => {
    if (!selectedSquare && !dragFrom) return new Set();
    const src = selectedSquare ?? dragFrom;
    if (!src) return new Set();
    try {
      const moves = chess.moves({ square: src, verbose: true });
      return new Set(moves.map((m) => m.to));
    } catch {
      return new Set();
    }
  }, [chess, selectedSquare, dragFrom]);

  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const tryExecuteMove = (from: Square, to: Square) => {
    if (!interactive || !onMove || from === to) return;
    const piece = chess.get(from);
    if (!piece) return;

    const moves = chess.moves({ square: from, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return;

    const needsPromo = matching.some((m) => Boolean(m.promotion));
    if (needsPromo) {
      setPromotionPending({ from, to, color: piece.color });
      setSelectedSquare(null);
      setDragFrom(null);
      return;
    }

    onMove(from, to);
    setSelectedSquare(null);
    setDragFrom(null);
  };

  const handleSquareClick = (sq: Square) => {
    if (userArrows.length > 0 || userHighlights.length > 0) {
      clearDrawings();
    }
    if (!interactive) return;
    if (promotionPending) {
      setPromotionPending(null);
      return;
    }
    const piece = chess.get(sq);
    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        tryExecuteMove(selectedSquare, sq);
        return;
      }
    }
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (sq: Square, e: React.DragEvent) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq);
    if (!piece || piece.color !== chess.turn()) {
      e.preventDefault();
      return;
    }
    clearDrawings();
    setDragFrom(sq);
    setSelectedSquare(sq);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sq);
  };

  const handleDrop = (sq: Square, e: React.DragEvent) => {
    e.preventDefault();
    const from = (dragFrom ?? e.dataTransfer.getData('text/plain')) as Square;
    setHoverSquare(null);
    if (from && legalTargets.has(sq)) {
      tryExecuteMove(from, sq);
    }
    setDragFrom(null);
  };

  const handleBoardMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 2 && boardRef.current) {
      e.preventDefault();
      const sq = squareFromPoint(e.clientX, e.clientY, boardRef.current.getBoundingClientRect(), orientation);
      if (!sq) return;
      const draft: UserArrow = { from: sq, to: sq, color: getDrawingColor(e) };
      arrowDraftRef.current = draft;
      setArrowDraft(draft);
    } else if (e.button === 0 && (userArrows.length > 0 || userHighlights.length > 0) && !interactive) {
      clearDrawings();
    }
  };

  const hasOverlays =
    arrows.length > 0 || userArrows.length > 0 || userHighlights.length > 0 || arrowDraft !== null;

  return (
    <div
      className="relative select-none w-full aspect-square rounded-[4px] overflow-hidden border border-[#6b492f]/40 shadow-[0_8px_28px_rgba(34,27,21,0.14)] bg-[#6b492f]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={boardRef}
        onMouseDown={handleBoardMouseDown}
        className="grid grid-cols-8 grid-rows-8 w-full h-full"
        role="grid"
        aria-label="Interactive chessboard"
      >
        {orderedRanks.map((rank, rowIdx) =>
          orderedFiles.map((file, colIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileNum = FILES.indexOf(file);
            const rankNum = parseInt(rank, 10);
            const isLight = (fileNum + rankNum) % 2 === 1;
            const piece = chess.get(sq);
            const isSelected = selectedSquare === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isLegal = legalTargets.has(sq);
            const isCheck = inCheckSquare === sq;
            const isHover = hoverSquare === sq && isLegal;

            // Classic walnut and maple tones with crisp non-muddy highlights
            let bgClass = isLight ? 'bg-[#EAD8BA]' : 'bg-[#8A6242]';
            if (isSelected) {
              bgClass = isLight ? 'bg-[#DEC07E]' : 'bg-[#B1863D]';
            } else if (isLast) {
              bgClass = isLight ? 'bg-[#E6D096]' : 'bg-[#9F7B45]';
            }

            const coordColor = isLight ? 'text-[#6B492F]/80' : 'text-[#F5EFE3]/80';

            return (
              <div
                key={sq}
                role="gridcell"
                aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => {
                  if (interactive && dragFrom) {
                    e.preventDefault();
                    if (hoverSquare !== sq) setHoverSquare(sq);
                  }
                }}
                onDragLeave={() => {
                  if (hoverSquare === sq) setHoverSquare(null);
                }}
                onDrop={(e) => handleDrop(sq, e)}
                className={`relative flex items-center justify-center transition-colors duration-100 ${bgClass} ${
                  interactive ? 'cursor-pointer' : 'cursor-default'
                } ${isHover ? 'ring-2 ring-inset ring-[#7B2D26]/80' : ''}`}
              >
                {/* Check crimson halo */}
                {isCheck && (
                  <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(166,38,38,0.85)_0%,rgba(123,45,38,0.35)_58%,transparent_80%)] pointer-events-none" />
                )}

                {/* Legal move marker */}
                {isLegal && !piece && (
                  <div className="w-[26%] h-[26%] rounded-full bg-[#221B15]/25 pointer-events-none" />
                )}
                {isLegal && piece && (
                  <div className="absolute inset-[6%] rounded-full border-[3.5px] border-[#221B15]/30 pointer-events-none" />
                )}

                {/* Algebraic coordinates */}
                {showCoordinates && colIdx === 0 && (
                  <span
                    className={`absolute top-[3px] left-[4px] font-notation text-[10px] leading-none font-semibold pointer-events-none ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rowIdx === 7 && (
                  <span
                    className={`absolute bottom-[2px] right-[4px] font-notation text-[10px] leading-none font-semibold pointer-events-none ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    draggable={interactive && piece.color === chess.turn()}
                    onDragStart={(e) => handleDragStart(sq, e)}
                    onDragEnd={() => {
                      setDragFrom(null);
                      setHoverSquare(null);
                    }}
                    className={`relative z-10 w-[86%] h-[86%] transition-transform duration-150 ${
                      interactive && piece.color === chess.turn()
                        ? 'hover:scale-[1.05] active:scale-[0.98]'
                        : ''
                    } ${dragFrom === sq ? 'opacity-40' : 'opacity-100'}`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Arrow & Highlight Layer (Stockfish best moves, hints, and right-click annotations) */}
      {hasOverlays && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          {/* User right-click square highlight rings */}
          {userHighlights.map((h) => {
            const c = squareCenter(h.square, orientation);
            return (
              <circle
                key={`hl-${h.square}`}
                cx={c.x}
                cy={c.y}
                r={43}
                fill="none"
                stroke={h.color}
                strokeWidth={7}
                strokeOpacity={0.82}
              />
            );
          })}

          {/* Active right-click ring preview when pressing on a square before dragging */}
          {arrowDraft && arrowDraft.from === arrowDraft.to && (() => {
            const c = squareCenter(arrowDraft.from, orientation);
            return (
              <circle
                cx={c.x}
                cy={c.y}
                r={43}
                fill="none"
                stroke={arrowDraft.color}
                strokeWidth={7}
                strokeOpacity={0.62}
              />
            );
          })()}

          {/* Engine & hint arrows */}
          {arrows.map((arrow, i) => {
            const d = buildArrowPath(arrow.from, arrow.to, orientation);
            if (!d) return null;
            return (
              <path
                key={`eng-${arrow.from}-${arrow.to}-${i}`}
                d={d}
                fill={arrow.color}
                fillOpacity={arrow.opacity ?? 0.8}
              />
            );
          })}

          {/* User right-click arrows */}
          {userArrows.map((arrow) => {
            const d = buildArrowPath(arrow.from, arrow.to, orientation);
            if (!d) return null;
            return (
              <path
                key={`usr-${arrow.from}-${arrow.to}`}
                d={d}
                fill={arrow.color}
                fillOpacity={0.84}
              />
            );
          })}

          {/* Live right-click drag arrow preview */}
          {arrowDraft && arrowDraft.from !== arrowDraft.to && (() => {
            const d = buildArrowPath(arrowDraft.from, arrowDraft.to, orientation);
            if (!d) return null;
            return <path d={d} fill={arrowDraft.color} fillOpacity={0.68} />;
          })()}
        </svg>
      )}

      {/* Inline Pawn Promotion Picker */}
      {promotionPending && (
        <div className="absolute inset-0 z-30 bg-[#221B15]/45 flex items-center justify-center p-4">
          <div className="bg-[#FCF9F2] border border-[#DDD2BE] rounded-md shadow-xl p-4 text-center">
            <p className="font-display text-lg font-semibold text-[#221B15] mb-3">
              Promote pawn to
            </p>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    onMove?.(promotionPending.from, promotionPending.to, p);
                    setPromotionPending(null);
                  }}
                  className="w-14 h-14 p-1.5 rounded border border-[#DDD2BE] bg-[#F5EFE3] hover:bg-[#EAD8BA] hover:border-[#8A6242] transition-colors cursor-pointer"
                  aria-label={`Promote to ${p}`}
                >
                  <ChessPiece type={p} color={promotionPending.color} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPromotionPending(null)}
              className="mt-3 text-xs text-[#625445] hover:text-[#221B15] underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
