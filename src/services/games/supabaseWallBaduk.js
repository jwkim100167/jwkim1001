/**
 * 벽바둑2 (Wall Baduk) Supabase 서비스
 *
 * 필요한 SQL (SQL Editor에서 실행):
 *
 * CREATE TABLE wall_baduk_rooms (
 *   id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
 *   code TEXT UNIQUE NOT NULL,
 *   status TEXT DEFAULT 'waiting',
 *   game_state JSONB DEFAULT NULL,
 *   created_at TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * CREATE TABLE wall_baduk_players (
 *   id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
 *   room_id uuid REFERENCES wall_baduk_rooms(id) ON DELETE CASCADE,
 *   player_name TEXT NOT NULL,
 *   color TEXT DEFAULT NULL,
 *   is_host BOOLEAN DEFAULT FALSE,
 *   user_id TEXT DEFAULT NULL,
 *   joined_at TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * ALTER TABLE wall_baduk_rooms DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE wall_baduk_players DISABLE ROW LEVEL SECURITY;
 *
 * -- Realtime 활성화
 * ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_players;
 * ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_rooms;
 */

import { supabase } from '../../supabaseClient';
import {
  createInitialState,
  isValidMove,
  isGameOver,
  determineWinnerWithScores,
} from '../../utils/games/wallBadukLogic';

// ─────────────────────────────────────────
// 코드 생성
// ─────────────────────────────────────────

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode() {
  let code = '';
  for (let i = 0; i < 6; i++)
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

async function getUniqueCode() {
  for (let attempts = 0; attempts < 10; attempts++) {
    const code = generateCode();
    const { data } = await supabase
      .from('wall_baduk_rooms')
      .select('id')
      .eq('code', code)
      .single();
    if (!data) return code;
  }
  throw new Error('코드 생성에 실패했습니다. 다시 시도해주세요.');
}

// ─────────────────────────────────────────
// 내부 헬퍼
// ─────────────────────────────────────────

async function fetchLatestState(roomId) {
  const { data, error } = await supabase
    .from('wall_baduk_rooms')
    .select('game_state')
    .eq('id', roomId)
    .single();
  if (error) throw error;
  return data.game_state;
}

async function updateGameState(roomId, gameState) {
  const { error } = await supabase
    .from('wall_baduk_rooms')
    .update({ game_state: gameState })
    .eq('id', roomId);
  if (error) throw error;
}

/** 종료 조건 체크 후 finished 상태로 전환 */
function checkAndFinish(state) {
  if (isGameOver(state.pieces, state.walls, state.boardSize)) {
    const { winner, scores } = determineWinnerWithScores(
      state.pieces,
      state.walls,
      state.boardSize
    );
    state.phase = 'finished';
    state.winner = winner;
    state.scores = scores;
  }
  return state;
}

/** 턴 교체 헬퍼 */
function nextTurn(state) {
  state.currentTurn = state.currentTurn === 'black' ? 'white' : 'black';
  state.turnSubPhase = 'move';
  state.movedPieceId = null;
  return state;
}

// ─────────────────────────────────────────
// 방 관리
// ─────────────────────────────────────────

/** 방 생성 — 호스트는 흑(black) */
export async function createRoom(hostName, userId = null) {
  try {
    const code = await getUniqueCode();

    const { data: room, error: roomError } = await supabase
      .from('wall_baduk_rooms')
      .insert({ code, status: 'waiting' })
      .select()
      .single();
    if (roomError) throw new Error('방 생성에 실패했습니다.');

    const playerRow = {
      room_id: room.id,
      player_name: hostName,
      color: 'black',
      is_host: true,
    };
    if (userId) playerRow.user_id = userId;

    const { data: player, error: playerError } = await supabase
      .from('wall_baduk_players')
      .insert(playerRow)
      .select()
      .single();
    if (playerError) throw new Error('플레이어 등록에 실패했습니다.');

    return { room, player };
  } catch (e) {
    return { error: e.message };
  }
}

/** 방 입장 — 입장자는 백(white) */
export async function joinRoom(code, playerName, userId = null) {
  try {
    const { data: room, error: roomError } = await supabase
      .from('wall_baduk_rooms')
      .select('*')
      .eq('code', code.toUpperCase().trim())
      .eq('status', 'waiting')
      .single();
    if (roomError || !room) throw new Error('방을 찾을 수 없습니다. 코드를 확인해주세요.');

    const { count } = await supabase
      .from('wall_baduk_players')
      .select('id', { count: 'exact', head: true })
      .eq('room_id', room.id);
    if (count >= 2) throw new Error('방이 가득 찼습니다. (최대 2명)');

    const joinRow = {
      room_id: room.id,
      player_name: playerName,
      color: 'white',
      is_host: false,
    };
    if (userId) joinRow.user_id = userId;

    const { data: player, error: playerError } = await supabase
      .from('wall_baduk_players')
      .insert(joinRow)
      .select()
      .single();
    if (playerError) throw new Error('입장에 실패했습니다.');

    return { room, player };
  } catch (e) {
    return { error: e.message };
  }
}

export async function getRoomData(roomId) {
  try {
    const { data, error } = await supabase
      .from('wall_baduk_rooms')
      .select('*')
      .eq('id', roomId)
      .single();
    if (error) throw error;
    return data;
  } catch (e) {
    return { error: e.message };
  }
}

export async function getRoomPlayers(roomId) {
  try {
    const { data, error } = await supabase
      .from('wall_baduk_players')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true });
    if (error) throw error;
    return data || [];
  } catch (e) {
    return { error: e.message };
  }
}

