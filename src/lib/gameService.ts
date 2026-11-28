import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  evaluateBoard,
  type AiDifficulty,
  type BoardState,
  type GameDoc,
  type GameEventDoc,
  type SymbolMark,
} from './gameEngine';

export const MAX_NAME_LEN = 80;
export const JOIN_CODE_REGEX = /^[A-Z0-9]{6}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizePlayerName(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return fallback;
  return cleaned.slice(0, MAX_NAME_LEN);
}

export function extractJoinCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Check if user pasted a full share URL containing ?code=XXXXXX
  try {
    if (trimmed.includes('://') || trimmed.includes('code=')) {
      const url = trimmed.includes('://')
        ? new URL(trimmed)
        : new URL(`https://placeholder.local/?${trimmed.replace(/^\?/, '')}`);
      const param = url.searchParams.get('code')?.trim().toUpperCase();
      if (param && JOIN_CODE_REGEX.test(param)) {
        return param;
      }
    }
  } catch {
    // Fall back to direct string parsing
  }

  const normalized = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (JOIN_CODE_REGEX.test(normalized)) {
    return normalized;
  }
  return null;
}

function generateCandidateCode(): string {
  let result = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      result += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      result += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return result;
}

export async function createAiMatch(
  user: User,
  difficulty: Exclude<AiDifficulty, 'none'>,
  playerSide: SymbolMark
): Promise<string> {
  const gameRef = doc(collection(db, 'games'));
  const playerName = sanitizePlayerName(user.displayName, 'Player');
  const aiLabel =
    difficulty === 'unbeatable'
      ? 'Minimax AI (Unbeatable)'
      : difficulty === 'tactical'
        ? 'Minimax AI (Tactical)'
        : 'Minimax AI (Casual)';

  const payload = {
    mode: 'ai',
    aiDifficulty: difficulty,
    joinCode: 'NONE',
    hostUid: user.uid,
    playerXUid: playerSide === 'X' ? user.uid : 'AI_BOT',
    playerXName: playerSide === 'X' ? playerName : aiLabel,
    playerOUid: playerSide === 'O' ? user.uid : 'AI_BOT',
    playerOName: playerSide === 'O' ? playerName : aiLabel,
    participantUids: [user.uid],
    status: 'active',
    currentTurn: 'X',
    winner: 'NONE',
    nextSeq: 1,
    activeTurnCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(gameRef, payload);
    await batch.commit();
    return gameRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `games/${gameRef.id}`);
  }
}

export async function createPvpMatch(user: User, playerSide: SymbolMark): Promise<{
  gameId: string;
  joinCode: string;
}> {
  const playerName = sanitizePlayerName(user.displayName, 'Player');
  let chosenCode = '';

  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = generateCandidateCode();
    const codePath = `gameCodes/${candidate}`;
    try {
      const snap = await getDoc(doc(db, 'gameCodes', candidate));
      if (!snap.exists()) {
        chosenCode = candidate;
        break;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, codePath);
    }
  }

  if (!chosenCode) {
    throw new Error('Could not reserve a unique game code. Please try again.');
  }

  const gameRef = doc(collection(db, 'games'));
  const codeRef = doc(db, 'gameCodes', chosenCode);

  const gamePayload = {
    mode: 'pvp',
    aiDifficulty: 'none',
    joinCode: chosenCode,
    hostUid: user.uid,
    playerXUid: playerSide === 'X' ? user.uid : 'WAITING',
    playerXName: playerSide === 'X' ? playerName : 'Waiting for opponent',
    playerOUid: playerSide === 'O' ? user.uid : 'WAITING',
    playerOName: playerSide === 'O' ? playerName : 'Waiting for opponent',
    participantUids: [user.uid],
    status: 'waiting',
    currentTurn: 'X',
    winner: 'NONE',
    nextSeq: 1,
    activeTurnCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const codePayload = {
    gameId: gameRef.id,
    hostUid: user.uid,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(gameRef, gamePayload);
    batch.set(codeRef, codePayload);
    await batch.commit();
    return { gameId: gameRef.id, joinCode: chosenCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `games/${gameRef.id}`);
  }
}

