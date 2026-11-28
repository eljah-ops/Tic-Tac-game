import { History, Cpu, Users } from 'lucide-react';

interface AuthGateProps {
  pendingJoinCode: string | null;
  onSignIn: () => void;
  authBusy: boolean;
  authError: string | null;
}

export function AuthGate({ pendingJoinCode, onSignIn, authBusy, authError }: AuthGateProps) {
  return (
    <main className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left Column: Editorial Intro & Google Sign-In */}
        <div className="lg:col-span-7 flex flex-col justify-center">
          {pendingJoinCode && (
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-900">
              Match invite detected for code{' '}
              <span className="font-mono-tabular font-semibold tracking-wider">{pendingJoinCode}</span>. Sign
              in with Google to join your friend immediately.
            </div>
          )}

          <h1
            className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]"
            style={{ textWrap: 'balance' }}
          >
            Turn-based Tic-Tac-Toe with time-travel event sourcing.
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
            Challenge a deterministic Minimax AI or invite a friend with a short 6-character share code.
            Every move is recorded as an immutable Firestore event—replay any turn or roll back the board at
            any time.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{authBusy ? 'Connecting...' : 'Sign in with Google to Play'}</span>
            </button>
          </div>

          {authError && (
            <p className="mt-4 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5">
              {authError}
            </p>
          )}

          <div id="features" className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Cpu className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Minimax AI</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Three difficulty tiers powered by pure alpha-beta Minimax search.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Users className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Live Multiplayer</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Real-time Firestore listeners sync moves instantly via 6-char share codes.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <History className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Turn Rollback</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Inspect every move event in the log and rewind the match to any prior turn.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive-Style Architectural Board Preview */}
        <div
          id="architecture"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 pb-4 border-b border-slate-100">
              <span>Match Preview</span>
              <span className="font-mono-tabular">Turn 05 · X Wins</span>
            </div>

            <div className="my-6 grid grid-cols-3 gap-3 max-w-[280px] mx-auto">
              {[
                { val: 'X', coord: 'A1', win: true },
                { val: 'O', coord: 'B1', win: false },
                { val: null, coord: 'C1', win: false },
                { val: 'O', coord: 'A2', win: false },
                { val: 'X', coord: 'B2', win: true },
                { val: null, coord: 'C2', win: false },
                { val: null, coord: 'A3', win: false },
                { val: null, coord: 'B3', win: false },
                { val: 'X', coord: 'C3', win: true },
              ].map((cell) => (
                <div
                  key={cell.coord}
                  className={`aspect-square rounded-xl border flex items-center justify-center relative ${
                    cell.win
                      ? 'bg-blue-50 border-blue-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <span className="absolute top-1.5 left-2 text-[10px] font-mono-tabular text-slate-400">
                    {cell.coord}
                  </span>
                  {cell.val === 'X' && (
                    <svg className="w-9 h-9 text-blue-600" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                      <path
                        d="M9 9L27 27M27 9L9 27"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  {cell.val === 'O' && (
                    <svg className="w-9 h-9 text-rose-600" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                      <circle cx="18" cy="18" r="9.5" stroke="currentColor" strokeWidth="4" />
                    </svg>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-slate-900">evt_1 · MOVE</span>
              <span>X placed on B2</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-slate-900">evt_2 · MOVE</span>
              <span>O placed on B1</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-blue-700">evt_5 · MOVE</span>
              <span>X placed on C3 (Diagonal Win)</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