export async function leaveRoom(playerId) {
  try {
    const { error } = await supabase
      .from('wall_baduk_players')
      .delete()
      .eq('id', playerId);
    if (error) console.error('leaveRoom error:', error);
  } catch (e) {
    console.error('leaveRoom error:', e);
  }
}

export async function deleteRoom(roomId) {
  try {
    await supabase.from('wall_baduk_rooms').delete().eq('id', roomId);
  } catch (e) {
    console.error('deleteRoom error:', e);
  }
}

export async function promoteToHost(playerId) {
  try {
    const { error } = await supabase
      .from('wall_baduk_players')
      .update({ is_host: true })
      .eq('id', playerId);
    if (error) console.error('promoteToHost error:', error);
  } catch (e) {
    console.error('promoteToHost error:', e);
  }
}

export function subscribeToRoom(roomId, onUpdate, onRoomDeleted) {
  return supabase
    .channel(`wall-baduk-room-${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'wall_baduk_players', filter: `room_id=eq.${roomId}` },
      onUpdate
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'wall_baduk_rooms', filter: `id=eq.${roomId}` },
      onUpdate
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'wall_baduk_rooms', filter: `id=eq.${roomId}` },
      () => onRoomDeleted?.()
    )
    .subscribe();
}

export function unsubscribeFromRoom(channel) {
  if (channel) supabase.removeChannel(channel);
}

// ─────────────────────────────────────────
// 게임 상태 관리
// ─────────────────────────────────────────

/**
 * 호스트가 게임을 시작할 때 호출
 * @param {string} roomId
 * @param {{ id: string, color: string, user_id?: string }[]} players
 */
export async function startGame(roomId, players) {
  try {
    // user_id_map: playerId(color) → userId
    const userIdMap = {};
    players.forEach(p => {
      if (p.user_id) userIdMap[p.color] = p.user_id;
    });

    const gameState = createInitialState(userIdMap);

    await supabase
      .from('wall_baduk_rooms')
      .update({ game_state: gameState, status: 'playing' })
      .eq('id', roomId);

    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

/** 게임을 초기 대기 상태로 리셋 */
export async function resetGame(roomId) {
  try {
    await supabase
      .from('wall_baduk_rooms')
      .update({ game_state: null, status: 'waiting' })
      .eq('id', roomId);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 배치 단계
// ─────────────────────────────────────────

/**
 * 배치 단계에서 말 놓기
 * @param {string} roomId
 * @param {'black' | 'white'} color
 * @param {number} row
 * @param {number} col
 */
export async function placePiece(roomId, color, row, col) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'placing') throw new Error('배치 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.placingCounts[color] >= 4) throw new Error('이미 4개를 모두 배치했습니다.');
    if (state.pieces.some(p => p.row === row && p.col === col))
      throw new Error('이미 말이 있는 칸입니다.');

    const pieceId = `${color}-${state.placingCounts[color]}`;
    const newPieces = [...state.pieces, { id: pieceId, color, row, col }];
    const newPlacingCounts = {
      ...state.placingCounts,
      [color]: state.placingCounts[color] + 1,
    };

    const nextColor = color === 'black' ? 'white' : 'black';
    const bothDone =
      newPlacingCounts.black >= 4 && newPlacingCounts.white >= 4;

    const newState = {
      ...state,
      pieces: newPieces,
      placingCounts: newPlacingCounts,
      currentTurn: bothDone ? 'black' : nextColor,
      phase: bothDone ? 'playing' : 'placing',
      turnSubPhase: bothDone ? 'move' : state.turnSubPhase,
    };

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 게임 단계 — 이동
// ─────────────────────────────────────────

/**
 * 말 이동 (move 서브페이즈)
 * @param {string} roomId
 * @param {'black' | 'white'} color
 * @param {string} pieceId
 * @param {number} toRow
 * @param {number} toCol
 */
export async function movePiece(roomId, color, pieceId, toRow, toCol) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'move') throw new Error('이동 단계가 아닙니다.');

    const piece = state.pieces.find(p => p.id === pieceId);
    if (!piece) throw new Error('해당 말을 찾을 수 없습니다.');
    if (piece.color !== color) throw new Error('자신의 말만 이동할 수 있습니다.');

    if (!isValidMove(state.pieces, state.walls, pieceId, toRow, toCol))
      throw new Error('유효하지 않은 이동입니다.');

    const newPieces = state.pieces.map(p =>
      p.id === pieceId ? { ...p, row: toRow, col: toCol } : p
    );

    let newState = {
      ...state,
      pieces: newPieces,
      turnSubPhase: 'wall',
      movedPieceId: pieceId,
    };

    // 이동 후 종료 조건 체크
    newState = checkAndFinish(newState);

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 게임 단계 — 벽 액션
// ─────────────────────────────────────────

/**
 * 벽 설치 (wall 서브페이즈)
 * @param {string} roomId
 * @param {'black' | 'white'} color
 * @param {string} wallKey - 예: 'r2c3-right', 'r3c2-down'
 */
export async function placeWall(roomId, color, wallKey) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'wall') throw new Error('벽 액션 단계가 아닙니다.');
    if (state.walls.includes(wallKey)) throw new Error('이미 벽이 있습니다.');

    const newWalls = [...state.walls, wallKey];
    let newState = { ...state, walls: newWalls };
    newState = nextTurn(newState);
    newState = checkAndFinish(newState);

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

/**
 * 벽 부수기 (wall 서브페이즈, 게임당 1회)
 * @param {string} roomId
 * @param {'black' | 'white'} color
 * @param {string} wallKey - 제거할 벽 키
 */
export async function breakWall(roomId, color, wallKey) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'wall') throw new Error('벽 액션 단계가 아닙니다.');
    if (state.wallBreakUsed[color]) throw new Error('벽 부수기를 이미 사용했습니다.');
    if (!state.walls.includes(wallKey)) throw new Error('해당 벽이 존재하지 않습니다.');

    const newWalls = state.walls.filter(w => w !== wallKey);
    const newWallBreakUsed = { ...state.wallBreakUsed, [color]: true };
    let newState = { ...state, walls: newWalls, wallBreakUsed: newWallBreakUsed };
    newState = nextTurn(newState);
    newState = checkAndFinish(newState);

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

/**
 * 벽 액션 패스 (wall 서브페이즈)
 * @param {string} roomId
 * @param {'black' | 'white'} color
 */
export async function skipWallAction(roomId, color) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'wall') throw new Error('벽 액션 단계가 아닙니다.');

    let newState = { ...state };
    newState = nextTurn(newState);
    newState = checkAndFinish(newState);

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}
