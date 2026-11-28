import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowUpRight } from 'lucide-react';
import type { GameDoc } from '../lib/gameEngine';

interface ProfileDashboardProps {
  user: User;
  games: GameDoc[];
  onOpenGame: (gameId: string) => void;
}

interface ModeStats {
  wins: number;
  losses: number;
  draws: number;
  total: number;
}

function computeStats(games: GameDoc[], uid: string): {
  overall: ModeStats;
  ai: ModeStats;
  pvp: ModeStats;
  activeCount: number;
  finishedGames: GameDoc[];
} {
  const overall: ModeStats = { wins: 0, losses: 0, draws: 0, total: 0 };
  const ai: ModeStats = { wins: 0, losses: 0, draws: 0, total: 0 };
  const pvp: ModeStats = { wins: 0, losses: 0, draws: 0, total: 0 };
  let activeCount = 0;
  const finishedGames: GameDoc[] = [];

  for (const game of games) {
    if (game.status === 'active' || game.status === 'waiting') {
      activeCount++;
      continue;
    }
    if (game.status !== 'finished') continue;

    finishedGames.push(game);
    const mySide = game.playerXUid === uid ? 'X' : 'O';
    const bucket = game.mode === 'ai' ? ai : pvp;

    overall.total++;
    bucket.total++;

    if (game.winner === 'DRAW') {
      overall.draws++;
      bucket.draws++;
    } else if (game.winner === mySide) {
      overall.wins++;
      bucket.wins++;
    } else if (game.winner === 'X' || game.winner === 'O') {
      overall.losses++;
      bucket.losses++;
    }
  }

  return { overall, ai, pvp, activeCount, finishedGames };
}

export function ProfileDashboard({ user, games, onOpenGame }: ProfileDashboardProps) {
  const [imgError, setImgError] = useState(false);
  const { overall, ai, pvp, activeCount, finishedGames } = computeStats(games, user.uid);
  const winRate = overall.total > 0 ? Math.round((overall.wins / overall.total) * 100) : 0;
  const initials = (user.displayName || user.email || 'P')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <section className="space-y-8">
      {/* User Identity Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {user.photoURL && !imgError ? (
            <img
              src={user.photoURL}
              alt={user.displayName ?? 'Player avatar'}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-blue-600 text-white font-display font-bold text-xl flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-slate-900 truncate">
              {user.displayName || 'Player'}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span className="truncate">{user.email}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{overall.total} completed</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{activeCount} in progress</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Aggregated Career Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Wins</div>
          <div className="mt-2 font-mono-tabular text-3xl font-bold text-emerald-700">
            {overall.wins}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            AI: <span className="font-mono-tabular">{ai.wins}</span> · PvP:{' '}
            <span className="font-mono-tabular">{pvp.wins}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Losses</div>
          <div className="mt-2 font-mono-tabular text-3xl font-bold text-rose-700">
            {overall.losses}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            AI: <span className="font-mono-tabular">{ai.losses}</span> · PvP:{' '}
            <span className="font-mono-tabular">{pvp.losses}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Draws</div>
          <div className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900">
            {overall.draws}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            AI: <span className="font-mono-tabular">{ai.draws}</span> · PvP:{' '}
            <span className="font-mono-tabular">{pvp.draws}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Win Rate</div>
          <div className="mt-2 font-mono-tabular text-3xl font-bold text-blue-700">{winRate}%</div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            {overall.wins} of {overall.total} finished
          </div>
        </div>
      </div>

      {/* Mode Breakdown & Completed Match Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Completed Match History
          </h2>
          <span className="text-xs text-slate-500">
            Click any match to inspect or roll back turns
          </span>
        </div>

        {finishedGames.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Complete your first match against Minimax AI or a friend to see your career record here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-6">Opponent</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Side</th>
                  <th className="py-3 px-4">Turns</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-6 text-right">Timeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {finishedGames.map((game) => {
                  const mySide = game.playerXUid === user.uid ? 'X' : 'O';
                  const opponentName = mySide === 'X' ? game.playerOName : game.playerXName;
                  const outcome =
                    game.winner === 'DRAW'
                      ? 'Draw'
                      : game.winner === mySide
                        ? 'Win'
                        : 'Loss';

                  return (
                    <tr key={game.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-6 font-medium text-slate-900">{opponentName}</td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {game.mode === 'ai' ? 'Minimax AI' : 'Multiplayer'}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular font-semibold text-slate-900">
                        {mySide}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-slate-600">
                        {String(game.activeTurnCount).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-semibold ${
                            outcome === 'Win'
                              ? 'text-emerald-700'
                              : outcome === 'Loss'
                                ? 'text-rose-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {outcome}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenGame(game.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
