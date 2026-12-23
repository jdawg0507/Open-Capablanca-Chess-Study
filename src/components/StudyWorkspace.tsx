import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  FlipVertical2,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BoardArrow,
  EngineStrength,
  LessonEntry,
  UserPreferences,
  UserProgress,
  WorkspaceMode,
} from '../types/chess';
import { getAdjacentLessons, getChapterMeta } from '../data/curriculum';
import { formatEvalScore, useStockfish } from '../hooks/useStockfish';
import {
  playCaptureSound,
  playCheckSound,
  playErrorSound,
  playMoveSound,
  playSuccessSound,
} from '../utils/sound';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { DiagramModal } from './DiagramModal';

interface StudyWorkspaceProps {
  lesson: LessonEntry;
  initialMode: WorkspaceMode;
  initialPly: number;
  progress: UserProgress;
  onBackToLibrary: () => void;
  onOpenLesson: (lesson: LessonEntry, mode?: WorkspaceMode, ply?: number) => void;
  onUpdateLastVisited: (lessonId: string, ply: number) => void;
  onToggleComplete: (lessonId: string) => void;
  onToggleBookmark: (lessonId: string, ply: number, label: string) => void;
  onRecordQuizResult: (lessonId: string, ply: number, solved: boolean, usedHint: boolean) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
}

interface BranchMove {
  san: string;
  fen: string;
  from: string;
  to: string;
}

const STRENGTH_OPTIONS: { id: EngineStrength; label: string }[] = [
  { id: 'club', label: 'Club' },
  { id: 'strong', label: 'Strong' },
  { id: 'master', label: 'Master' },
  { id: 'full', label: 'Full' },
];

