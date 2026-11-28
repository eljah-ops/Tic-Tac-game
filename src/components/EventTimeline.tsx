import { useState } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { CELL_COORDS, type GameEventDoc, type TurnSnapshot } from '../lib/gameEngine';

interface EventTimelineProps {
  snapshots: TurnSnapshot[];
  events: GameEventDoc[];
  previewTurnNumber: number | null;
  onSelectPreviewTurn: (turnNumber: number | null) => void;
  onRollbackToTurn: (turnNumber: number) => void;
  canRollback: boolean;
  busy: boolean;
}

export function EventTimeline({
  snapshots,
  events,
  previewTurnNumber,
  onSelectPreviewTurn,
  onRollbackToTurn,
  canRollback,
  busy,
}: EventTimelineProps) {
  const [subTab, setSubTab] = useState<'turns' | 'events'>('turns');
  const liveTurn = snapshots.length - 1;
  const activeTurn = previewTurnNumber ?? liveTurn;

  return (
    <section
      aria-label="Event sourcing turn history"
      className="bg-white border border-slate-200 rounded-2xl flex flex-col h-full"
    >
      <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">Turn History</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Reconstructed from <span className="font-mono-tabular">{events.length}</span> Firestore event
            {events.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('turns')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'turns'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Turns ({snapshots.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('events')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'events'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Event Log ({events.length})
          </button>
        </div>
      </div>

      {subTab === 'turns' ? (
        <div className="p-4 space-y-2 max-h-[460px] overflow-y-auto">
          {snapshots.map((snap) => {
            const isSelected = activeTurn === snap.turnNumber;
            const isLive = snap.turnNumber === liveTurn;
            const coord = snap.lastMoveCell !== null ? CELL_COORDS[snap.lastMoveCell] : null;

            return (
              <div
                key={`turn-${snap.turnNumber}`}
                className={`p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-blue-50/70 border-blue-300'
                    : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectPreviewTurn(isLive ? null : snap.turnNumber)}
                  className="flex-1 text-left min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      Turn {String(snap.turnNumber).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    {snap.turnNumber === 0 ? (
                      <span className="text-slate-600">Empty Board</span>
                    ) : (
                      <span className="text-slate-700 truncate">
                        <span
                          className={`font-semibold ${
                            snap.lastMoveSymbol === 'X' ? 'text-blue-700' : 'text-rose-700'
                          }`}
                        >
                          {snap.lastMoveSymbol}
                        </span>{' '}
                        on <span className="font-mono-tabular font-medium">{coord}</span>
                        <span className="text-slate-400"> · </span>
                        <span>{snap.actorName}</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                    <span>
                      {isLive
                        ? snap.winner === 'NONE'
                          ? `Live · Next: ${snap.nextTurn}`
                          : snap.winner === 'DRAW'
                            ? 'Live · Draw'
                            : `Live · ${snap.winner} Wins`
                        : `Snapshot at seq #${snap.seq}`}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isSelected && (
                    <button
                      type="button"
                      onClick={() => onSelectPreviewTurn(isLive ? null : snap.turnNumber)}
                      title={`Preview Turn ${snap.turnNumber}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  )}

                  {canRollback && !isLive && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRollbackToTurn(snap.turnNumber)}
                      title={`Restore match to Turn ${snap.turnNumber}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-4 space-y-2 max-h-[460px] overflow-y-auto">
          {events.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No events recorded yet. Play the first move to append <span className="font-mono-tabular">evt_1</span>.
            </div>
          ) : (
            [...events].reverse().map((evt) => {
              const coord = evt.cellIndex >= 0 ? CELL_COORDS[evt.cellIndex] : null;
              return (
                <div
                  key={evt.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      #{String(evt.seq).padStart(2, '0')} · {evt.type}
                    </span>
                    <span className="font-mono-tabular text-slate-400">{evt.id}</span>
                  </div>
                  <div className="text-slate-600">
                    {evt.type === 'MOVE' ? (
                      <>
                        <span
                          className={`font-semibold ${
                            evt.symbol === 'X' ? 'text-blue-700' : 'text-rose-700'
                          }`}
                        >
                          {evt.symbol}
                        </span>{' '}
                        placed at <span className="font-mono-tabular font-medium text-slate-900">{coord}</span>{' '}
                        by {evt.actorName} ({evt.actorType})
                      </>
                    ) : (
                      <>
                        Restored board state to{' '}
                        <span className="font-mono-tabular font-medium text-amber-800">
                          Turn {String(evt.targetTurn).padStart(2, '0')}
                        </span>{' '}
                        by {evt.actorName}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
