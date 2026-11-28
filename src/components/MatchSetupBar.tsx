import { useState, type FormEvent } from 'react';
import { Cpu, Users, ArrowRight } from 'lucide-react';
import type { AiDifficulty, GameMode, SymbolMark } from '../lib/gameEngine';

interface MatchSetupBarProps {
  onCreateMatch: (
    mode: GameMode,
    difficulty: Exclude<AiDifficulty, 'none'>,
    side: SymbolMark
  ) => Promise<void>;
  onJoinMatch: (codeOrLink: string) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function MatchSetupBar({
  onCreateMatch,
  onJoinMatch,
  busy,
  error,
}: MatchSetupBarProps) {
  const [mode, setMode] = useState<GameMode>('ai');
  const [difficulty, setDifficulty] = useState<Exclude<AiDifficulty, 'none'>>('unbeatable');
  const [side, setSide] = useState<SymbolMark>('X');
  const [joinInput, setJoinInput] = useState('');

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinInput.trim() || busy) return;
    await onJoinMatch(joinInput);
    setJoinInput('');
  };

  return (
    <section
      aria-label="Match setup and join"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        {/* Left: Start New Match */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900">Start a New Match</h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('ai')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'ai'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>vs Minimax AI</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('pvp')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'pvp'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>vs Friend</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {mode === 'ai' && (
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                <span>AI Algorithm</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Exclude<AiDifficulty, 'none'>)}
                  className="h-10 px-3 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="unbeatable">Unbeatable (Full Minimax)</option>
                  <option value="tactical">Tactical (Depth-2)</option>
                  <option value="casual">Casual</option>
                </select>
              </label>
            )}

            <div className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              <span>Your Side</span>
              <div className="h-10 flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSide('X')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    side === 'X'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  X (First)
                </button>
                <button
                  type="button"
                  onClick={() => setSide('O')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    side === 'O'
                      ? 'bg-white text-rose-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  O (Second)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs opacity-0 select-none" aria-hidden="true">
                Action
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onCreateMatch(mode, difficulty, side)}
                className="h-10 px-5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {busy
                  ? 'Creating...'
                  : mode === 'ai'
                    ? 'Start AI Match'
                    : 'Create Invite Code'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Join Friend Match by Code */}
        <form
          onSubmit={handleJoinSubmit}
          className="lg:col-span-5 lg:pl-6 lg:border-l lg:border-slate-200 space-y-3"
        >
          <h2 className="font-display text-base font-bold text-slate-900">Join a Friend&apos;s Match</h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter 6-char code or link"
              aria-label="Game join code or share link"
              className="h-10 flex-1 min-w-0 px-3 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={busy || !joinInput.trim()}
              className="h-10 inline-flex items-center gap-1.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <span>Join</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 px-4 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
        >
          {error}
        </div>
      )}
    </section>
  );
}
