import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Link2,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  computeAiMove,
  replayEvents,
  type AiDifficulty,
  type GameDoc,
  type GameEventDoc,
  type GameMode,
  type SymbolMark,
} from './lib/gameEngine';
import {
  archiveMatch,
  commitMove,
  commitRollback,
  createAiMatch,
  createPvpMatch,
  extractJoinCode,
  joinPvpMatchByCode,
  sanitizePlayerName,
  subscribeGame,
  subscribeGameEvents,
  subscribeUserGames,
} from './lib/gameService';
import { playDrawSound, playMoveSound, playRollbackSound, playWinSound } from './lib/sound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActiveTab } from './components/Header';
import { AuthGate } from './components/AuthGate';
import { MatchSetupBar } from './components/MatchSetupBar';
import { GameBoard3D, type BoardTheme, type CameraPreset } from './components/GameBoard3D';
import { EventTimeline } from './components/EventTimeline';
import { MatchStatsOverlay } from './components/MatchStatsOverlay';
import { MatchesView } from './components/MatchesView';
import { ProfileDashboard } from './components/ProfileDashboard';

function getInitialInviteCode(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('code');
  return raw ? extractJoinCode(raw) : null;
}

function getInitialGameParam(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('game');
}

function GridlineApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('arena');
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => getInitialInviteCode());

  const [userGames, setUserGames] = useState<GameDoc[]>([]);
  const [activeGameId, setActiveGameId] = useState<string | null>(() => getInitialGameParam());
  const [activeGame, setActiveGame] = useState<GameDoc | null>(null);
  const [events, setEvents] = useState<GameEventDoc[]>([]);

  const [previewTurnNumber, setPreviewTurnNumber] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(() => {
    try {
      const saved = localStorage.getItem('gridline_board_theme');
      if (saved === 'classic' || saved === 'minimalist' || saved === 'neon') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'classic';
  });
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);

  const handleSelectBoardTheme = (nextTheme: BoardTheme) => {
    setBoardTheme(nextTheme);
    try {
      localStorage.setItem('gridline_board_theme', nextTheme);
    } catch {
      // Ignore storage access errors
    }
  };

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  };

  const prevEventCountRef = useRef<number>(0);
  const prevGameIdRef = useRef<string | null>(null);
  const autoJoinedRef = useRef<boolean>(false);

  // 1. Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setUserGames([]);
        setActiveGame(null);
        setEvents([]);
        autoJoinedRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to user's games list when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeUserGames(user.uid, (games) => {
      setUserGames(games);
      setActiveGameId((current) => {
        if (current && games.some((g) => g.id === current && g.status !== 'archived')) {
          return current;
        }
        const firstActive = games.find((g) => g.status !== 'archived');
        return firstActive ? firstActive.id : null;
      });
    });
    return () => unsub();
  }, [authReady, user]);

  // 3. Auto-join if user arrived with ?code=XXXXXX
  useEffect(() => {
    if (!authReady || !user || !pendingJoinCode || autoJoinedRef.current) return;
    autoJoinedRef.current = true;
    const codeToJoin = pendingJoinCode;
    void (async () => {
      setBusy(true);
      setActionError(null);
      try {
        const joinedId = await joinPvpMatchByCode(user, codeToJoin);
        setActiveGameId(joinedId);
        setActiveTab('arena');
        setPreviewTurnNumber(null);
        setPendingJoinCode(null);
        const url = new URL(window.location.href);
        url.searchParams.delete('code');
        window.history.replaceState({}, '', url.toString());
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to join match from invite link.');
      } finally {
        setBusy(false);
      }
    })();
  }, [authReady, user, pendingJoinCode]);

  // 4. Real-time listeners for active game document + events subcollection
  useEffect(() => {
    if (!authReady || !user || !activeGameId) {
      setActiveGame(null);
      setEvents([]);
      return;
    }

    setPreviewTurnNumber(null);
    setStatsOpen(false);
    prevGameIdRef.current = activeGameId;
    prevEventCountRef.current = 0;

    const unsubGame = subscribeGame(activeGameId, (gameDoc) => {
      if (gameDoc && gameDoc.status === 'archived') {
        setActiveGame(null);
        setActiveGameId(null);
        return;
      }
      setActiveGame(gameDoc);
    });

    const unsubEvents = subscribeGameEvents(activeGameId, user.uid, (nextEvents) => {
      setEvents(nextEvents);
    });

    return () => {
      unsubGame();
      unsubEvents();
    };
  }, [authReady, user, activeGameId]);

  // 5. Reconstruct current game state & turn history strictly from Firestore events
  const replayed = useMemo(() => replayEvents(events), [events]);

  // Reset preview if live turn shrinks below previewed turn (e.g., opponent rolled back)
  useEffect(() => {
    if (previewTurnNumber !== null && previewTurnNumber >= replayed.snapshots.length) {
      setPreviewTurnNumber(null);
    }
  }, [previewTurnNumber, replayed.snapshots.length]);

  // Play tactile Web Audio chime when a new event arrives in real-time
  useEffect(() => {
    if (!activeGameId || prevGameIdRef.current !== activeGameId) return;
    if (events.length > prevEventCountRef.current && prevEventCountRef.current > 0) {
      const latest = events[events.length - 1];
      if (latest.type === 'ROLLBACK') {
        playRollbackSound(soundEnabled);
      } else if (replayed.current.winner === 'X' || replayed.current.winner === 'O') {
        playWinSound(soundEnabled);
      } else if (replayed.current.winner === 'DRAW') {
        playDrawSound(soundEnabled);
      } else {
        playMoveSound(latest.symbol, soundEnabled);
      }
    }
    prevEventCountRef.current = events.length;
  }, [activeGameId, events, replayed.current.winner, soundEnabled]);

  // 6. Deterministic Minimax AI turn runner
  useEffect(() => {
    if (!user || !activeGame) return;
    if (activeGame.mode !== 'ai' || activeGame.status !== 'active') return;
    if (previewTurnNumber !== null) return;
    if (replayed.current.winner !== 'NONE') return;

    const aiSymbol: SymbolMark = activeGame.playerXUid === 'AI_BOT' ? 'X' : 'O';
    if (activeGame.currentTurn !== aiSymbol) return;
    if (activeGame.activeTurnCount !== replayed.current.turnNumber) return;

    const timer = window.setTimeout(() => {
      const cellIndex = computeAiMove(replayed.current.board, aiSymbol, activeGame.aiDifficulty);
      if (cellIndex >= 0) {
        const aiName = aiSymbol === 'X' ? activeGame.playerXName : activeGame.playerOName;
        void commitMove(activeGame, replayed.current.board, cellIndex, {
          uid: 'AI_BOT',
          name: aiName,
          type: 'ai',
          symbol: aiSymbol,
        });
      }
    }, 480);

    return () => window.clearTimeout(timer);
  }, [user, activeGame, replayed.current, previewTurnNumber]);

  // Keyboard shortcut 'H' to toggle collapsible bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setHudCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setActiveGameId(null);
      setActiveTab('arena');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateMatch = async (
    mode: GameMode,
    difficulty: Exclude<AiDifficulty, 'none'>,
    side: SymbolMark
  ) => {
    if (!user) return;
    setBusy(true);
    setActionError(null);
    try {
      if (mode === 'ai') {
        const gameId = await createAiMatch(user, difficulty, side);
        setActiveGameId(gameId);
      } else {
        const { gameId } = await createPvpMatch(user, side);
        setActiveGameId(gameId);
      }
      setPreviewTurnNumber(null);
      setActiveTab('arena');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create match.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinMatch = async (codeOrLink: string) => {
    if (!user) return;
    setBusy(true);
    setActionError(null);
    try {
      const gameId = await joinPvpMatchByCode(user, codeOrLink);
      setActiveGameId(gameId);
      setPreviewTurnNumber(null);
      setActiveTab('arena');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not join match.');
    } finally {
      setBusy(false);
    }
  };

  const handleCellClick = async (cellIndex: number) => {
    if (!user || !activeGame || busy || previewTurnNumber !== null) return;
    if (activeGame.status !== 'active') return;

    const mySymbol: SymbolMark | null =
      activeGame.playerXUid === user.uid
        ? 'X'
        : activeGame.playerOUid === user.uid
          ? 'O'
          : null;
    if (!mySymbol || activeGame.currentTurn !== mySymbol) return;

    setBusy(true);
    setActionError(null);
    try {
      await commitMove(activeGame, replayed.current.board, cellIndex, {
        uid: user.uid,
        name: sanitizePlayerName(user.displayName, 'Player'),
        type: 'human',
        symbol: mySymbol,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to commit move.');
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackToTurn = async (targetTurn: number) => {
    if (!user || !activeGame || busy) return;
    const mySymbol: SymbolMark = activeGame.playerXUid === user.uid ? 'X' : 'O';
    setBusy(true);
    setActionError(null);
    try {
      await commitRollback(activeGame, user, mySymbol, targetTurn);
      setPreviewTurnNumber(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to roll back turn.');
    } finally {
      setBusy(false);
    }
  };

  const handleRematch = async () => {
    if (!user || !activeGame || busy) return;
    const mySide: SymbolMark = activeGame.playerXUid === user.uid ? 'X' : 'O';
    const nextSide: SymbolMark = mySide === 'X' ? 'O' : 'X';
    const diff = activeGame.aiDifficulty === 'none' ? 'unbeatable' : activeGame.aiDifficulty;
    await handleCreateMatch(activeGame.mode, diff, nextSide);
  };

  const handleArchiveGame = async (game: GameDoc) => {
    if (!user) return;
    setBusy(true);
    try {
      await archiveMatch(game, user.uid);
      if (activeGameId === game.id) {
        setActiveGameId(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (kind: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const displayedSnapshot =
    previewTurnNumber !== null && replayed.snapshots[previewTurnNumber]
      ? replayed.snapshots[previewTurnNumber]
      : replayed.current;

  const mySymbol: SymbolMark | null =
    user && activeGame
      ? activeGame.playerXUid === user.uid
        ? 'X'
        : activeGame.playerOUid === user.uid
          ? 'O'
          : null
      : null;

  const isMyTurn = Boolean(
    activeGame &&
      activeGame.status === 'active' &&
      mySymbol &&
      activeGame.currentTurn === mySymbol &&
      replayed.current.winner === 'NONE'
  );

  const shareUrl =
    activeGame && activeGame.mode === 'pvp'
      ? `${window.location.origin}/?code=${activeGame.joinCode}`
      : '';

  const isNeon = boardTheme === 'neon';

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col">
      <Header
        user={user}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        authBusy={authBusy}
      />

      {!authReady ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-16 flex items-center justify-center">
          <p className="text-sm text-slate-500">Connecting to Firebase...</p>
        </main>
      ) : !user ? (
        <AuthGate
          pendingJoinCode={pendingJoinCode}
          onSignIn={handleSignIn}
          authBusy={authBusy}
          authError={authError}
        />
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {activeTab === 'arena' && (
            <>
              <MatchSetupBar
                onCreateMatch={handleCreateMatch}
                onJoinMatch={handleJoinMatch}
                busy={busy}
                error={actionError}
              />

              {activeGame ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  {/* Left / Main Stage: 3D Tabletop Mini-Game Viewport */}
                  <section
                    aria-label="3D Tic-Tac-Toe arena"
                    className={`lg:col-span-8 relative rounded-2xl border overflow-hidden flex flex-col min-h-[560px] sm:min-h-[620px] ${
                      isNeon
                        ? 'bg-[#060913] border-slate-800'
                        : 'bg-[#eaf0f6] border-slate-200'
                    }`}
                  >
                    {/* Top Minimal HUD Bar (solid/rgba surface, zero backdrop-blur over WebGL) */}
                    <div
                      className={`relative z-10 px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
                        isNeon
                          ? 'bg-slate-950/92 border-slate-800 text-slate-100'
                          : 'bg-white/95 border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold">
                          {activeGame.mode === 'ai' ? '3D Minimax Arena' : '3D Multiplayer Arena'}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-mono-tabular">
                          Turn {String(replayed.current.turnNumber).padStart(2, '0')} / 09
                        </span>
                        {activeGame.mode === 'pvp' && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="font-mono-tabular">Code {activeGame.joinCode}</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span
                          className={`font-medium ${
                            activeGame.status === 'active' &&
                            replayed.current.winner === 'NONE' &&
                            activeGame.currentTurn === 'X'
                              ? isNeon
                                ? 'text-cyan-400 font-semibold'
                                : 'text-blue-700 font-semibold'
                              : isNeon
                                ? 'text-slate-400'
                                : 'text-slate-600'
                          }`}
                        >
                          X: {activeGame.playerXName}
                          {activeGame.playerXUid === user.uid ? ' (You)' : ''}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          vs
                        </span>
                        <span
                          className={`font-medium ${
                            activeGame.status === 'active' &&
                            replayed.current.winner === 'NONE' &&
                            activeGame.currentTurn === 'O'
                              ? isNeon
                                ? 'text-pink-400 font-semibold'
                                : 'text-rose-700 font-semibold'
                              : isNeon
                                ? 'text-slate-400'
                                : 'text-slate-600'
                          }`}
                        >
                          O: {activeGame.playerOName}
                          {activeGame.playerOUid === user.uid ? ' (You)' : ''}
                        </span>
                      </div>
                    </div>

                    {/* Top Contextual Status Strip (Waiting Invite / Preview / Match Outcome) */}
                    {activeGame.mode === 'pvp' && activeGame.status === 'waiting' && (
                      <div className="relative z-10 mx-4 mt-3 p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-blue-950">
                          Waiting for friend · Share code{' '}
                          <span className="font-mono-tabular font-bold tracking-widest text-sm ml-1">
                            {activeGame.joinCode}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy('code', activeGame.joinCode)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {copiedField === 'code' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedField === 'code' ? 'Copied' : 'Copy Code'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy('link', shareUrl)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {copiedField === 'link' ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedField === 'link' ? 'Copied Link' : 'Share Link'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {previewTurnNumber !== null && (
                      <div className="relative z-10 mx-4 mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs font-medium text-amber-950">
                          Previewing Turn{' '}
                          <span className="font-mono-tabular font-bold">
                            {String(previewTurnNumber).padStart(2, '0')}
                          </span>{' '}
                          on 3D board (read-only)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewTurnNumber(null)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Return to Live
                          </button>
                          {previewTurnNumber < replayed.current.turnNumber && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRollbackToTurn(previewTurnNumber)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore Turn {String(previewTurnNumber).padStart(2, '0')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {replayed.current.winner !== 'NONE' && previewTurnNumber === null && (
                      <div
                        className={`relative z-10 mx-4 mt-3 px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                          isNeon
                            ? 'bg-slate-900 border-slate-700 text-white'
                            : 'bg-white border-slate-200 text-slate-900'
                        }`}
                      >
                        <span className="text-sm font-semibold">
                          {replayed.current.winner === 'DRAW'
                            ? 'Match ended in a draw.'
                            : replayed.current.winner === mySymbol
                              ? `Victory! You (${mySymbol}) win.`
                              : `${
                                  replayed.current.winner === 'X'
                                    ? activeGame.playerXName
                                    : activeGame.playerOName
                                } (${replayed.current.winner}) wins!`}
                        </span>
                        <div className="flex items-center gap-2">
                          {replayed.current.turnNumber > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRollbackToTurn(replayed.current.turnNumber - 1)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Undo Last</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRematch()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Play Again</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Center Unobstructed 3D WebGL Viewport */}
                    <div className="relative flex-1 min-h-[430px] sm:min-h-[490px]">
                      <GameBoard3D
                        board={displayedSnapshot.board}
                        winningLine={displayedSnapshot.winningLine}
                        lastMoveCell={displayedSnapshot.lastMoveCell}
                        canPlay={isMyTurn}
                        mySymbol={mySymbol}
                        isPreviewing={previewTurnNumber !== null}
                        winner={displayedSnapshot.winner}
                        theme={boardTheme}
                        cameraPreset={cameraPreset}
                        cameraPresetNonce={cameraPresetNonce}
                        onCellClick={(idx) => void handleCellClick(idx)}
                        busy={busy}
                      />

                      {/* Subtle Bottom Turn Hint when HUD is active */}
                      {!hudCollapsed && replayed.current.winner === 'NONE' && activeGame.status === 'active' && (
                        <div
                          className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg text-xs font-medium border ${
                            isNeon
                              ? 'bg-slate-950/90 border-slate-800 text-slate-200'
                              : 'bg-white/95 border-slate-200 text-slate-700'
                          }`}
                        >
                          {isMyTurn
                            ? `Your Move (${mySymbol}) · Click any tile · Drag to orbit`
                            : activeGame.mode === 'ai'
                              ? 'Minimax AI thinking...'
                              : `Waiting for ${
                                  activeGame.currentTurn === 'X'
                                    ? activeGame.playerXName
                                    : activeGame.playerOName
                                }...`}
                        </div>
                      )}

                      {/* Collapsible Bottom Control Dock (Zero backdrop-filter over WebGL) */}
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95%]">
                        <button
                          type="button"
                          onClick={() => setHudCollapsed((prev) => !prev)}
                          aria-label={hudCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
                          className={`mb-1.5 inline-flex items-center gap-1 px-3 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            isNeon
                              ? 'bg-slate-950/95 border-slate-700 text-slate-300 hover:text-white'
                              : 'bg-white/95 border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {hudCollapsed ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Show Controls (H)</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Hide Controls (H)</span>
                            </>
                          )}
                        </button>

                        {!hudCollapsed && (
                          <div
                            className={`p-2 rounded-2xl border shadow-lg flex flex-wrap items-center justify-center gap-2 ${
                              isNeon
                                ? 'bg-slate-950/95 border-slate-800 text-slate-100'
                                : 'bg-white/95 border-slate-200 text-slate-900'
                            }`}
                          >
                            {/* Theme Switcher */}
                            <div
                              role="group"
                              aria-label="3D board visual theme"
                              className={`flex items-center gap-1 p-1 rounded-lg ${
                                isNeon ? 'bg-slate-900' : 'bg-slate-100'
                              }`}
                            >
                              {(['classic', 'minimalist', 'neon'] as const).map((themeOption) => {
                                const label =
                                  themeOption === 'classic'
                                    ? 'Classic'
                                    : themeOption === 'minimalist'
                                      ? 'Minimalist'
                                      : 'Neon';
                                const isActive = boardTheme === themeOption;
                                return (
                                  <button
                                    key={themeOption}
                                    type="button"
                                    onClick={() => handleSelectBoardTheme(themeOption)}
                                    aria-pressed={isActive}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      isActive
                                        ? isNeon
                                          ? 'bg-slate-800 text-cyan-300'
                                          : 'bg-white text-slate-900 shadow-sm'
                                        : isNeon
                                          ? 'text-slate-400 hover:text-slate-200'
                                          : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Camera Presets */}
                            <div
                              role="group"
                              aria-label="3D camera view"
                              className={`flex items-center gap-1 p-1 rounded-lg ${
                                isNeon ? 'bg-slate-900' : 'bg-slate-100'
                              }`}
                            >
                              {(
                                [
                                  { id: 'iso', label: '3D Iso' },
                                  { id: 'top', label: 'Top' },
                                  { id: 'low', label: 'Low' },
                                ] as const
                              ).map((cam) => {
                                const isActive = cameraPreset === cam.id;
                                return (
                                  <button
                                    key={cam.id}
                                    type="button"
                                    onClick={() => handleSelectCameraPreset(cam.id)}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      isActive
                                        ? isNeon
                                          ? 'bg-slate-800 text-white'
                                          : 'bg-white text-slate-900 shadow-sm'
                                        : isNeon
                                          ? 'text-slate-400 hover:text-slate-200'
                                          : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    {cam.label}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Match Stats Trigger */}
                            <button
                              type="button"
                              onClick={() => setStatsOpen(true)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isNeon
                                  ? 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>Match Stats</span>
                            </button>

                            {/* Sound Toggle */}
                            <button
                              type="button"
                              onClick={() => setSoundEnabled((prev) => !prev)}
                              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isNeon
                                  ? 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {soundEnabled ? (
                                <Volume2 className="w-3.5 h-3.5" />
                              ) : (
                                <VolumeX className="w-3.5 h-3.5" />
                              )}
                              <span>{soundEnabled ? 'Sound' : 'Muted'}</span>
                            </button>

                            {/* Quick Undo 1 Turn */}
                            {replayed.current.turnNumber > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRollbackToTurn(replayed.current.turnNumber - 1)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Step Back</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Right Column: Event Sourcing Timeline & Rollback Inspector (Outside 3D Canvas) */}
                  <div className="lg:col-span-4">
                    <EventTimeline
                      snapshots={replayed.snapshots}
                      events={events}
                      previewTurnNumber={previewTurnNumber}
                      onSelectPreviewTurn={setPreviewTurnNumber}
                      onRollbackToTurn={(turn) => void handleRollbackToTurn(turn)}
                      canRollback={activeGame.status === 'active' || activeGame.status === 'finished'}
                      busy={busy}
                    />
                  </div>

                  <MatchStatsOverlay
                    open={statsOpen}
                    onClose={() => setStatsOpen(false)}
                    game={activeGame}
                    events={events}
                    snapshots={replayed.snapshots}
                  />
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Ready for a 3D match
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                    Start a 3D tabletop match against the Minimax AI above, create an invite code to play a
                    friend in real time, or paste a friend&apos;s code to join.
                  </p>
                </div>
              )}
            </>
          )}

          {activeTab === 'matches' && (
            <MatchesView
              games={userGames}
              currentUid={user.uid}
              activeGameId={activeGameId}
              onOpenGame={(id) => {
                setActiveGameId(id);
                setPreviewTurnNumber(null);
                setActiveTab('arena');
              }}
              onArchiveGame={handleArchiveGame}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileDashboard
              user={user}
              games={userGames}
              onOpenGame={(id) => {
                setActiveGameId(id);
                setPreviewTurnNumber(null);
                setActiveTab('arena');
              }}
            />
          )}
        </main>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GridlineApp />
    </ErrorBoundary>
  );
}