export function StudyWorkspace({
  lesson,
  initialMode,
  initialPly,
  progress,
  onBackToLibrary,
  onOpenLesson,
  onUpdateLastVisited,
  onToggleComplete,
  onToggleBookmark,
  onRecordQuizResult,
  onUpdatePreferences,
}: StudyWorkspaceProps) {
  const { preferences } = progress;
  const stockfish = useStockfish();

  const [mode, setMode] = useState<WorkspaceMode>(initialMode);
  const [ply, setPly] = useState<number>(Math.max(0, Math.min(initialPly, lesson.moves.length)));
  const [orientation, setOrientation] = useState<'w' | 'b'>(lesson.orientation);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [showDiagram, setShowDiagram] = useState(false);
  const [diagramInitialFig, setDiagramInitialFig] = useState<number | undefined>(lesson.diagramFig);
  const [showExcerpt, setShowExcerpt] = useState(false);

  // Exploratory branch (when user plays an off-book move in Study mode)
  const [branchMoves, setBranchMoves] = useState<BranchMove[]>([]);
  const [branchBasePly, setBranchBasePly] = useState<number>(0);

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizHintLevel, setQuizHintLevel] = useState<0 | 1 | 2>(0);
  const [quizFeedback, setQuizFeedback] = useState<{
    kind: 'idle' | 'correct' | 'wrong' | 'revealed';
    message: string;
    playedSan?: string;
  }>({ kind: 'idle', message: '' });

  // Play vs Stockfish state
  const [engineFen, setEngineFen] = useState<string>(lesson.startingFen);
  const [engineHistory, setEngineHistory] = useState<{ san: string; fen: string; from: string; to: string }[]>([]);
  const [engineBaseFen, setEngineBaseFen] = useState<string>(lesson.startingFen);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>(lesson.orientation);
  const [engineActive, setEngineActive] = useState<boolean>(false);
  const [engineThinking, setEngineThinking] = useState<boolean>(false);
  const [engineGameResult, setEngineGameResult] = useState<string | null>(null);

  const moveSheetRef = useRef<HTMLDivElement>(null);
  const engineReplyTimerRef = useRef<number | null>(null);

  const isCompleted = progress.completedIds.includes(lesson.id);
  const bookmarked = progress.bookmarks.some((b) => b.lessonId === lesson.id && b.ply === ply);
  const adjacent = useMemo(() => getAdjacentLessons(lesson.id), [lesson.id]);
  const chapterMeta = lesson.part === 1 ? getChapterMeta(lesson.chapterNumber) : undefined;

  // Reset local workspace state when switching lessons
  useEffect(() => {
    const safePly = Math.max(0, Math.min(initialPly, lesson.moves.length));
    setMode(initialMode);
    setPly(safePly);
    setOrientation(lesson.orientation);
    setAutoPlaying(false);
    setBranchMoves([]);
    setQuizIndex(0);
    setQuizHintLevel(0);
    setQuizFeedback({ kind: 'idle', message: '' });
    setEngineActive(false);
    setEngineGameResult(null);
    setEngineHistory([]);
    setEngineThinking(false);
    setShowExcerpt(false);
    setDiagramInitialFig(lesson.diagramFig);
    if (engineReplyTimerRef.current) {
      window.clearTimeout(engineReplyTimerRef.current);
      engineReplyTimerRef.current = null;
    }
    const baseFen = safePly === 0 ? lesson.startingFen : lesson.moves[safePly - 1]?.fen ?? lesson.startingFen;
    setEngineBaseFen(baseFen);
    setEngineFen(baseFen);
    setPlayerColor(new Chess(baseFen).turn());
  }, [lesson.id, initialMode, initialPly]);

  // Persist last visited lesson & ply
  useEffect(() => {
    onUpdateLastVisited(lesson.id, ply);
  }, [lesson.id, ply]);

  // Derive active mainline FEN
  const mainlineFen = useMemo(() => {
    if (ply === 0) return lesson.startingFen;
    return lesson.moves[ply - 1]?.fen ?? lesson.startingFen;
  }, [lesson, ply]);

  const activeCheckpoint = lesson.quizCheckpoints[quizIndex] ?? null;

  const quizFen = useMemo(() => {
    if (!activeCheckpoint) return lesson.startingFen;
    if (activeCheckpoint.ply === 0) return lesson.startingFen;
    return lesson.moves[activeCheckpoint.ply - 1]?.fen ?? lesson.startingFen;
  }, [activeCheckpoint, lesson]);

  const displayFen = useMemo(() => {
    if (mode === 'engine') return engineFen;
    if (mode === 'quiz') {
      if (quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') {
        const move = activeCheckpoint ? lesson.moves[activeCheckpoint.ply] : undefined;
        return move?.fen ?? quizFen;
      }
      return quizFen;
    }
    if (branchMoves.length > 0) {
      return branchMoves[branchMoves.length - 1].fen;
    }
    return mainlineFen;
  }, [mode, engineFen, quizFen, quizFeedback.kind, activeCheckpoint, lesson.moves, branchMoves, mainlineFen]);

  const lastMove = useMemo<{ from: string; to: string } | null>(() => {
    if (mode === 'engine') {
      const m = engineHistory[engineHistory.length - 1];
      return m ? { from: m.from, to: m.to } : null;
    }
    if (mode === 'quiz') {
      if ((quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') && activeCheckpoint) {
        const m = lesson.moves[activeCheckpoint.ply];
        return m ? { from: m.from, to: m.to } : null;
      }
      if (activeCheckpoint && activeCheckpoint.ply > 0) {
        const prev = lesson.moves[activeCheckpoint.ply - 1];
        return prev ? { from: prev.from, to: prev.to } : null;
      }
      return null;
    }
    if (branchMoves.length > 0) {
      const m = branchMoves[branchMoves.length - 1];
      return { from: m.from, to: m.to };
    }
    if (ply === 0) return null;
    const m = lesson.moves[ply - 1];
    return m ? { from: m.from, to: m.to } : null;
  }, [mode, engineHistory, quizFeedback.kind, activeCheckpoint, lesson.moves, branchMoves, ply]);

  // Trigger Stockfish analysis smoothly once per position in Study mode
  useEffect(() => {
    if (mode === 'study' && preferences.analysisEnabled && stockfish.isReady) {
      stockfish.analyze(displayFen, preferences.engineDepth);
    } else if (mode === 'quiz' && quizFeedback.kind === 'idle') {
      stockfish.stop();
    }
  }, [displayFen, mode, preferences.analysisEnabled, preferences.engineDepth, stockfish.isReady, quizFeedback.kind, stockfish.analyze, stockfish.stop]);

  // Auto-replay timer in Study mode
  useEffect(() => {
    if (!autoPlaying || mode !== 'study') return;
    if (ply >= lesson.moves.length) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextMove = lesson.moves[ply];
      if (nextMove) {
        if (nextMove.san.includes('+') || nextMove.san.includes('#')) {
          playCheckSound(preferences.soundEnabled);
        } else if (nextMove.san.includes('x')) {
          playCaptureSound(preferences.soundEnabled);
        } else {
          playMoveSound(preferences.soundEnabled);
        }
      }
      setBranchMoves([]);
      setPly((p) => Math.min(lesson.moves.length, p + 1));
    }, 1350);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, mode, ply, lesson.moves, preferences.soundEnabled]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (showDiagram) {
        if (e.key === 'Escape') setShowDiagram(false);
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
        return;
      }
      if (mode !== 'study') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlaying(false);
        if (branchMoves.length > 0) setBranchMoves((b) => b.slice(0, -1));
        else setPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlaying(false);
        if (branchMoves.length > 0) return;
        setPly((p) => {
          const next = Math.min(lesson.moves.length, p + 1);
          if (next > p) {
            const mv = lesson.moves[next - 1];
            if (mv?.san.includes('+') || mv?.san.includes('#')) playCheckSound(preferences.soundEnabled);
            else if (mv?.san.includes('x')) playCaptureSound(preferences.soundEnabled);
            else playMoveSound(preferences.soundEnabled);
          }
          return next;
        });
      } else if (e.key === 'Home') {
        e.preventDefault();
        setAutoPlaying(false);
        setBranchMoves([]);
        setPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setAutoPlaying(false);
        setBranchMoves([]);
        setPly(lesson.moves.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, showDiagram, branchMoves.length, lesson.moves, preferences.soundEnabled]);

  // Keep active move visible in move list
  useEffect(() => {
    if (mode !== 'study') return;
    const activeEl = moveSheetRef.current?.querySelector(`[data-ply="${ply}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [ply, mode]);

  // Compute SVG arrows
  const arrows = useMemo<BoardArrow[]>(() => {
    if (mode === 'quiz' && activeCheckpoint) {
      if (quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') {
        const mv = lesson.moves[activeCheckpoint.ply];
        return mv ? [{ from: mv.from, to: mv.to, color: '#2F5D50', opacity: 0.85 }] : [];
      }
      if (quizHintLevel >= 2) {
        const mv = lesson.moves[activeCheckpoint.ply];
        return mv ? [{ from: mv.from, to: mv.to, color: '#A67C2E', opacity: 0.85 }] : [];
      }
      return [];
    }
    if (mode === 'study' && preferences.analysisEnabled && preferences.showEngineArrows && stockfish.lines.length > 0) {
      const top = stockfish.lines[0];
      const uci = top?.pvUci[0];
      if (uci && uci.length >= 4) {
        return [
          {
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            color: '#2F5D50',
            opacity: 0.78,
          },
        ];
      }
    }
    return [];
  }, [mode, activeCheckpoint, quizFeedback.kind, quizHintLevel, lesson.moves, preferences.analysisEnabled, preferences.showEngineArrows, stockfish.lines]);

  // Trigger Stockfish sparring move
  const triggerEngineReply = useCallback(
    (fen: string) => {
      if (stockfish.status === 'error' || stockfish.status === 'initializing') return;
      const check = new Chess(fen);
      if (check.isGameOver()) return;
      setEngineThinking(true);
      engineReplyTimerRef.current = window.setTimeout(() => {
        stockfish.requestBestMove(fen, preferences.engineStrength, (uci) => {
          setEngineThinking(false);
          try {
            const game = new Chess(fen);
            const move = game.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci.length > 4 ? (uci[4] as PieceSymbol) : undefined,
            });
            if (!move) return;
            if (move.san.includes('+') || move.san.includes('#')) playCheckSound(preferences.soundEnabled);
            else if (move.captured) playCaptureSound(preferences.soundEnabled);
            else playMoveSound(preferences.soundEnabled);
            setEngineFen(game.fen());
            setEngineHistory((prev) => [...prev, { san: move.san, fen: game.fen(), from: move.from, to: move.to }]);
            if (game.isCheckmate()) {
              setEngineGameResult(
                game.turn() === 'w' ? 'Checkmate — Black wins' : 'Checkmate — White wins'
              );
              playSuccessSound(preferences.soundEnabled);
            } else if (game.isDraw()) {
              setEngineGameResult(
                game.isStalemate() ? 'Draw by stalemate' : 'Draw'
              );
            }
          } catch {
            setEngineThinking(false);
          }
        });
      }, 280);
    },
    [stockfish, preferences.engineStrength, preferences.soundEnabled]
  );

  const startEngineGame = (fromCurrentPos: boolean, side: 'w' | 'b') => {
    if (engineReplyTimerRef.current) {
      window.clearTimeout(engineReplyTimerRef.current);
      engineReplyTimerRef.current = null;
    }
    const baseFen = fromCurrentPos ? mainlineFen : lesson.startingFen;
    setEngineBaseFen(baseFen);
    setEngineFen(baseFen);
    setEngineHistory([]);
    setPlayerColor(side);
    setOrientation(side);
    setEngineGameResult(null);
    setEngineActive(true);
    setEngineThinking(false);
    const turn = new Chess(baseFen).turn();
    if (turn !== side) {
      triggerEngineReply(baseFen);
    }
  };

  const handleEngineUndo = () => {
    if (engineReplyTimerRef.current) {
      window.clearTimeout(engineReplyTimerRef.current);
      engineReplyTimerRef.current = null;
    }
    stockfish.stop();
    setEngineThinking(false);
    setEngineGameResult(null);
    setEngineHistory((prev) => {
      if (prev.length === 0) return prev;
      // Pop engine reply + player move if possible
      const lastTurn = new Chess(prev[prev.length - 1].fen).turn();
      const popCount = lastTurn === playerColor && prev.length >= 2 ? 2 : 1;
      const next = prev.slice(0, prev.length - popCount);
      const nextFen = next.length > 0 ? next[next.length - 1].fen : engineBaseFen;
      setEngineFen(nextFen);
      return next;
    });
  };

  const handleBoardMove = (from: string, to: string, promotion?: PieceSymbol): boolean => {
    try {
      const chess = new Chess(displayFen);
      const move = chess.move({ from, to, promotion });
      if (!move) return false;

      const sound = () => {
        if (move.san.includes('+') || move.san.includes('#')) playCheckSound(preferences.soundEnabled);
        else if (move.captured) playCaptureSound(preferences.soundEnabled);
        else playMoveSound(preferences.soundEnabled);
      };

      if (mode === 'study') {
        setAutoPlaying(false);
        // If playing the exact mainline move, advance the mainline!
        if (branchMoves.length === 0 && lesson.moves[ply]?.san === move.san) {
          sound();
          setPly((p) => p + 1);
          return true;
        }
        // Otherwise create/extend exploratory variation branch
        sound();
        if (branchMoves.length === 0) {
          setBranchBasePly(ply);
        }
        setBranchMoves((prev) => [...prev, { san: move.san, fen: chess.fen(), from: move.from, to: move.to }]);
        return true;
      }

      if (mode === 'quiz' && activeCheckpoint) {
        if (quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') return false;
        const accepted = activeCheckpoint.acceptedMoves.includes(move.san);
        if (accepted) {
          playSuccessSound(preferences.soundEnabled);
          setQuizFeedback({
            kind: 'correct',
            message: 'Exact book move! Well played.',
            playedSan: move.san,
          });
          onRecordQuizResult(lesson.id, activeCheckpoint.ply, true, quizHintLevel > 0);
        } else {
          playErrorSound(preferences.soundEnabled);
          setQuizFeedback({
            kind: 'wrong',
            message: `You played ${move.san} — not Capablanca’s move here. Try again or use a hint.`,
            playedSan: move.san,
          });
          onRecordQuizResult(lesson.id, activeCheckpoint.ply, false, quizHintLevel > 0);
        }
        return true;
      }

      if (mode === 'engine' && engineActive && !engineGameResult) {
        const currentTurn = new Chess(engineFen).turn();
        if (currentTurn !== playerColor || engineThinking) return false;
        sound();
        setEngineFen(chess.fen());
        setEngineHistory((prev) => [...prev, { san: move.san, fen: chess.fen(), from: move.from, to: move.to }]);
        if (chess.isCheckmate()) {
          setEngineGameResult(chess.turn() === 'w' ? 'Checkmate — Black wins' : 'Checkmate — White wins');
          playSuccessSound(preferences.soundEnabled);
          return true;
        }
        if (chess.isDraw()) {
          setEngineGameResult(chess.isStalemate() ? 'Draw by stalemate' : 'Draw');
          return true;
        }
        triggerEngineReply(chess.fen());
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handlePreviewEngineLine = (pvSan: string[]) => {
    if (pvSan.length === 0) return;
    setAutoPlaying(false);
    const startChess = new Chess(displayFen);
    const added: BranchMove[] = [];
    for (const san of pvSan.slice(0, 4)) {
      try {
        const mv = startChess.move(san);
        if (!mv) break;
        added.push({ san: mv.san, fen: startChess.fen(), from: mv.from, to: mv.to });
      } catch {
        break;
      }
    }
    if (added.length === 0) return;
    playMoveSound(preferences.soundEnabled);
    if (branchMoves.length === 0) setBranchBasePly(ply);
    setBranchMoves((prev) => [...prev, ...added]);
  };

  // Current active move annotation
  const activeMove = ply > 0 ? lesson.moves[ply - 1] : null;
  const activeTurnLabel = useMemo(() => {
    try {
      const c = new Chess(displayFen);
      if (c.isCheckmate()) return `Checkmate · ${c.turn() === 'w' ? 'Black' : 'White'} wins`;
      if (c.isStalemate()) return 'Stalemate';
      if (c.isDraw()) return 'Draw';
      return `${c.turn() === 'w' ? 'White' : 'Black'} to move${c.inCheck() ? ' · Check' : ''}`;
    } catch {
      return '';
    }
  }, [displayFen]);

  const topLine = stockfish.lines[0];
  const boardInteractive =
    mode === 'study' ||
    (mode === 'quiz' && quizFeedback.kind !== 'correct' && quizFeedback.kind !== 'revealed') ||
    (mode === 'engine' && engineActive && !engineThinking && !engineGameResult);

  const availableFigs = lesson.allFigs && lesson.allFigs.length > 0 ? lesson.allFigs : lesson.diagramFig ? [lesson.diagramFig] : [];

  const switchMode = (nextMode: WorkspaceMode) => {
    setAutoPlaying(false);
    setMode(nextMode);
    if (nextMode === 'quiz') {
      setQuizHintLevel(0);
      setQuizFeedback({ kind: 'idle', message: '' });
      if (activeCheckpoint) {
        const turn = new Chess(quizFen).turn();
        setOrientation(turn);
      }
    } else if (nextMode === 'engine' && !engineActive) {
      const turn = new Chess(mainlineFen).turn();
      setEngineBaseFen(mainlineFen);
      setEngineFen(mainlineFen);
      setPlayerColor(turn);
      setOrientation(turn);
    }
  };

  // Group mainline moves into pairs [moveNumber, whiteMove, blackMove]
  const movePairs = useMemo(() => {
    const pairs: { moveNo: number; whiteIdx: number; blackIdx: number | null }[] = [];
    for (let i = 0; i < lesson.moves.length; i += 2) {
      pairs.push({
        moveNo: Math.floor(i / 2) + 1,
        whiteIdx: i,
        blackIdx: i + 1 < lesson.moves.length ? i + 1 : null,
      });
    }
    return pairs;
  }, [lesson.moves]);

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
      {/* Breadcrumb & lesson header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#DDD2BE]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#625445] mb-1">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1 hover:text-[#7B2D26] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Library
            </button>
            <span aria-hidden="true">·</span>
            <span>
              {lesson.part === 1
                ? `${chapterMeta?.roman ?? 'Part I'}: ${chapterMeta?.title ?? ''}`
                : `Part II · ${lesson.event ?? 'Illustrative Game'}`}
            </span>
            {lesson.result && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-notation font-semibold text-[#221B15]">{lesson.result}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#221B15] leading-tight">
            {lesson.title}
            {lesson.part === 2 && (
              <span className="text-lg sm:text-xl font-normal text-[#625445] ml-2">
                ({lesson.white} – {lesson.black})
              </span>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onToggleBookmark(
                lesson.id,
                ply,
                ply === 0 ? 'Starting position' : `After move ${Math.ceil(ply / 2)} (${activeMove?.san ?? ''})`
              )
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bookmarked
                ? 'border-[#A67C2E] bg-[#F3E7CC] text-[#6B492F]'
                : 'border-[#DDD2BE] bg-[#FCF9F2] text-[#625445] hover:text-[#221B15]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={bookmarked ? 'currentColor' : 'none'} />
            {bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            type="button"
            onClick={() => onToggleComplete(lesson.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isCompleted
                ? 'border-[#2F5D50] bg-[#2F5D50] text-[#FCF9F2]'
                : 'border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:border-[#2F5D50]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {isCompleted ? 'Completed' : 'Mark Complete'}
          </button>
        </div>
      </div>

      {/* Two-zone Interactive Study Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT STAGE: Chessboard + Eval Bar + Transport Bar */}
        <section className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[600px] flex flex-col gap-3">
            {/* Turn strip */}
            <div className="flex items-center justify-between text-xs text-[#625445] px-0.5">
              <span className="font-medium text-[#221B15]">{activeTurnLabel}</span>
              <span className="font-notation">
                {mode === 'study' && branchMoves.length > 0
                  ? `Exploring variation (+${branchMoves.length})`
                  : mode === 'study'
                  ? `Ply ${ply} / ${lesson.moves.length}`
                  : mode === 'quiz'
                  ? `Quiz ${quizIndex + 1} / ${lesson.quizCheckpoints.length}`
                  : engineActive
                  ? engineThinking
                    ? 'Stockfish thinking...'
                    : `Playing as ${playerColor === 'w' ? 'White' : 'Black'}`
                  : 'Sparring ready'}
              </span>
            </div>

            {/* Board + Vertical Eval Bar */}
            <div className="flex items-stretch gap-2.5 w-full">
              {mode !== 'quiz' && (
                <EvalBar
                  scoreCp={topLine?.scoreCp ?? null}
                  mate={topLine?.mate ?? null}
                  orientation={orientation}
                  active={preferences.analysisEnabled && stockfish.lines.length > 0}
                />
              )}
              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={displayFen}
                  orientation={orientation}
                  showCoordinates={preferences.showCoordinates}
                  lastMove={lastMove}
                  arrows={arrows}
                  interactive={boardInteractive}
                  onMove={handleBoardMove}
                />
              </div>
            </div>

            {/* Transport & Board Utility Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={mode !== 'study' || (ply === 0 && branchMoves.length === 0)}
                  onClick={() => {
                    setAutoPlaying(false);
                    setBranchMoves([]);
                    setPly(0);
                  }}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:bg-[#ECE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Go to start"
                  title="Start (Home)"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={mode !== 'study' || (ply === 0 && branchMoves.length === 0)}
                  onClick={() => {
                    setAutoPlaying(false);
                    if (branchMoves.length > 0) setBranchMoves((b) => b.slice(0, -1));
                    else setPly((p) => Math.max(0, p - 1));
                  }}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:bg-[#ECE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Previous move"
                  title="Previous move (←)"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={mode !== 'study' || ply >= lesson.moves.length}
                  onClick={() => {
                    setBranchMoves([]);
                    setAutoPlaying((a) => !a);
                  }}
                  className={`px-3 py-2 rounded-[4px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                    autoPlaying
                      ? 'bg-[#7B2D26] border-[#7B2D26] text-[#FCF9F2]'
                      : 'border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:bg-[#ECE3D2]'
                  }`}
                  aria-label={autoPlaying ? 'Pause replay' : 'Auto-play moves'}
                >
                  {autoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{autoPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  disabled={mode !== 'study' || ply >= lesson.moves.length || branchMoves.length > 0}
                  onClick={() => {
                    setAutoPlaying(false);
                    const mv = lesson.moves[ply];
                    if (mv) {
                      if (mv.san.includes('+') || mv.san.includes('#')) playCheckSound(preferences.soundEnabled);
                      else if (mv.san.includes('x')) playCaptureSound(preferences.soundEnabled);
                      else playMoveSound(preferences.soundEnabled);
                    }
                    setPly((p) => Math.min(lesson.moves.length, p + 1));
                  }}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:bg-[#ECE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Next move"
                  title="Next move (→)"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={mode !== 'study' || ply >= lesson.moves.length}
                  onClick={() => {
                    setAutoPlaying(false);
                    setBranchMoves([]);
                    setPly(lesson.moves.length);
                  }}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#221B15] hover:bg-[#ECE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Go to end"
                  title="End (End)"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#625445] hover:text-[#221B15] hover:bg-[#ECE3D2] cursor-pointer"
                  aria-label="Flip board"
                  title="Flip board (F)"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePreferences({ soundEnabled: !preferences.soundEnabled })}
                  className="p-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-[#625445] hover:text-[#221B15] hover:bg-[#ECE3D2] cursor-pointer"
                  aria-label={preferences.soundEnabled ? 'Mute sound' : 'Enable sound'}
                  title={preferences.soundEnabled ? 'Mute audio' : 'Unmute audio'}
                >
                  {preferences.soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
                {availableFigs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const fig = activeMove?.figNums?.[0] ?? lesson.diagramFig ?? availableFigs[0];
                      setDiagramInitialFig(fig);
                      setShowDiagram(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] text-xs font-medium text-[#221B15] hover:border-[#8A6242] cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#7B2D26]" />
                    <span>1921 Plate</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COMPANION: Mode Switcher + Study / Quiz / Engine Decks */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          {/* Segmented Mode Control */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#ECE3D2] rounded-[4px]">
            {(
              [
                { id: 'study', label: 'Study' },
                { id: 'quiz', label: 'Move Quiz' },
                { id: 'engine', label: 'Play Engine' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`py-2 px-2 text-xs sm:text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                  mode === tab.id
                    ? 'bg-[#FCF9F2] text-[#221B15] shadow-sm'
                    : 'text-[#625445] hover:text-[#221B15]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* MODE 1: GUIDED STUDY */}
          {mode === 'study' && (
            <div className="space-y-4">
              {/* Variation branch banner */}
              {branchMoves.length > 0 && (
                <div className="p-3 bg-[#F3E7CC] border border-[#C9B07B] rounded-[4px] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#6B492F]">
                      Exploring sideline variation
                    </p>
                    <p className="font-notation text-xs text-[#221B15] truncate mt-0.5">
                      {branchMoves.map((m) => m.san).join(' ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBranchMoves([]);
                      setPly(branchBasePly);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium bg-[#FCF9F2] border border-[#C9B07B] rounded-[3px] text-[#221B15] hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Return to book
                  </button>
                </div>
              )}

              {/* Capablanca Annotation Card */}
              <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs text-[#625445]">
                    {activeMove
                      ? `Move ${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '...'} ${activeMove.san}${activeMove.nag ?? ''}`
                      : 'Position Introduction'}
                  </p>
                  {activeMove?.desc && (
                    <span className="font-notation text-[11px] text-[#8C7D6B]">
                      1921: {activeMove.desc}
                    </span>
                  )}
                </div>

                <p className="text-[15px] leading-[1.68] text-[#221B15] whitespace-pre-line">
                  {activeMove?.annotation
                    ? activeMove.annotation
                    : ply === 0
                    ? lesson.intro
                    : 'Step forward or play any move on the board to explore this position with Stockfish.'}
                </p>

                {activeMove?.figNums && activeMove.figNums.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDiagramInitialFig(activeMove.figNums![0]);
                      setShowDiagram(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7B2D26] hover:underline cursor-pointer pt-1"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Inspect original plate (Fig. {activeMove.figNums[0]})
                  </button>
                )}

                {lesson.bookExcerpt && lesson.bookExcerpt.length > 0 && (
                  <div className="pt-2 border-t border-[#ECE3D2]">
                    <button
                      type="button"
                      onClick={() => setShowExcerpt((s) => !s)}
                      className="text-xs font-medium text-[#625445] hover:text-[#221B15] underline underline-offset-4 cursor-pointer"
                    >
                      {showExcerpt ? 'Hide original chapter text' : 'Read original 1921 chapter text'}
                    </button>
                    {showExcerpt && (
                      <div className="mt-3 max-h-52 overflow-y-auto pr-2 space-y-2.5 text-[14px] leading-[1.65] text-[#4C4035]">
                        {lesson.bookExcerpt.map((para, idx) => (
                          <p key={idx}>{para}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Stockfish 19 Multi-PV Analysis Panel */}
              <div className="p-4 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="w-4 h-4 text-[#2F5D50] shrink-0" />
                    <span className="text-sm font-semibold text-[#221B15] whitespace-nowrap">
                      Stockfish 19
                    </span>
                    {preferences.analysisEnabled && stockfish.depth > 0 && (
                      <span className="font-notation text-[11px] text-[#625445]">
                        Depth {stockfish.depth}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({ showEngineArrows: !preferences.showEngineArrows })
                      }
                      className={`text-xs cursor-pointer transition-colors ${
                        preferences.showEngineArrows ? 'text-[#2F5D50] font-medium' : 'text-[#625445]'
                      }`}
                    >
                      {preferences.showEngineArrows ? 'Arrows on' : 'Arrows off'}
                    </button>
                    <span className="text-[#DDD2BE]">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !preferences.analysisEnabled;
                        onUpdatePreferences({ analysisEnabled: next });
                        if (!next) stockfish.stop();
                      }}
                      className="text-xs font-medium text-[#7B2D26] cursor-pointer"
                    >
                      {preferences.analysisEnabled ? 'Hide' : 'Enable'}
                    </button>
                  </div>
                </div>

                {preferences.analysisEnabled ? (
                  stockfish.status === 'error' ? (
                    <p className="text-xs text-[#7B2D26]">
                      Engine unavailable: {stockfish.errorMessage ?? 'failed to load worker.'}
                    </p>
                  ) : stockfish.status === 'initializing' ? (
                    <p className="text-xs text-[#625445]">Loading single-threaded engine…</p>
                  ) : stockfish.lines.length === 0 ? (
                    <p className="text-xs text-[#625445]">Calculating best continuations…</p>
                  ) : (
                    <div className="divide-y divide-[#ECE3D2]">
                      {stockfish.lines.map((line) => (
                        <button
                          key={line.multipv}
                          type="button"
                          onClick={() => handlePreviewEngineLine(line.pvSan)}
                          className="w-full py-2 text-left flex items-baseline gap-3 hover:bg-[#F5EFE3] px-1.5 rounded-[3px] transition-colors cursor-pointer"
                          title="Click to preview this continuation on the board"
                        >
                          <span className="font-notation text-xs font-semibold w-12 shrink-0 text-[#2F5D50]">
                            {formatEvalScore(line.scoreCp, line.mate)}
                          </span>
                          <span className="font-notation text-xs text-[#221B15] truncate">
                            {line.pvSan.slice(0, 6).join(' ')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )
                ) : (
                  <p className="text-xs text-[#625445]">
                    Analysis paused. Enable to inspect live evaluations and top continuations.
                  </p>
                )}
              </div>

              {/* Synced Move Sheet */}
              <div className="bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#ECE3D2] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#221B15]">Move Score</span>
                  <span className="text-[11px] text-[#625445]">
                    Tip: play any legal move to branch
                  </span>
                </div>
                <div
                  ref={moveSheetRef}
                  className="max-h-60 overflow-y-auto px-3 py-2 space-y-0.5 font-notation text-xs"
                >
                  {movePairs.map((pair) => {
                    const wm = lesson.moves[pair.whiteIdx];
                    const bm = pair.blackIdx !== null ? lesson.moves[pair.blackIdx] : null;
                    const wActive = branchMoves.length === 0 && ply === pair.whiteIdx + 1;
                    const bActive =
                      pair.blackIdx !== null && branchMoves.length === 0 && ply === pair.blackIdx + 1;
                    return (
                      <div key={pair.moveNo} className="grid grid-cols-[2.2rem_1fr_1fr] items-center gap-1">
                        <span className="text-[#8C7D6B] text-right pr-1">{pair.moveNo}.</span>
                        <button
                          type="button"
                          data-ply={pair.whiteIdx + 1}
                          onClick={() => {
                            setAutoPlaying(false);
                            setBranchMoves([]);
                            setPly(pair.whiteIdx + 1);
                          }}
                          className={`text-left px-2 py-1 rounded-[3px] transition-colors cursor-pointer ${
                            wActive
                              ? 'bg-[#7B2D26] text-[#FCF9F2] font-semibold'
                              : 'text-[#221B15] hover:bg-[#ECE3D2]'
                          }`}
                        >
                          {wm.san}
                          {wm.nag ?? ''}
                          {wm.annotation && !wActive && (
                            <span className="text-[#A67C2E] ml-1">•</span>
                          )}
                        </button>
                        {bm && pair.blackIdx !== null ? (
                          <button
                            type="button"
                            data-ply={pair.blackIdx + 1}
                            onClick={() => {
                              setAutoPlaying(false);
                              setBranchMoves([]);
                              setPly(pair.blackIdx! + 1);
                            }}
                            className={`text-left px-2 py-1 rounded-[3px] transition-colors cursor-pointer ${
                              bActive
                                ? 'bg-[#7B2D26] text-[#FCF9F2] font-semibold'
                                : 'text-[#221B15] hover:bg-[#ECE3D2]'
                            }`}
                          >
                            {bm.san}
                            {bm.nag ?? ''}
                            {bm.annotation && !bActive && (
                              <span className="text-[#A67C2E] ml-1">•</span>
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: INTERACTIVE MOVE QUIZ */}
          {mode === 'quiz' && (
            <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] space-y-5">
              {activeCheckpoint ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-notation text-[#625445]">
                      Checkpoint {quizIndex + 1} of {lesson.quizCheckpoints.length}
                    </span>
                    {progress.quizResults[`${lesson.id}:${activeCheckpoint.ply}`]?.solved && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2F5D50]">
                        <Check className="w-3.5 h-3.5" />
                        Solved
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#221B15] leading-snug">
                      Find the move
                    </h2>
                    <p className="mt-2 text-[15px] leading-relaxed text-[#4C4035]">
                      {activeCheckpoint.prompt}
                    </p>
                  </div>

                  {/* Progressive Hint Display */}
                  {quizHintLevel >= 1 && (
                    <div className="p-3 bg-[#F5EFE3] border border-[#DDD2BE] rounded-[4px] text-sm text-[#221B15] space-y-1">
                      <p>
                        <span className="font-semibold">Piece hint:</span> Look closely at your{' '}
                        <span className="font-semibold text-[#7B2D26]">{activeCheckpoint.pieceHint}</span>.
                      </p>
                      {quizHintLevel >= 2 && (
                        <p>
                          <span className="font-semibold">Square hint:</span> Try moving toward{' '}
                          <span className="font-notation font-semibold text-[#A67C2E]">
                            {activeCheckpoint.squareHint}
                          </span>
                          .
                        </p>
                      )}
                    </div>
                  )}

                  {/* Feedback */}
                  {quizFeedback.kind !== 'idle' && (
                    <div
                      className={`p-4 rounded-[4px] border text-sm leading-relaxed space-y-2 ${
                        quizFeedback.kind === 'correct'
                          ? 'bg-[#EEF4F1] border-[#2F5D50]/40 text-[#1F3F36]'
                          : quizFeedback.kind === 'revealed'
                          ? 'bg-[#F5EFE3] border-[#C9BCA4] text-[#221B15]'
                          : 'bg-[#FBF1EF] border-[#7B2D26]/35 text-[#5F211C]'
                      }`}
                    >
                      <p className="font-semibold">{quizFeedback.message}</p>
                      {(quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') && (
                        <p className="text-[14px] text-[#221B15]">{activeCheckpoint.explanation}</p>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#ECE3D2]">
                    {quizFeedback.kind !== 'correct' && quizFeedback.kind !== 'revealed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setQuizHintLevel((h) => (h < 2 ? ((h + 1) as 1 | 2) : 2))}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#C9BCA4] bg-[#FCF9F2] hover:bg-[#F5EFE3] text-xs font-medium text-[#221B15] cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5 text-[#A67C2E]" />
                          {quizHintLevel === 0 ? 'Show hint' : quizHintLevel === 1 ? 'Show target square' : 'Hint shown'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ans = activeCheckpoint.acceptedMoves[0];
                            setQuizFeedback({
                              kind: 'revealed',
                              message: `Book move: ${ans}`,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#DDD2BE] text-xs font-medium text-[#625445] hover:text-[#221B15] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Reveal answer
                        </button>
                      </>
                    )}

                    {(quizFeedback.kind === 'correct' || quizFeedback.kind === 'revealed') && (
                      <button
                        type="button"
                        onClick={() => {
                          setPly(Math.min(lesson.moves.length, activeCheckpoint.ply + 1));
                          setBranchMoves([]);
                          setMode('study');
                        }}
                        className="px-3.5 py-2 rounded-[4px] border border-[#C9BCA4] bg-[#FCF9F2] hover:bg-[#F5EFE3] text-xs font-medium text-[#221B15] cursor-pointer"
                      >
                        Analyze with Stockfish
                      </button>
                    )}

                    {lesson.quizCheckpoints.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx = (quizIndex + 1) % lesson.quizCheckpoints.length;
                          setQuizIndex(nextIdx);
                          setQuizHintLevel(0);
                          setQuizFeedback({ kind: 'idle', message: '' });
                          const nextCp = lesson.quizCheckpoints[nextIdx];
                          const fen =
                            nextCp.ply === 0
                              ? lesson.startingFen
                              : lesson.moves[nextCp.ply - 1]?.fen ?? lesson.startingFen;
                          setOrientation(new Chess(fen).turn());
                        }}
                        className="ml-auto px-4 py-2 rounded-[4px] bg-[#7B2D26] hover:bg-[#5F211C] text-[#FCF9F2] text-xs font-medium cursor-pointer"
                      >
                        Next checkpoint →
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-[#625445]">No quiz checkpoints defined for this entry.</p>
              )}
            </div>
          )}

          {/* MODE 3: PLAY VS STOCKFISH */}
          {mode === 'engine' && (
            <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#221B15]">
                  Spar vs. Stockfish 19
                </h2>
                <p className="text-sm text-[#625445] mt-1">
                  Test your understanding by playing out this position against the engine from either side.
                </p>
              </div>

              {/* Strength Selector */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#221B15]">Engine strength</p>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#ECE3D2] rounded-[4px]">
                  {STRENGTH_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ engineStrength: opt.id })}
                      className={`py-1.5 text-xs font-medium rounded-[3px] transition-colors cursor-pointer ${
                        preferences.engineStrength === opt.id
                          ? 'bg-[#FCF9F2] text-[#221B15] shadow-sm'
                          : 'text-[#625445] hover:text-[#221B15]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Side & Start Buttons */}
              {!engineActive ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => startEngineGame(true, 'w')}
                      className="py-2.5 px-3 rounded-[4px] bg-[#7B2D26] hover:bg-[#5F211C] text-[#FCF9F2] text-xs font-medium cursor-pointer"
                    >
                      Play White here
                    </button>
                    <button
                      type="button"
                      onClick={() => startEngineGame(true, 'b')}
                      className="py-2.5 px-3 rounded-[4px] border border-[#8A6242] bg-[#FCF9F2] hover:bg-[#ECE3D2] text-[#221B15] text-xs font-medium cursor-pointer"
                    >
                      Play Black here
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEngineGame(false, lesson.orientation)}
                    className="w-full py-2 text-xs text-[#625445] hover:text-[#221B15] underline cursor-pointer"
                  >
                    Start from opening position of this lesson
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {engineGameResult && (
                    <div className="p-4 rounded-[4px] bg-[#EEF4F1] border border-[#2F5D50]/40 text-sm text-[#1F3F36] space-y-2">
                      <p className="font-semibold">{engineGameResult}</p>
                      <button
                        type="button"
                        onClick={() => startEngineGame(true, playerColor)}
                        className="px-3.5 py-1.5 rounded-[3px] bg-[#2F5D50] text-[#FCF9F2] text-xs font-medium cursor-pointer"
                      >
                        Play again
                      </button>
                    </div>
                  )}

                  {/* Active sparring move history */}
                  <div className="p-3 bg-[#F5EFE3] border border-[#DDD2BE] rounded-[4px] max-h-40 overflow-y-auto">
                    {engineHistory.length === 0 ? (
                      <p className="text-xs text-[#625445]">
                        {engineThinking ? 'Stockfish is calculating its first move…' : 'Your move on the board to begin.'}
                      </p>
                    ) : (
                      <p className="font-notation text-xs leading-relaxed text-[#221B15]">
                        {engineHistory.map((m, i) => (
                          <span key={i} className="mr-2 inline-block">
                            {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
                            {m.san}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={engineHistory.length === 0}
                      onClick={handleEngineUndo}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] hover:bg-[#ECE3D2] text-xs font-medium text-[#221B15] disabled:opacity-40 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                    <button
                      type="button"
                      onClick={() => startEngineGame(true, playerColor)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#DDD2BE] bg-[#FCF9F2] hover:bg-[#ECE3D2] text-xs font-medium text-[#221B15] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stockfish.stop();
                        setEngineActive(false);
                        setEngineThinking(false);
                        setEngineGameResult(null);
                      }}
                      className="ml-auto text-xs text-[#625445] hover:text-[#7B2D26] underline cursor-pointer"
                    >
                      Exit sparring
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Previous / Next Lesson Footer Strip */}
      <footer className="pt-6 mt-4 border-t border-[#DDD2BE] flex items-center justify-between gap-4">
        {adjacent.prev ? (
          <button
            type="button"
            onClick={() => onOpenLesson(adjacent.prev!, 'study', 0)}
            className="inline-flex items-center gap-2 text-sm text-[#625445] hover:text-[#221B15] transition-colors text-left cursor-pointer min-w-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">{adjacent.prev.title}</span>
          </button>
        ) : (
          <span />
        )}

        {adjacent.next ? (
          <button
            type="button"
            onClick={() => onOpenLesson(adjacent.next!, 'study', 0)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#7B2D26] hover:text-[#5F211C] transition-colors text-right cursor-pointer min-w-0"
          >
            <span className="truncate">{adjacent.next.title}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        ) : (
          <span />
        )}
      </footer>

      {showDiagram && availableFigs.length > 0 && (
        <DiagramModal
          figNums={availableFigs}
          initialFig={diagramInitialFig}
          title={lesson.title}
          onClose={() => setShowDiagram(false)}
        />
      )}
    </main>
  );
}
