import { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import {
  CELL_COORDS,
  computeMatchTimingStats,
  formatDurationMs,
  type GameDoc,
  type GameEventDoc,
  type TurnSnapshot,
} from '../lib/gameEngine';

interface MatchStatsOverlayProps {
  open: boolean;
  onClose: () => void;
  game: GameDoc;
  events: GameEventDoc[];
  snapshots: TurnSnapshot[];
}

export function MatchStatsOverlay({
  open,
  onClose,
  game,
  events,
  snapshots,
}: MatchStatsOverlayProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!open || game.status !== 'active') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, game.status]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const stats = computeMatchTimingStats(game, events, snapshots, nowMs);
  const maxTurnMs = stats.turnEntries.reduce(
    (max, item) => (item.durationMs !== null && item.durationMs > max ? item.durationMs : max),
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-stats-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 id="match-stats-title" className="font-display text-lg font-bold text-slate-900">
                Match Statistics
              </h2>
              <p className="text-xs text-slate-500">
                Computed from {stats.totalEventsCount} Firestore event timestamp
                {stats.totalEventsCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close match statistics"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* 3 Primary Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-medium text-slate-500">Total Game Duration</div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-slate-900">
                {formatDurationMs(stats.totalDurationMs)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {game.status === 'finished'
                  ? 'Final match length'
                  : game.status === 'active'
                    ? 'Live elapsed time'
                    : 'Waiting to begin'}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-medium text-slate-500">Average Move Time</div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-blue-700">
                {formatDurationMs(stats.averageMoveMs)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
                X: {formatDurationMs(stats.averageXMs)} · O: {formatDurationMs(stats.averageOMs)}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-medium text-slate-500">Turn Pace Range</div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-slate-900">
                {formatDurationMs(stats.fastestMoveMs)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
                Fastest · Slowest: {formatDurationMs(stats.slowestMoveMs)}
              </div>
            </div>
          </div>

          {/* Per-Turn Timing Breakdown */}
          <div>
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Time Spent Per Turn
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500">
                {stats.turnEntries.length} active turn{stats.turnEntries.length === 1 ? '' : 's'}
              </span>
            </div>

            {stats.turnEntries.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No moves played yet. Make the first move to record turn timing.
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {stats.turnEntries.map((entry) => {
                  const coord = CELL_COORDS[entry.cellIndex];
                  const barPct =
                    entry.durationMs !== null && maxTurnMs > 0
                      ? Math.max(4, Math.round((entry.durationMs / maxTurnMs) * 100))
                      : 0;

                  return (
                    <div
                      key={`stat-turn-${entry.turnNumber}`}
                      className="p-3 bg-white border border-slate-200 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-4 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-tabular font-semibold text-slate-900">
                            Turn {String(entry.turnNumber).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span
                            className={`font-semibold ${
                              entry.symbol === 'X' ? 'text-blue-700' : 'text-rose-700'
                            }`}
                          >
                            {entry.symbol}
                          </span>
                          <span className="font-mono-tabular text-slate-600">{coord}</span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-700 truncate">{entry.actorName}</span>
                        </div>

                        <span className="font-mono-tabular font-semibold text-slate-900 shrink-0">
                          {formatDurationMs(entry.durationMs)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            entry.symbol === 'X' ? 'bg-blue-600' : 'bg-rose-600'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500">
            Turn durations reflect elapsed time between consecutive Firestore event timestamps.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