export async function joinPvpMatchByCode(user: User, rawInput: string): Promise<string> {
  const code = extractJoinCode(rawInput);
  if (!code) {
    throw new Error('Enter a valid 6-character game code or share link.');
  }

  let gameId: string;
  try {
    const codeSnap = await getDoc(doc(db, 'gameCodes', code));
    if (!codeSnap.exists()) {
      throw new Error(`No match found for code "${code}".`);
    }
    const data = codeSnap.data() as { gameId: string };
    gameId = data.gameId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No match found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `gameCodes/${code}`);
  }

  if (!ID_REGEX.test(gameId)) {
    throw new Error('Invalid game reference.');
  }

  let gameSnap;
  try {
    gameSnap = await getDoc(doc(db, 'games', gameId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `games/${gameId}`);
  }

  if (!gameSnap.exists()) {
    throw new Error('This match is no longer available.');
  }

  const game = { id: gameSnap.id, ...(gameSnap.data() as Omit<GameDoc, 'id'>) };

  // Already a participant: open directly
  if (game.participantUids.includes(user.uid)) {
    return game.id;
  }

  if (game.mode !== 'pvp' || game.status !== 'waiting' || game.participantUids.length !== 1) {
    throw new Error('This match already has two players or has ended.');
  }

  const joinerName = sanitizePlayerName(user.displayName, 'Friend');
  const patch =
    game.playerXUid === 'WAITING'
      ? {
          playerXUid: user.uid,
          playerXName: joinerName,
          participantUids: [game.hostUid, user.uid],
          status: 'active',
          updatedAt: serverTimestamp(),
        }
      : {
          playerOUid: user.uid,
          playerOName: joinerName,
          participantUids: [game.hostUid, user.uid],
          status: 'active',
          updatedAt: serverTimestamp(),
        };

  try {
    await updateDoc(doc(db, 'games', game.id), patch);
    return game.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${game.id}`);
  }
}

export async function commitMove(
  game: GameDoc,
  currentBoard: BoardState,
  cellIndex: number,
  actor: { uid: string; name: string; type: 'human' | 'ai'; symbol: SymbolMark }
): Promise<void> {
  if (game.status !== 'active') return;
  if (cellIndex < 0 || cellIndex > 8 || currentBoard[cellIndex] !== null) return;
  if (game.currentTurn !== actor.symbol) return;

  const nextBoard = [...currentBoard] as BoardState;
  nextBoard[cellIndex] = actor.symbol;
  const { winner } = evaluateBoard(nextBoard);
  const nextStatus = winner === 'NONE' ? 'active' : 'finished';
  const nextTurn: SymbolMark = actor.symbol === 'X' ? 'O' : 'X';
  const nextTurnCount = game.activeTurnCount + 1;
  const eventId = `evt_${game.nextSeq}`;

  const eventRef = doc(db, 'games', game.id, 'events', eventId);
  const gameRef = doc(db, 'games', game.id);

  try {
    const batch = writeBatch(db);
    batch.set(eventRef, {
      seq: game.nextSeq,
      type: 'MOVE',
      actorUid: actor.uid,
      actorName: sanitizePlayerName(actor.name, actor.type === 'ai' ? 'Minimax AI' : 'Player'),
      actorType: actor.type,
      symbol: actor.symbol,
      cellIndex,
      targetTurn: -1,
      participantUids: game.participantUids,
      createdAt: serverTimestamp(),
    });
    batch.update(gameRef, {
      status: nextStatus,
      currentTurn: nextTurn,
      winner,
      nextSeq: game.nextSeq + 1,
      activeTurnCount: nextTurnCount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `games/${game.id}/events/${eventId}`);
  }
}

export async function commitRollback(
  game: GameDoc,
  user: User,
  actorSymbol: SymbolMark,
  targetTurn: number
): Promise<void> {
  if (targetTurn < 0 || targetTurn >= game.activeTurnCount) return;
  if (game.status !== 'active' && game.status !== 'finished') return;

  const targetNextTurn: SymbolMark = targetTurn % 2 === 0 ? 'X' : 'O';
  const eventId = `evt_${game.nextSeq}`;
  const eventRef = doc(db, 'games', game.id, 'events', eventId);
  const gameRef = doc(db, 'games', game.id);

  try {
    const batch = writeBatch(db);
    batch.set(eventRef, {
      seq: game.nextSeq,
      type: 'ROLLBACK',
      actorUid: user.uid,
      actorName: sanitizePlayerName(user.displayName, 'Player'),
      actorType: 'human',
      symbol: actorSymbol,
      cellIndex: -1,
      targetTurn,
      participantUids: game.participantUids,
      createdAt: serverTimestamp(),
    });
    batch.update(gameRef, {
      status: 'active',
      winner: 'NONE',
      currentTurn: targetNextTurn,
      activeTurnCount: targetTurn,
      nextSeq: game.nextSeq + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `games/${game.id}/events/${eventId}`);
  }
}

export async function archiveMatch(game: GameDoc, currentUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'games', game.id), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${game.id}`);
  }

  if (game.mode === 'pvp' && JOIN_CODE_REGEX.test(game.joinCode) && game.hostUid === currentUid) {
    try {
      await deleteDoc(doc(db, 'gameCodes', game.joinCode));
    } catch {
      // Safe cleanup; ignore if already deleted
    }
  }
}

export function subscribeUserGames(uid: string, onData: (games: GameDoc[]) => void): Unsubscribe {
  const q = query(collection(db, 'games'), where('participantUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: GameDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GameDoc, 'id'>),
      }));
      items.sort((a, b) => {
        const aSec = a.updatedAt?.seconds ?? a.createdAt?.seconds ?? 0;
        const bSec = b.updatedAt?.seconds ?? b.createdAt?.seconds ?? 0;
        return bSec - aSec;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'games');
    }
  );
}

export function subscribeGame(gameId: string, onData: (game: GameDoc | null) => void): Unsubscribe {
  const path = `games/${gameId}`;
  return onSnapshot(
    doc(db, 'games', gameId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData({
        id: snapshot.id,
        ...(snapshot.data() as Omit<GameDoc, 'id'>),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeGameEvents(
  gameId: string,
  uid: string,
  onData: (events: GameEventDoc[]) => void
): Unsubscribe {
  const path = `games/${gameId}/events`;
  const q = query(
    collection(db, 'games', gameId, 'events'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: GameEventDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GameEventDoc, 'id'>),
      }));
      items.sort((a, b) => a.seq - b.seq);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
