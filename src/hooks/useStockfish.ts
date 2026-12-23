import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { EngineLine, EngineStatus, EngineStrength } from '../types/chess';

const STRENGTH_TO_SKILL: Record<EngineStrength, { skill: number; movetime: number }> = {
  club: { skill: 5, movetime: 450 },
  strong: { skill: 11, movetime: 700 },
  master: { skill: 16, movetime: 1000 },
  full: { skill: 20, movetime: 1300 },
};

function uciLineToSan(fen: string, pvUci: string[]): string[] {
  try {
    const chess = new Chess(fen);
    const sans: string[] = [];
    for (const uci of pvUci) {
      if (uci.length < 4) break;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const moved = chess.move({ from, to, promotion });
      if (!moved) break;
      sans.push(moved.san);
    }
    return sans;
  } catch {
    return [];
  }
}

export function formatEvalScore(scoreCp: number | null, mate: number | null): string {
  if (mate !== null) {
    if (mate === 0) return 'M0';
    return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  }
  if (scoreCp === null) return '0.0';
  const val = scoreCp / 100;
  if (Math.abs(val) < 0.05) return '0.0';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

export function evalToWhiteBarPercent(scoreCp: number | null, mate: number | null): number {
  if (mate !== null) {
    if (mate === 0) return Object.is(mate, -0) ? 3 : 97;
    return mate > 0 ? 97 : 3;
  }
  if (scoreCp === null) return 50;
  // Smooth logistic curve mapping centipawns to 5%..95%
  const clamped = Math.max(-1200, Math.min(1200, scoreCp));
  const pct = 50 + 45 * Math.tanh(clamped / 400);
  return Math.max(4, Math.min(96, pct));
}

export function useStockfish() {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef(false);
  const currentFenRef = useRef<string>('');
  const lastAnalyzedKeyRef = useRef<string>('');
  const bestMoveCallbackRef = useRef<((uci: string) => void) | null>(null);
  const linesRef = useRef<Map<number, EngineLine>>(new Map());
  const isAnalyzingRef = useRef(false);
  const pendingBestMovesRef = useRef(0);
  const pendingModeRef = useRef<'none' | 'analyze' | 'play'>('none');

  const [status, setStatus] = useState<EngineStatus>('initializing');
  const [isReady, setIsReady] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [depth, setDepth] = useState<number>(0);

  useEffect(() => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../workers/stockfish.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start chess engine');
      return;
    }

    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
      if (raw.startsWith('__ENGINE_ERROR__:')) {
        setStatus('error');
        setErrorMessage(raw.replace('__ENGINE_ERROR__:', '').trim());
        return;
      }

      if (raw === 'uciok') {
        worker?.postMessage('setoption name MultiPV value 3');
        worker?.postMessage('isready');
        return;
      }

      if (raw === 'readyok') {
        readyRef.current = true;
        setIsReady(true);
        setStatus('ready');
        return;
      }

      if (raw.startsWith('info ') && raw.includes(' pv ') && isAnalyzingRef.current) {
        // Ignore info lines from aborted searches still draining before their bestmove
        if (pendingBestMovesRef.current > 1) return;
        // Ignore aspiration-window upper/lower bound spikes that make the eval bar jump
        if (raw.includes(' upperbound') || raw.includes(' lowerbound')) return;

        const depthMatch = raw.match(/\bdepth (\d+)/);
        const multipvMatch = raw.match(/\bmultipv (\d+)/);
        const cpMatch = raw.match(/\bscore cp (-?\d+)/);
        const mateMatch = raw.match(/\bscore mate (-?\d+)/);
        const pvMatch = raw.match(/\bpv (.+)$/);
        if (!pvMatch) return;

        const d = depthMatch ? parseInt(depthMatch[1], 10) : 0;
        const mpv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
        const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 8);
        const fen = currentFenRef.current;
        if (!fen) return;

        // Stockfish reports score relative to side to move; normalize to White's perspective
        const sideToMove = fen.split(' ')[1] === 'b' ? -1 : 1;
        const scoreCp = cpMatch ? parseInt(cpMatch[1], 10) * sideToMove : null;
        const mate = mateMatch ? parseInt(mateMatch[1], 10) * sideToMove : null;

        const pvSan = uciLineToSan(fen, pvUci);
        if (pvSan.length === 0) return;

        const line: EngineLine = { multipv: mpv, scoreCp, mate, depth: d, pvUci, pvSan };
        linesRef.current.set(mpv, line);
        const sorted = Array.from(linesRef.current.values()).sort((a, b) => a.multipv - b.multipv);
        setDepth((prev) => Math.max(prev, d));
        setLines(sorted);
        return;
      }

      if (raw.startsWith('bestmove ')) {
        pendingBestMovesRef.current = Math.max(0, pendingBestMovesRef.current - 1);
        // If another search was queued after this aborted one, ignore this stale bestmove
        if (pendingBestMovesRef.current > 0) return;

        const parts = raw.split(/\s+/);
        const bestUci = parts[1];
        if (pendingModeRef.current === 'play' && bestMoveCallbackRef.current) {
          const cb = bestMoveCallbackRef.current;
          bestMoveCallbackRef.current = null;
          pendingModeRef.current = 'none';
          setStatus('ready');
          if (bestUci && bestUci !== '(none)') {
            cb(bestUci);
          }
        } else if (pendingModeRef.current === 'analyze') {
          isAnalyzingRef.current = false;
          pendingModeRef.current = 'none';
          setStatus('ready');
        }
      }
    };

    worker.onerror = (err) => {
      setStatus('error');
      setErrorMessage(err.message || 'Engine worker encountered an error');
    };

    worker.postMessage('uci');

    return () => {
      worker?.terminate();
      workerRef.current = null;
      readyRef.current = false;
    };
  }, []);

  const stop = useCallback(() => {
    isAnalyzingRef.current = false;
    bestMoveCallbackRef.current = null;
    pendingModeRef.current = 'none';
    lastAnalyzedKeyRef.current = '';
    if (workerRef.current && readyRef.current) {
      workerRef.current.postMessage('stop');
      setStatus('ready');
    }
  }, []);

  const analyze = useCallback((fen: string, targetDepth = 12) => {
    if (!workerRef.current || !readyRef.current) return;
    const key = `${fen}|${targetDepth}`;
    if (lastAnalyzedKeyRef.current === key) return;

    // Skip terminal positions cleanly
    try {
      const check = new Chess(fen);
      if (check.isGameOver()) {
        stop();
        lastAnalyzedKeyRef.current = key;
        setLines([]);
        setDepth(0);
        if (check.isCheckmate()) {
          const whiteMated = check.turn() === 'w';
          setLines([
            {
              multipv: 1,
              scoreCp: null,
              mate: whiteMated ? -0 : 0,
              depth: 0,
              pvUci: [],
              pvSan: [whiteMated ? 'Checkmate (0–1)' : 'Checkmate (1–0)'],
            },
          ]);
        }
        return;
      }
    } catch {
      return;
    }

    lastAnalyzedKeyRef.current = key;
    currentFenRef.current = fen;
    linesRef.current.clear();
    isAnalyzingRef.current = true;
    bestMoveCallbackRef.current = null;
    pendingModeRef.current = 'analyze';
    setDepth(0);
    setStatus('thinking');

    if (pendingBestMovesRef.current > 0) {
      workerRef.current.postMessage('stop');
    }
    pendingBestMovesRef.current += 1;
    workerRef.current.postMessage('setoption name MultiPV value 3');
    workerRef.current.postMessage('setoption name Skill Level value 20');
    workerRef.current.postMessage(`position fen ${fen}`);
    workerRef.current.postMessage(`go depth ${targetDepth}`);
  }, [stop]);

  const requestBestMove = useCallback(
    (fen: string, strength: EngineStrength, onMove: (uci: string) => void) => {
      if (!workerRef.current || !readyRef.current) return;
      const cfg = STRENGTH_TO_SKILL[strength];
      lastAnalyzedKeyRef.current = '';
      currentFenRef.current = fen;
      isAnalyzingRef.current = false;
      bestMoveCallbackRef.current = onMove;
      pendingModeRef.current = 'play';
      setStatus('thinking');

      if (pendingBestMovesRef.current > 0) {
        workerRef.current.postMessage('stop');
      }
      pendingBestMovesRef.current += 1;
      workerRef.current.postMessage('setoption name MultiPV value 1');
      workerRef.current.postMessage(`setoption name Skill Level value ${cfg.skill}`);
      workerRef.current.postMessage(`position fen ${fen}`);
      workerRef.current.postMessage(`go movetime ${cfg.movetime}`);
    },
    []
  );

  return {
    status,
    isReady,
    errorMessage,
    lines,
    depth,
    analyze,
    requestBestMove,
    stop,
  };
}
