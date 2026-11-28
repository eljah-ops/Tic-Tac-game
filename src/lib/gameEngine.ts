export type SymbolMark = 'X' | 'O';
export type CellValue = SymbolMark | null;
export type BoardState = [
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
];

export type GameMode = 'ai' | 'pvp';
export type AiDifficulty = 'unbeatable' | 'tactical' | 'casual' | 'none';
export type GameStatus = 'waiting' | 'active' | 'finished' | 'archived';
export type GameWinner = 'NONE' | 'X' | 'O' | 'DRAW';

export interface GameDoc {
  id: string;
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  joinCode: string;
  hostUid: string;
  playerXUid: string;
  playerXName: string;
  playerOUid: string;
  playerOName: string;
  participantUids: string[];
  status: GameStatus;
  currentTurn: SymbolMark;
  winner: GameWinner;
  nextSeq: number;
  activeTurnCount: number;
  createdAt?: { seconds: number; nanoseconds: number } | null;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface GameEventDoc {
  id: string;
  seq: number;
  type: 'MOVE' | 'ROLLBACK';
  actorUid: string;
  actorName: string;
  actorType: 'human' | 'ai';
  symbol: SymbolMark;
  cellIndex: number;
  targetTurn: number;
  participantUids: string[];
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface TurnSnapshot {
  turnNumber: number;
  board: BoardState;
  nextTurn: SymbolMark;
  winner: GameWinner;
  winningLine: number[] | null;
  lastMoveCell: number | null;
  lastMoveSymbol: SymbolMark | null;
  actorName: string;
  seq: number;
}

export const CELL_COORDS = ['A1', 'B1', 'C1', 'A2', 'B2', 'C2', 'A3', 'B3', 'C3'] as const;

export const WIN_LINES: readonly [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createEmptyBoard(): BoardState {
  return [null, null, null, null, null, null, null, null, null];
}

export function evaluateBoard(board: BoardState): {
  winner: GameWinner;
  winningLine: number[] | null;
} {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return {
        winner: board[a] as SymbolMark,
        winningLine: [a, b, c],
      };
    }
  }
  const isFull = board.every((cell) => cell !== null);
  return {
    winner: isFull ? 'DRAW' : 'NONE',
    winningLine: null,
  };
}

/**
 * Reconstructs the current game state and full turn history strictly by replaying
 * the append-only Firestore event documents (MOVE and ROLLBACK events).
 */
export function replayEvents(events: GameEventDoc[]): {
  current: TurnSnapshot;
  snapshots: TurnSnapshot[];
} {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);

  const initial: TurnSnapshot = {
    turnNumber: 0,
    board: createEmptyBoard(),
    nextTurn: 'X',
    winner: 'NONE',
    winningLine: null,
    lastMoveCell: null,
    lastMoveSymbol: null,
    actorName: 'Match Start',
    seq: 0,
  };

  let stack: TurnSnapshot[] = [initial];

  for (const evt of sorted) {
    if (evt.type === 'MOVE') {
      const head = stack[stack.length - 1];
      if (
        head.winner === 'NONE' &&
        evt.cellIndex >= 0 &&
        evt.cellIndex <= 8 &&
        head.board[evt.cellIndex] === null
      ) {
        const nextBoard = [...head.board] as BoardState;
        nextBoard[evt.cellIndex] = evt.symbol;
        const { winner, winningLine } = evaluateBoard(nextBoard);
        const nextTurn: SymbolMark = evt.symbol === 'X' ? 'O' : 'X';
        stack.push({
          turnNumber: stack.length,
          board: nextBoard,
          nextTurn,
          winner,
          winningLine,
          lastMoveCell: evt.cellIndex,
          lastMoveSymbol: evt.symbol,
          actorName: evt.actorName,
          seq: evt.seq,
        });
      }
    } else if (evt.type === 'ROLLBACK') {
      if (evt.targetTurn >= 0 && evt.targetTurn < stack.length) {
        stack = stack.slice(0, evt.targetTurn + 1);
      }
    }
  }

  return {
    current: stack[stack.length - 1],
    snapshots: stack,
  };
}

/**
 * Pure Minimax algorithm with alpha-beta pruning & depth scoring.
 * Never calls any external LLM or API.
 */
function minimax(
  board: BoardState,
  depth: number,
  isMaximizing: boolean,
  aiSymbol: SymbolMark,
  humanSymbol: SymbolMark,
  alpha: number,
  beta: number,
  maxDepth: number
): number {
  const { winner } = evaluateBoard(board);
  if (winner === aiSymbol) return 10 - depth;
  if (winner === humanSymbol) return depth - 10;
  if (winner === 'DRAW' || depth >= maxDepth) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = aiSymbol;
        const score = minimax(board, depth + 1, false, aiSymbol, humanSymbol, alpha, beta, maxDepth);
        board[i] = null;
        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = humanSymbol;
        const score = minimax(board, depth + 1, true, aiSymbol, humanSymbol, alpha, beta, maxDepth);
        board[i] = null;
        if (score < best) best = score;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
    }
    return best;
  }
}

