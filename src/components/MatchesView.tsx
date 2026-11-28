import { Trash2, Copy, Check, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { GameDoc } from '../lib/gameEngine';

interface MatchesViewProps {
  games: GameDoc[];
  currentUid: string;
  activeGameId: string | null;
  onOpenGame: (gameId: string) => void;
  onArchiveGame: (game: GameDoc) => Promise<void>;
}

export function MatchesView({
  games,
  currentUid,
  activeGameId,
  onOpenGame,
  onArchiveGame,
}: MatchesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const visibleGames = games.filter((g) => g.status !== 'archived');

  const handleCopyCode = async (game: GameDoc) => {
    try {
      const shareUrl = `${window.location.origin}/?code=${game.joinCode}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(game.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">Your Matches</h1>
          <p className="mt-1 text-sm text-slate-600">
            Active lobbies, ongoing PvP games, and completed matches stored in Firestore.
          </p>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500">
          {visibleGames.length} active or completed match{visibleGames.length === 1 ? '' : 'es'}
        </span>
      </div>

      {visibleGames.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-base font-medium text-slate-900">No matches yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Head to the Arena to start a game against Minimax AI or generate a friend invite code.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
          {visibleGames.map((game) => {
            const mySide = game.playerXUid === currentUid ? 'X' : 'O';
            const opponentName = mySide === 'X' ? game.playerOName : game.playerXName;
            const isSelected = game.id === activeGameId;

            let outcomeLabel = '';
            if (game.status === 'waiting') {
              outcomeLabel = `Waiting for opponent · Code ${game.joinCode}`;
            } else if (game.status === 'active') {
              outcomeLabel =
                game.currentTurn === mySide ? 'Your Turn' : `Waiting on ${opponentName}`;
            } else if (game.winner === 'DRAW') {
              outcomeLabel = 'Draw';
            } else if (game.winner === mySide) {
              outcomeLabel = 'Victory';
            } else {
              outcomeLabel = 'Defeat';
            }

            return (
              <div
                key={game.id}
                className={`p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                  isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    <span className="truncate">
                      You ({mySide}) vs {opponentName}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{game.mode === 'ai' ? 'Minimax AI' : `Multiplayer · ${game.joinCode}`}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">Turn {String(game.activeTurnCount).padStart(2, '0')}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        game.winner === mySide
                          ? 'text-emerald-700 font-medium'
                          : game.status === 'finished' && game.winner !== 'DRAW'
                            ? 'text-rose-700 font-medium'
                            : 'text-slate-700 font-medium'
                      }
                    >
                      {outcomeLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {game.mode === 'pvp' && game.status === 'waiting' && (
                    <button
                      type="button"
                      onClick={() => handleCopyCode(game)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === game.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied Link</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenGame(game.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onArchiveGame(game)}
                    title="Archive match"
                    aria-label={`Archive match against ${opponentName}`}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
