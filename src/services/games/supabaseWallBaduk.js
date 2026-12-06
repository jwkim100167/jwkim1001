/**
 * 벽바둑 (Wall Baduk) Supabase 서비스 — 2인 / 3인 공용
 *
 * 테이블 생성 SQL: scripts/create_wallbaduk_tables.sql
 */

import { supabase } from '../../supabaseClient';
import {
  createInitialState,
  resolvePath,
  isGameOver,
  determineResult,
  getWallOptions,
  getModeConfig,
  remainingShapes,
  TURN_SECONDS,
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

const turnOrderOf = (state) => state.turnOrder ?? getModeConfig(state.mode).colors;

/** 종료 조건 체크 후 finished 상태로 전환 */
function checkAndFinish(state) {
  if (isGameOver(state.pieces, state.walls, state.boardSize)) {
    const { winner, scores, ranking } = determineResult(
      state.pieces,
      state.walls,
      state.boardSize,
      turnOrderOf(state)
    );
    state.phase = 'finished';
    state.winner = winner;
    state.scores = scores;
    state.ranking = ranking;
    state.turnDeadline = null;
  }
  return state;
}

/** 턴 교체 헬퍼 (다음 색으로 순환 + 90초 타이머 재설정) */
function nextTurn(state) {
  const order = turnOrderOf(state);
  state.currentTurn = order[(order.indexOf(state.currentTurn) + 1) % order.length];
  state.turnSubPhase = 'move';
  state.movedPieceId = null;
  state.turnNo = (state.turnNo ?? 0) + 1;
  state.turnDeadline = Date.now() + TURN_SECONDS * 1000;
  return state;
}

/** 벽 추가 후 턴 교체 + 종료 체크. wallKey 가 null 이면 벽 없이 턴만 넘김 */
function finishTurnWithWall(state, wallKey) {
  let newState = { ...state, walls: wallKey ? [...state.walls, wallKey] : state.walls };
  newState = nextTurn(newState);
  return checkAndFinish(newState);
}

/** 이번 턴에 벽 부수기를 쓸 수 있는지 */
export function canBreakWall(state, color) {
  return getModeConfig(state.mode).wallBreak && !state.wallBreakUsed?.[color];
}

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ─────────────────────────────────────────
// 방 관리
// ─────────────────────────────────────────

/** 방 생성 — 호스트는 모드의 첫 번째 색 (2인: 흑 / 3인: 빨) */
export async function createRoom(hostName, userId = null, mode = 2) {
  try {
    const code = await getUniqueCode();

    const { data: room, error: roomError } = await supabase
      .from('wall_baduk_rooms')
      .insert({ code, status: 'waiting', mode })
      .select()
      .single();
    if (roomError) throw new Error('방 생성에 실패했습니다.');

    const playerRow = {
      room_id: room.id,
      player_name: hostName,
      color: getModeConfig(mode).colors[0],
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

/** 방 입장 — 비어 있는 색 중 첫 번째를 배정 (2인: 백 / 3인: 초 → 파) */
export async function joinRoom(code, playerName, userId = null, mode = 2) {
  try {
    const { data: room, error: roomError } = await supabase
      .from('wall_baduk_rooms')
      .select('*')
      .eq('code', code.toUpperCase().trim())
      .eq('status', 'waiting')
      .single();
    if (roomError || !room) throw new Error('방을 찾을 수 없습니다. 코드를 확인해주세요.');

    const roomMode = room.mode ?? 2;
    if (roomMode !== mode) throw new Error(`벽바둑(${roomMode}인) 방입니다. 해당 메뉴에서 입장해주세요.`);

    const cfg = getModeConfig(roomMode);
    const { data: existing } = await supabase
      .from('wall_baduk_players')
      .select('color')
      .eq('room_id', room.id);
    if ((existing?.length ?? 0) >= cfg.players)
      throw new Error(`방이 가득 찼습니다. (최대 ${cfg.players}명)`);

    const used = new Set((existing ?? []).map(p => p.color));
    const color = cfg.colors.find(c => !used.has(c));

    const joinRow = {
      room_id: room.id,
      player_name: playerName,
      color,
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

/** 남은 플레이어가 없으면 방 삭제 (게임 시작 후 나갈 때 사용) */
export async function deleteRoomIfEmpty(roomId) {
  try {
    const { count, error } = await supabase
      .from('wall_baduk_players')
      .select('id', { count: 'exact', head: true })
      .eq('room_id', roomId);
    if (!error && count === 0) await deleteRoom(roomId);
  } catch (e) {
    console.error('deleteRoomIfEmpty error:', e);
  }
}

/**
 * 게임 중 플레이어 이탈 → 게임 종료 (승패 없음)
 * 진행 중(placing/playing)일 때만 반영되도록 조건부 업데이트
 * @param {string[]} leftColors - 나간 플레이어 색
 */
export async function endGameByLeave(roomId, leftColors) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state || (state.phase !== 'placing' && state.phase !== 'playing')) return { ok: true, skipped: true };

    const newState = {
      ...state,
      phase: 'finished',
      endReason: 'left',
      leftColors,
      winner: null,
      ranking: [],
      turnDeadline: null,
    };
    const { error } = await supabase
      .from('wall_baduk_rooms')
      .update({ game_state: newState })
      .eq('id', roomId)
      .in('game_state->>phase', ['placing', 'playing']);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { error: e.message };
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

/**
 * 방 Realtime 구독
 * @param {string} suffix - 채널 구분자. realtime-js 는 같은 topic 이면 기존 채널을 재사용하므로
 *                          로비('lobby')와 플레이 화면('play')이 서로의 구독을 끊지 않도록 분리한다.
 */
export function subscribeToRoom(roomId, onUpdate, onRoomDeleted, suffix = 'lobby') {
  return supabase
    .channel(`wall-baduk-room-${roomId}-${suffix}`)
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
 * @param {2 | 3} mode
 * @param {string} [firstColor] - 3인 모드에서 방장이 지정한 선 플레이어 색
 */
export async function startGame(roomId, players, mode = 2, firstColor = null) {
  try {
    const userIdMap = {};
    players.forEach(p => {
      if (p.user_id) userIdMap[p.color] = p.user_id;
    });

    const gameState = createInitialState(mode, userIdMap, firstColor);
    // 배치 단계도 턴마다 90초 제한 (turnNo 는 배치/게임 단계 통틀어 1씩 증가)
    gameState.turnNo = 1;
    gameState.turnDeadline = Date.now() + TURN_SECONDS * 1000;

    await supabase
      .from('wall_baduk_rooms')
      .update({ game_state: gameState, status: 'playing' })
      .eq('id', roomId);

    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

/**
 * 미니게임천국(typing_rooms) 방에서 바로 시작할 때 사용
 * 방 인원 그대로 벽바둑 방과 플레이어를 만들고 게임까지 시작한다.
 * @param {{ id: string, player_name: string, user_id?: string }[]} players - 입장 순서대로 색 배정
 * @param {2 | 3} mode
 * @param {string} [firstPlayerId] - 3인 모드 선 플레이어 (미니게임천국 player id)
 * @returns {Promise<{ roomId: number, colorMap: Record<string, string> }>} colorMap: 미니게임천국 player id → 색
 */
export async function createRoomWithPlayers(players, mode = 2, firstPlayerId = null) {
  const cfg = getModeConfig(mode);
  if (players.length !== cfg.players)
    throw new Error(`벽바둑(${cfg.players}인)은 ${cfg.players}명이 있어야 시작할 수 있습니다. (현재 ${players.length}명)`);

  const code = await getUniqueCode();
  const { data: room, error: roomError } = await supabase
    .from('wall_baduk_rooms')
    .insert({ code, status: 'waiting', mode })
    .select()
    .single();
  if (roomError) throw new Error('벽바둑 방 생성에 실패했습니다.');

  const rows = players.map((p, i) => {
    const row = { room_id: room.id, player_name: p.player_name, color: cfg.colors[i], is_host: i === 0 };
    if (p.user_id) row.user_id = p.user_id;
    return row;
  });
  const { error: playersError } = await supabase.from('wall_baduk_players').insert(rows);
  if (playersError) {
    await deleteRoom(room.id);
    throw new Error('플레이어 등록에 실패했습니다.');
  }

  const colorMap = {};
  players.forEach((p, i) => { colorMap[p.id] = cfg.colors[i]; });

  const result = await startGame(room.id, rows, mode, colorMap[firstPlayerId] ?? null);
  if (result?.error) {
    await deleteRoom(room.id);
    throw new Error(result.error);
  }
  return { roomId: room.id, colorMap };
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

/** 배치 상태 전이 (검증은 호출 측에서) — 말 추가 후 다음 배치 차례 또는 게임 단계로 */
function applyPlacement(state, color, row, col, shape) {
  const index = state.pieces.filter(p => p.color === color && p.shape === shape).length;
  const pieceId = `${color}-${shape === 'square' ? 's' : 'c'}${index}`;
  const placeOrder = state.placeOrder ?? getModeConfig(state.mode).placeOrder;
  const nextIndex = (state.placeIndex ?? 0) + 1;
  const allDone = nextIndex >= placeOrder.length;

  return {
    ...state,
    pieces: [...state.pieces, { id: pieceId, color, shape, row, col }],
    placeIndex: nextIndex,
    currentTurn: allDone ? turnOrderOf(state)[0] : placeOrder[nextIndex],
    phase: allDone ? 'playing' : 'placing',
    turnSubPhase: 'move',
    turnNo: (state.turnNo ?? 0) + 1,
    turnDeadline: Date.now() + TURN_SECONDS * 1000,
  };
}

/**
 * 배치 단계에서 말 놓기
 *  - 2인: 사각 말만 (원형 말은 고정 위치에 미리 놓임)
 *  - 3인: 사각/원형 중 남은 종류를 골라 놓음
 * @param {string} roomId
 * @param {string} color
 * @param {number} row
 * @param {number} col
 * @param {'square' | 'circle'} shape
 */
export async function placePiece(roomId, color, row, col, shape = 'square') {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'placing') throw new Error('배치 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (!remainingShapes(state, color).includes(shape))
      throw new Error('이미 모두 배치한 말 종류입니다.');
    if (state.pieces.some(p => p.row === row && p.col === col))
      throw new Error('이미 말이 있는 칸입니다.');

    await updateGameState(roomId, applyPlacement(state, color, row, col, shape));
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
 * 3인 모드에서 벽 부수기가 남아 있으면 경로의 벽 하나를 부수고 지나갈 수 있다.
 * @param {string[]} path - 이동 방향 목록 (예: ['up', 'right']). 빈 배열 = 제자리
 */
export async function movePiece(roomId, color, pieceId, path) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'move') throw new Error('이동 단계가 아닙니다.');

    const piece = state.pieces.find(p => p.id === pieceId);
    if (!piece) throw new Error('해당 말을 찾을 수 없습니다.');
    if (piece.color !== color) throw new Error('자신의 말만 이동할 수 있습니다.');

    const move = resolvePath(
      state.pieces, state.walls, pieceId, path, state.boardSize, canBreakWall(state, color)
    );
    if (!move) throw new Error('유효하지 않은 이동입니다.');

    const newPieces = state.pieces.map(p =>
      p.id === pieceId ? { ...p, row: move.row, col: move.col } : p
    );

    let newState = {
      ...state,
      pieces: newPieces,
      turnSubPhase: 'wall',
      movedPieceId: pieceId,
    };

    if (move.breakWall) {
      newState.walls = state.walls.filter(w => w !== move.breakWall);
      newState.wallBreakUsed = { ...state.wallBreakUsed, [color]: true };
    }

    // 이동한 말 주변에 벽을 세울 면이 하나도 없으면 벽 없이 턴 종료
    const movedPiece = newPieces.find(p => p.id === pieceId);
    if (getWallOptions(newState.walls, movedPiece, newState.boardSize).length === 0) {
      newState = finishTurnWithWall(newState, null);
    }

    await updateGameState(roomId, newState);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 게임 단계 — 벽 설치
// ─────────────────────────────────────────

/**
 * 벽 설치 (wall 서브페이즈) — 방금 이동한 말의 빈 면에만 가능
 * @param {string} wallKey - 예: 'r2c3-right', 'r3c2-down'
 */
export async function placeWall(roomId, color, wallKey) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');

    if (state.phase !== 'playing') throw new Error('게임 단계가 아닙니다.');
    if (state.currentTurn !== color) throw new Error('당신의 차례가 아닙니다.');
    if (state.turnSubPhase !== 'wall') throw new Error('벽 설치 단계가 아닙니다.');

    const movedPiece = state.pieces.find(p => p.id === state.movedPieceId);
    if (!getWallOptions(state.walls, movedPiece, state.boardSize).includes(wallKey))
      throw new Error('방금 이동한 말의 빈 면에만 벽을 세울 수 있습니다.');

    await updateGameState(roomId, finishTurnWithWall(state, wallKey));
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}

/**
 * 턴 시간 초과 처리
 *  - 배치 단계: 남은 말 종류 중 하나를 무작위 빈 칸에 자동 배치
 *  - 게임 단계: 임의의 면에 벽을 자동 설치하고 턴을 넘김
 *    · 이동 전이면: 벽을 세울 수 있는 내 말 하나를 무작위로 골라 그 주변에 설치 (말은 이동하지 않음)
 *    · 이동 후면: 이동한 말 주변에 무작위 설치
 * 여러 클라이언트가 동시에 호출해도 turnNo 조건부 업데이트로 한 번만 반영된다.
 * @param {string} roomId
 * @param {number} turnNo - 호출 시점에 클라이언트가 본 턴 번호
 */
export async function timeoutTurn(roomId, turnNo) {
  try {
    const state = await fetchLatestState(roomId);
    if (!state) throw new Error('게임 상태를 불러올 수 없습니다.');
    const timed = state.phase === 'placing' || state.phase === 'playing';
    if (!timed || state.turnNo !== turnNo) return { ok: true, skipped: true };
    if (!state.turnDeadline || Date.now() < state.turnDeadline) return { ok: true, skipped: true };

    const writeIfSameTurn = async (newState) => {
      const { error } = await supabase
        .from('wall_baduk_rooms')
        .update({ game_state: newState })
        .eq('id', roomId)
        .eq('game_state->>turnNo', String(turnNo));
      if (error) throw error;
    };

    if (state.phase === 'placing') {
      const color = state.currentTurn;
      const shape = pickRandom(remainingShapes(state, color));
      const empty = [];
      for (let r = 0; r < state.boardSize; r++)
        for (let c = 0; c < state.boardSize; c++)
          if (!state.pieces.some(p => p.row === r && p.col === c)) empty.push([r, c]);
      if (!shape || empty.length === 0) return { ok: true, skipped: true };
      const [row, col] = pickRandom(empty);
      await writeIfSameTurn(applyPlacement(state, color, row, col, shape));
      return { ok: true };
    }

    let candidates;
    if (state.turnSubPhase === 'wall') {
      const moved = state.pieces.find(p => p.id === state.movedPieceId);
      candidates = getWallOptions(state.walls, moved, state.boardSize);
    } else {
      const myPieces = state.pieces.filter(p => p.color === state.currentTurn);
      const withOptions = myPieces
        .map(p => getWallOptions(state.walls, p, state.boardSize))
        .filter(opts => opts.length > 0);
      candidates = withOptions.length > 0 ? pickRandom(withOptions) : [];
    }

    const wallKey = candidates.length > 0 ? pickRandom(candidates) : null;
    await writeIfSameTurn(finishTurnWithWall(state, wallKey));
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
}