export function computeAiMove(
  board: BoardState,
  aiSymbol: SymbolMark,
  difficulty: AiDifficulty
): number {
  const emptyCells: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) emptyCells.push(i);
  }
  if (emptyCells.length === 0) return -1;

  const humanSymbol: SymbolMark = aiSymbol === 'X' ? 'O' : 'X';

  // Casual mode: take immediate win if obvious, otherwise 55% random
  if (difficulty === 'casual') {
    for (const idx of emptyCells) {
      const test = [...board] as BoardState;
      test[idx] = aiSymbol;
      if (evaluateBoard(test).winner === aiSymbol) return idx;
    }
    if (Math.random() < 0.6) {
      return emptyCells[Math.floor(Math.random() * emptyCells.length)];
    }
  }

  // Opening optimization on empty board for instant response
  if (emptyCells.length === 9 && difficulty === 'unbeatable') {
    const openings = [0, 2, 4, 6, 8];
    return openings[Math.floor(Math.random() * openings.length)];
  }

  const maxDepth = difficulty === 'tactical' ? 2 : 9;
  const working = [...board] as BoardState;

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of emptyCells) {
    working[idx] = aiSymbol;
    const score = minimax(working, 0, false, aiSymbol, humanSymbol, -Infinity, Infinity, maxDepth);
    working[idx] = null;

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  // Tactical mode occasionally plays second-best if not fatal
  if (difficulty === 'tactical' && emptyCells.length > 3 && Math.random() < 0.2) {
    return emptyCells[Math.floor(Math.random() * emptyCells.length)];
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

export type TimestampLike =
  | { seconds: number; nanoseconds: number; toMillis?: () => number }
  | Date
  | null
  | undefined;

export function timestampToMs(ts: TimestampLike): number | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') {
    return ts.seconds * 1000 + Math.round((ts.nanoseconds ?? 0) / 1_000_000);
  }
  return null;
}

export function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  const clamped = Math.max(0, ms);
  if (clamped < 60_000) {
    const seconds = clamped / 1000;
    return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`;
  }
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const remSeconds = totalSeconds % 60;
  if (minutes < 60) {
    return `${minutes}m ${String(remSeconds).padStart(2, '0')}s`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${String(remMinutes).padStart(2, '0')}m`;
}

export interface TurnTimingEntry {
  turnNumber: number;
  seq: number;
  symbol: SymbolMark;
  cellIndex: number;
  actorName: string;
  actorType: 'human' | 'ai';
  durationMs: number | null;
}

export interface MatchTimingStats {
  turnEntries: TurnTimingEntry[];
  averageMoveMs: number | null;
  averageXMs: number | null;
  averageOMs: number | null;
  fastestMoveMs: number | null;
  slowestMoveMs: number | null;
  totalDurationMs: number | null;
  totalEventsCount: number;
}

export function computeMatchTimingStats(
  game: GameDoc,
  events: GameEventDoc[],
  snapshots: TurnSnapshot[],
  nowMs: number = Date.now()
): MatchTimingStats {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  const gameCreatedMs = timestampToMs(game.createdAt);

  // Map each event seq to the elapsed time since the previous timeline event (or match creation)
  const durationBySeq = new Map<number, number | null>();
  const actorTypeBySeq = new Map<number, 'human' | 'ai'>();
  let prevMs: number | null = gameCreatedMs;

  for (const evt of sorted) {
    actorTypeBySeq.set(evt.seq, evt.actorType);
    const currMs = timestampToMs(evt.createdAt);
    if (currMs !== null && prevMs !== null) {
      durationBySeq.set(evt.seq, Math.max(0, currMs - prevMs));
    } else if (currMs !== null && evt.seq === 1) {
      durationBySeq.set(evt.seq, 0);
    } else {
      durationBySeq.set(evt.seq, null);
    }
    if (currMs !== null) {
      prevMs = currMs;
    }
  }

  // Build per-turn entries for active turns in the reconstructed board
  const turnEntries: TurnTimingEntry[] = snapshots.slice(1).map((snap) => ({
    turnNumber: snap.turnNumber,
    seq: snap.seq,
    symbol: snap.lastMoveSymbol ?? 'X',
    cellIndex: snap.lastMoveCell ?? 0,
    actorName: snap.actorName,
    actorType: actorTypeBySeq.get(snap.seq) ?? 'human',
    durationMs: durationBySeq.get(snap.seq) ?? null,
  }));

  const validDurations = turnEntries
    .map((t) => t.durationMs)
    .filter((d): d is number => d !== null);

  const xDurations = turnEntries
    .filter((t) => t.symbol === 'X' && t.durationMs !== null)
    .map((t) => t.durationMs as number);

  const oDurations = turnEntries
    .filter((t) => t.symbol === 'O' && t.durationMs !== null)
    .map((t) => t.durationMs as number);

  const avg = (arr: number[]): number | null =>
    arr.length > 0 ? arr.reduce((sum, v) => sum + v, 0) / arr.length : null;

  const firstEventMs = sorted.length > 0 ? timestampToMs(sorted[0].createdAt) : null;
  const lastEventMs = sorted.length > 0 ? timestampToMs(sorted[sorted.length - 1].createdAt) : null;
  const startMs = gameCreatedMs ?? firstEventMs;

  let totalDurationMs: number | null = null;
  if (startMs !== null) {
    if (game.status === 'finished') {
      const endMs = lastEventMs ?? timestampToMs(game.updatedAt) ?? startMs;
      totalDurationMs = Math.max(0, endMs - startMs);
    } else if (game.status === 'active') {
      totalDurationMs = Math.max(0, nowMs - startMs);
    } else {
      totalDurationMs = 0;
    }
  }

  return {
    turnEntries,
    averageMoveMs: avg(validDurations),
    averageXMs: avg(xDurations),
    averageOMs: avg(oDurations),
    fastestMoveMs: validDurations.length > 0 ? Math.min(...validDurations) : null,
    slowestMoveMs: validDurations.length > 0 ? Math.max(...validDurations) : null,
    totalDurationMs,
    totalEventsCount: sorted.length,
  };
}
