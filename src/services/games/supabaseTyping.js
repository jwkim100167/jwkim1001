/**
 * 타자연습 게임 Supabase 서비스
 *
 * 필요한 SQL (SQL Editor에서 실행):
 *
 * CREATE TABLE typing_rooms (
 *   id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
 *   code TEXT UNIQUE NOT NULL,
 *   status TEXT DEFAULT 'waiting',
 *   game_state JSONB DEFAULT NULL,
 *   created_at TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * CREATE TABLE typing_players (
 *   id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
 *   room_id uuid REFERENCES typing_rooms(id) ON DELETE CASCADE,
 *   player_name TEXT NOT NULL,
 *   user_id uuid DEFAULT NULL,
 *   is_host BOOLEAN DEFAULT FALSE,
 *   joined_at TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * ALTER TABLE typing_rooms DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE typing_players DISABLE ROW LEVEL SECURITY;
 *
 * ALTER PUBLICATION supabase_realtime ADD TABLE typing_players;
 * ALTER PUBLICATION supabase_realtime ADD TABLE typing_rooms;
 */

import { supabase } from '../../supabaseClient';
import { PIECES, COLOR_CORNERS, TWO_PLAYER_PAIRS } from '../../data/games/blokusPieces';
import { generatePersonWithHints, buildNamePattern } from './turneyKiaAI';
import { initGame } from '../../utils/games/cobraGameLogic';
import * as cobraService from './supabaseCobra';
import { createRoomWithPlayers as createWallBadukRoom, deleteRoom as deleteWallBadukRoom } from './supabaseWallBaduk';
import {
  dealCards as halliDeal,
  checkBellCondition,
  collectCards as halliCollect,
  penalizeWrongBell,
  discardTopCards as halliDiscard,
  advanceTurn as halliAdvanceTurn,
} from '../../utils/games/halliGalliGameLogic';
import {
  initLasVegasState,
  rollForCurrent,
  placeDice as lasVegasPlace,
  nextRound as lasVegasNextRound,
} from '../../utils/games/lasVegasLogic';
import {
  initYachtState,
  rollFive as yachtRollFive,
  scoreCategory as yachtScoreCategory,
  advanceTurn as yachtAdvanceTurn,
  currentPlayerId as yachtCurrentPlayerId,
  determineWinners as yachtDetermineWinners,
  CATEGORY_KEYS as YACHT_CATEGORY_KEYS,
  MAX_ROLLS as YACHT_MAX_ROLLS,
} from '../../utils/games/yachtLogic';
import {
  initConconconState,
  advanceTo as conconconAdvanceTo,
  applyChoose as conconconApplyChoose,
  removePlayer as conconconRemove,
  hasDueEvent as conconconHasDueEvent,
} from '../../utils/games/conconconLogic';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 6;
const TURNEYIA_REAL_CATEGORIES = ['celebrity', 'athlete', 'character'];
function resolveTurneyiaCategory(cat) {
  return cat === 'random'
    ? TURNEYIA_REAL_CATEGORIES[Math.floor(Math.random() * TURNEYIA_REAL_CATEGORIES.length)]
    : cat;
}

function generateCode() {
  let code = '';
  for (let i = 0; i < 6; i++)
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

async function getUniqueCode() {
  for (let attempts = 0; attempts < 10; attempts++) {
    const code = generateCode();
    const { data } = await supabase.from('typing_rooms').select('id').eq('code', code).single();
    if (!data) return code;
  }
  throw new Error('코드 생성에 실패했습니다. 다시 시도해주세요.');
}

async function fetchLatestState(roomId) {
  const { data, error } = await supabase
    .from('typing_rooms')
    .select('game_state')
    .eq('id', roomId)
    .single();
  if (error) throw error;
  return data.game_state;
}

async function updateGameState(roomId, gameState) {
  const { error } = await supabase
    .from('typing_rooms')
    .update({ game_state: gameState })
    .eq('id', roomId);
  if (error) throw error;
}

// ─────────────────────────────────────────
// 방 관리
// ─────────────────────────────────────────

export async function createRoom(hostName, userId = null) {
  const code = await getUniqueCode();

  const { data: room, error: roomError } = await supabase
    .from('typing_rooms')
    .insert({ code, status: 'waiting' })
    .select()
    .single();
  if (roomError) throw new Error('방 생성에 실패했습니다.');

  const playerRow = { room_id: room.id, player_name: hostName, is_host: true };
  if (userId) playerRow.user_id = userId;

  const { data: player, error: playerError } = await supabase
    .from('typing_players')
    .insert(playerRow)
    .select()
    .single();
  if (playerError) throw new Error('플레이어 등록에 실패했습니다.');

  return { room, player };
}

export async function joinRoom(code, playerName, userId = null) {
  const { data: room, error: roomError } = await supabase
    .from('typing_rooms')
    .select('*')
    .eq('code', code.toUpperCase().trim())
    .eq('status', 'waiting')
    .single();
  if (roomError || !room) throw new Error('방을 찾을 수 없습니다. 코드를 확인해주세요.');

  const { count } = await supabase
    .from('typing_players')
    .select('id', { count: 'exact', head: true })
    .eq('room_id', room.id);
  if (count >= MAX_PLAYERS) throw new Error(`방이 가득 찼습니다. (최대 ${MAX_PLAYERS}명)`);

  const joinRow = { room_id: room.id, player_name: playerName, is_host: false };
  if (userId) joinRow.user_id = userId;

  const { data: player, error: playerError } = await supabase
    .from('typing_players')
    .insert(joinRow)
    .select()
    .single();
  if (playerError) throw new Error('입장에 실패했습니다.');

  return { room, player };
}

export async function getRoomPlayers(roomId) {
  const { data, error } = await supabase
    .from('typing_players')
    .select('*')
    .eq('room_id', roomId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function getRoomData(roomId) {
  const { data, error } = await supabase
    .from('typing_rooms')
    .select('*')
    .eq('id', roomId)
    .single();
  if (error) throw error;
  return data;
}

export async function leaveRoom(playerId) {
  const { error } = await supabase.from('typing_players').delete().eq('id', playerId);
  if (error) console.error('leaveRoom error:', error);
}

export async function deleteRoom(roomId) {
  await supabase.from('typing_rooms').delete().eq('id', roomId);
}

export async function promoteToHost(playerId) {
  const { error } = await supabase
    .from('typing_players')
    .update({ is_host: true })
    .eq('id', playerId);
  if (error) console.error('promoteToHost error:', error);
}

// ─────────────────────────────────────────
// 게임 상태 관리
// ─────────────────────────────────────────

/** 게임 시작 - 단어 목록과 옵션을 받아 game_state 저장 */
export async function startGame(roomId, words, options = {}) {
  const { error } = await supabase
    .from('typing_rooms')
    .update({
      status: 'playing',
      game_state: {
        phase: 'playing',
        started_at: Date.now(),
        words,
        scores: {},
        options,
      },
    })
    .eq('id', roomId);
  if (error) throw new Error('게임 시작에 실패했습니다.');
}

/** 단어 획득 - 레이스 컨디션 방지: 최신 state fetch 후 업데이트 */
export async function captureWord(roomId, wordId, playerId, playerName) {
  const gameState = await fetchLatestState(roomId);
  if (!gameState || gameState.phase !== 'playing') return;

  const word = gameState.words[wordId];
  if (!word || word.capturedBy !== null) {
    // 이미 다른 플레이어가 획득
    throw new Error('already_captured');
  }

  const newWords = gameState.words.map((w, i) =>
    i === wordId ? { ...w, capturedBy: playerId, capturedBy_name: playerName } : w
  );

  const newScores = { ...gameState.scores };
  newScores[playerId] = (newScores[playerId] || 0) + word.points;

  const allCaptured = newWords.every(w => w.capturedBy !== null);

  await updateGameState(roomId, {
    ...gameState,
    words: newWords,
    scores: newScores,
    phase: allCaptured ? 'ended' : 'playing',
  });
}

/** 다시 하기 - 대기실로 리셋 */
export async function resetToWaiting(roomId) {
  const { error } = await supabase
    .from('typing_rooms')
    .update({ status: 'waiting', game_state: null })
    .eq('id', roomId);
  if (error) throw error;
}

/** 벽바둑 종료/나가기 → 모두 대기실로 복귀하고 연결된 벽바둑 방 삭제 */
export async function wallBadukBackToRoom(roomId, wbRoomId) {
  await resetToWaiting(roomId);
  if (wbRoomId) await deleteWallBadukRoom(wbRoomId);
}

// ─────────────────────────────────────────
// 실시간 구독
// ─────────────────────────────────────────

export function subscribeToRoom(roomId, onUpdate, onRoomDeleted) {
  return supabase
    .channel(`typing-room-${roomId}`)
    .on('postgres_changes',
      { event: '*', schema: 'public', table: 'typing_players', filter: `room_id=eq.${roomId}` },
      onUpdate
    )
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'typing_rooms', filter: `id=eq.${roomId}` },
      onUpdate
    )
    .on('postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'typing_rooms', filter: `id=eq.${roomId}` },
      () => onRoomDeleted?.()
    )
    .subscribe();
}

export function unsubscribeFromRoom(channel) {
  if (channel) supabase.removeChannel(channel);
}

export { MAX_PLAYERS };

// ─────────────────────────────────────────
// 내부 헬퍼 (블로커스)
// ─────────────────────────────────────────

function _shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function _blokusAdvanceTurn(state) {
  const order = state.turn_order;
  const passed = [...state.passed];
  let idx = state.turn_index;
  if (passed.length >= order.length) return { nextIndex: idx, nextPassed: passed };
  let next = (idx + 1) % order.length;
  let loops = 0;
  while (passed.includes(order[next]) && loops < order.length) {
    next = (next + 1) % order.length;
    loops++;
  }
  return { nextIndex: next, nextPassed: passed };
}

function _blokusCalcScores(state) {
  const scores = {};
  for (const color of state.turn_order) {
    const remaining = state.remaining[color];
    let penalty = 0;
    let usedAll = true;
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i]) { penalty += PIECES[i].cells.length; usedAll = false; }
    }
    let score = -penalty;
    if (usedAll) {
      score += 15;
      // +5 bonus if last placed piece was the monomino (piece id 0)
      if (state.last_piece_id?.[color] === 0) score += 5;
    }
    scores[color] = score;
  }
  return scores;
}

// ─────────────────────────────────────────
// 통합 게임 시작
// ─────────────────────────────────────────

export async function startUnifiedGame(roomId, selectedGame, players, options = {}) {
  let gameState;

  if (selectedGame === 'blokus') {
    const timerSeconds = options.timerSeconds || 30;
    const n = players.length;
    const allColors = ['blue', 'yellow', 'red', 'green'];
    let assignedColors;
    if (n === 2) {
      assignedColors = _shuffle(TWO_PLAYER_PAIRS[Math.floor(Math.random() * TWO_PLAYER_PAIRS.length)]);
    } else if (n === 3) {
      const ex = allColors[Math.floor(Math.random() * allColors.length)];
      assignedColors = _shuffle(allColors.filter((c) => c !== ex));
    } else {
      assignedColors = _shuffle(allColors);
    }
    const playerColors = {};
    players.forEach((p, i) => { playerColors[p.id] = assignedColors[i]; });
    const turnOrder = _shuffle([...assignedColors]);
    const board = Array.from({ length: 20 }, () => Array(20).fill(null));
    const remaining = {};
    assignedColors.forEach((c) => { remaining[c] = Array(PIECES.length).fill(true); });
    const scores = {};
    assignedColors.forEach((c) => { scores[c] = 0; });
    const corners = {};
    assignedColors.forEach((c) => { corners[c] = COLOR_CORNERS[c]; });
    gameState = {
      selected_game: 'blokus',
      phase: 'playing',
      board, turn_order: turnOrder, turn_index: 0, passed: [],
      timer_seconds: timerSeconds, turn_started_at: new Date().toISOString(),
      corners, remaining, scores, player_colors: playerColors,
    };
  } else if (selectedGame === 'turneyia') {
    const rawCategory = options.category || 'celebrity';
    const totalRounds = options.totalRounds || 3;
    const mode = options.mode || 'static';
    const category = resolveTurneyiaCategory(rawCategory);
    const person = await generatePersonWithHints(category, [], mode);
    const namePattern = buildNamePattern(person.name);
    const scores = {};
    players.forEach((p) => { scores[p.id] = 0; });
    gameState = {
      selected_game: 'turneyia',
      phase: 'hinting', category, mode,
      random_mode: rawCategory === 'random',
      current_person: person, name_pattern: namePattern,
      hints_revealed: 1, hint_started_at: Date.now(),
      answers: {}, current_hint_submissions: {}, correct_player_id: null,
      scores, round: 1, total_rounds: totalRounds, used_persons: [person.name],
    };
  } else if (selectedGame === 'halligalli') {
    const playerIds = _shuffle(players.map((p) => p.id));
    const { decks, top_cards } = halliDeal(playerIds);
    const card_counts = {};
    playerIds.forEach((id) => { card_counts[id] = decks[id].length; });
    gameState = {
      selected_game: 'halligalli',
      phase: 'playing',
      decks,
      top_cards,
      turn_order: playerIds,
      turn_index: 0,
      turn_started_at: Date.now(),
      last_flip_at: null,
      bell_winner: null,
      second_bell_winner: null,
      bell_window_closes_at: null,
      bell_correct: null,
      card_counts,
      eliminated: [],
      options: {
        secondPlace: options.secondPlace ?? false,
        autoFlip: options.autoFlip ?? false,
        autoFlipSeconds: options.autoFlipSeconds ?? 5,
      },
    };
  } else if (selectedGame === 'cobra') {
    const cobraOptions = { specialCards: options.specialCards ?? true };
    const rawState = initGame(players, cobraOptions);
    const userIdMap = {};
    players.forEach((p) => { if (p.user_id) userIdMap[p.id] = p.user_id; });
    gameState = { selected_game: 'cobra', ...rawState, user_id_map: userIdMap };
  } else if (selectedGame === 'lasvegas') {
    const playerList = players.map(p => ({ id: String(p.id), name: p.player_name }));
    gameState = initLasVegasState(playerList, options ?? {});
  } else if (selectedGame === 'yacht') {
    gameState = initYachtState(players);
  } else if (selectedGame === 'conconcon') {
    await syncServerClock();
    gameState = initConconconState(players, serverNow());
  } else if (selectedGame === 'wallbaduk' || selectedGame === 'wallbaduk3') {
    // 실제 게임 진행은 wall_baduk_rooms 에서, typing_rooms 에는 연결 정보만 저장
    const mode = selectedGame === 'wallbaduk3' ? 3 : 2;
    const { roomId: wbRoomId, colorMap } = await createWallBadukRoom(players, mode, options.firstPlayerId ?? null);
    gameState = { selected_game: selectedGame, phase: 'playing', wb_room_id: wbRoomId, wb_colors: colorMap };
  } else {
    throw new Error('알 수 없는 게임입니다.');
  }

  const { error } = await supabase
    .from('typing_rooms')
    .update({ game_state: gameState, status: 'playing' })
    .eq('id', roomId);
  if (error) throw error;
}

// ─────────────────────────────────────────
// 블로커스 액션 (typing_rooms)
// ─────────────────────────────────────────

export async function blokusPlacePiece(roomId, color, pieceId, cells) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (state.phase !== 'playing') return;
  if (state.turn_order[state.turn_index] !== color) throw new Error('지금 내 차례가 아닙니다.');
  cells.forEach(([r, c]) => { state.board[r][c] = color; });
  state.remaining[color][pieceId] = false;
  if (!state.last_piece_id) state.last_piece_id = {};
  state.last_piece_id[color] = pieceId;
  const { nextIndex, nextPassed } = _blokusAdvanceTurn(state);
  state.turn_index = nextIndex;
  state.passed = nextPassed;
  state.turn_started_at = new Date().toISOString();
  if (state.passed.length >= state.turn_order.length) {
    state.phase = 'ended';
    state.scores = _blokusCalcScores(state);
  }
  await updateGameState(roomId, state);
}

export async function blokusPassTurn(roomId, color) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (state.phase !== 'playing') return;
  if (state.turn_order[state.turn_index] !== color) return;
  if (!state.passed.includes(color)) state.passed.push(color);
  const { nextIndex, nextPassed } = _blokusAdvanceTurn(state);
  state.turn_index = nextIndex;
  state.passed = nextPassed;
  state.turn_started_at = new Date().toISOString();
  if (state.passed.length >= state.turn_order.length) {
    state.phase = 'ended';
    state.scores = _blokusCalcScores(state);
  }
  await updateGameState(roomId, state);
}

export async function blokusAutoPass(roomId, color, expectedTurnStartedAt) {
  const state = await fetchLatestState(roomId);
  if (!state || state.phase !== 'playing') return;
  if (state.turn_started_at !== expectedTurnStartedAt) return;
  if (state.turn_order[state.turn_index] !== color) return;
  await blokusPassTurn(roomId, color);
}

// ─────────────────────────────────────────
// 터이네키아 액션 (typing_rooms)
// ─────────────────────────────────────────

export async function turneyiaRevealNextHint(roomId, gameState) {
  const next = gameState.hints_revealed + 1;
  const maxHints = gameState.current_person.hints.length;
  if (next > maxHints) {
    await updateGameState(roomId, { ...gameState, phase: 'reveal', correct_player_id: null });
  } else {
    await updateGameState(roomId, {
      ...gameState, hints_revealed: next,
      hint_started_at: Date.now(), current_hint_submissions: {},
    });
  }
}

export async function turneyiaSubmitAnswer(roomId, playerId, answer) {
  const gameState = await fetchLatestState(roomId);
  if (!gameState || gameState.phase !== 'hinting') return;
  if (gameState.current_hint_submissions?.[playerId]) return;

  const personName = gameState.current_person?.name || '';
  const isPass = answer === '__PASS__';
  const correct = !isPass && answer.toLowerCase().replace(/\s/g, '').includes(
    personName.toLowerCase().replace(/\s/g, '')
  );

  const newSubmissions = { ...(gameState.current_hint_submissions || {}), [playerId]: correct ? 'correct' : (isPass ? 'pass' : 'wrong') };
  const newAnswers = { ...(gameState.answers || {}), [playerId]: answer };
  let newCorrectId = gameState.correct_player_id;
  let newScores = { ...(gameState.scores || {}) };
  let newPhase = gameState.phase;

  let correctAtHint = gameState.correct_at_hint ?? null;
  if (correct && !newCorrectId) {
    newCorrectId = playerId;
    correctAtHint = gameState.hints_revealed;
    const maxHints = gameState.current_person.hints.length;
    const scoreGain = Math.max(1, maxHints - gameState.hints_revealed + 1);
    newScores[playerId] = (newScores[playerId] || 0) + scoreGain;
    newPhase = 'reveal';
  }

  await updateGameState(roomId, {
    ...gameState, phase: newPhase,
    answers: newAnswers, current_hint_submissions: newSubmissions,
    correct_player_id: newCorrectId, scores: newScores,
    correct_at_hint: correctAtHint,
  });

  return correct ? 'correct' : 'wrong';
}

export async function turneyiaRevealAnswer(roomId, gameState) {
  await updateGameState(roomId, { ...gameState, phase: 'reveal', correct_player_id: null });
}

export async function turneyiaNextRound(roomId, gameState) {
  const usedPersons = gameState.used_persons || [];
  const category = gameState.random_mode
    ? resolveTurneyiaCategory('random')
    : gameState.category;
  const person = await generatePersonWithHints(category, usedPersons, gameState.mode || 'static');
  const namePattern = buildNamePattern(person.name);
  await updateGameState(roomId, {
    ...gameState, phase: 'hinting',
    category,
    current_person: person, name_pattern: namePattern,
    hints_revealed: 1, hint_started_at: Date.now(),
    current_hint_submissions: {}, answers: {}, correct_player_id: null,
    correct_at_hint: null,
    round: gameState.round + 1, used_persons: [...usedPersons, person.name],
  });
}

export async function turneyiaEndGame(roomId, gameState) {
  await updateGameState(roomId, { ...gameState, phase: 'ended' });
}

// ─────────────────────────────────────────
// 코브라 액션 래퍼 (typing_rooms)
// ─────────────────────────────────────────

export const cobraPeekCard = (roomId, playerId, cardIndex) =>
  cobraService.peekCard(roomId, playerId, cardIndex, 'typing_rooms');
export const cobraDrawFromDeck = (roomId, playerId, gameState) =>
  cobraService.drawFromDeck(roomId, playerId, gameState, 'typing_rooms');
export const cobraDiscardDrawn = (roomId, playerId, gameState) =>
  cobraService.discardDrawn(roomId, playerId, gameState, 'typing_rooms');
export const cobraSwapWithHand = (roomId, playerId, handIndex, gameState) =>
  cobraService.swapWithHand(roomId, playerId, handIndex, gameState, 'typing_rooms');
export const cobraMatchAndDiscard = (roomId, playerId, handIndex, gameState) =>
  cobraService.matchAndDiscard(roomId, playerId, handIndex, gameState, 'typing_rooms');
export const cobraTakeFromDiscard = (roomId, playerId, handIndex, gameState) =>
  cobraService.takeFromDiscard(roomId, playerId, handIndex, gameState, 'typing_rooms');
export const cobraSeonjeomInterrupt = (roomId, playerId, handIndex, gameState) =>
  cobraService.seonjeomInterrupt(roomId, playerId, handIndex, gameState, 'typing_rooms');
export const cobraResolveSpecialPeek = (roomId, initiatorId, targetPlayerId, cardIdx, gameState) =>
  cobraService.resolveSpecialPeek(roomId, initiatorId, targetPlayerId, cardIdx, gameState, 'typing_rooms');
export const cobraResolveSpecialSwap = (roomId, initiatorId, p1Id, p1Idx, p2Id, p2Idx, gameState) =>
  cobraService.resolveSpecialSwap(roomId, initiatorId, p1Id, p1Idx, p2Id, p2Idx, gameState, 'typing_rooms');
export const cobraSkipSpecialAbility = (roomId, playerId, gameState) =>
  cobraService.skipSpecialAbility(roomId, playerId, gameState, 'typing_rooms');
export const cobraCallCobra = (roomId, playerId, gameState) =>
  cobraService.callCobra(roomId, playerId, gameState, 'typing_rooms');

// ─────────────────────────────────────────
// 할리갈리 액션 (typing_rooms)
// ─────────────────────────────────────────
/*
 * Supabase SQL Editor에서 실행 (벨 동시성 처리):
 *
 * CREATE OR REPLACE FUNCTION ring_halligalli_bell(
 *   p_room_id uuid, p_player_id text
 * ) RETURNS text AS $$
 * DECLARE v_gs jsonb; v_window bigint := 1500;
 * BEGIN
 *   SELECT game_state INTO v_gs FROM typing_rooms WHERE id = p_room_id FOR UPDATE;
 *   IF v_gs->>'phase' = 'playing' AND v_gs->'bell_winner' IS NULL THEN
 *     v_gs := jsonb_set(v_gs, '{phase}', '"bell_resolving"');
 *     v_gs := jsonb_set(v_gs, '{bell_winner}', to_jsonb(p_player_id));
 *     IF (v_gs->'options'->'secondPlace')::boolean THEN
 *       v_gs := jsonb_set(v_gs, '{bell_window_closes_at}',
 *         to_jsonb(EXTRACT(EPOCH FROM NOW())*1000 + v_window));
 *     END IF;
 *     UPDATE typing_rooms SET game_state = v_gs WHERE id = p_room_id;
 *     RETURN 'first';
 *   END IF;
 *   IF v_gs->>'phase' = 'bell_resolving'
 *     AND (v_gs->'options'->'secondPlace')::boolean
 *     AND v_gs->'second_bell_winner' IS NULL
 *     AND v_gs->>'bell_winner' != p_player_id
 *     AND EXTRACT(EPOCH FROM NOW())*1000 < (v_gs->>'bell_window_closes_at')::bigint
 *   THEN
 *     v_gs := jsonb_set(v_gs, '{second_bell_winner}', to_jsonb(p_player_id));
 *     UPDATE typing_rooms SET game_state = v_gs WHERE id = p_room_id;
 *     RETURN 'second';
 *   END IF;
 *   RETURN 'late';
 * END;
 * $$ LANGUAGE plpgsql;
 */

export async function halligalliFlipCard(roomId, playerId) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (!state || state.phase !== 'playing') return;
  if (state.turn_order[state.turn_index] !== playerId) return;

  if (state.decks[playerId].length > 0) {
    const card = state.decks[playerId].shift();
    state.top_cards[playerId] = card;
  }
  // 덱이 비어도 top_card가 있으면 계속 참여 (탈락 아님)
  // 탈락 체크는 bell resolve 시 처리

  const next = halliAdvanceTurn(state, state.turn_index);
  state.turn_index = next;
  state.last_flip_at = Date.now();
  state.turn_started_at = Date.now();
  await updateGameState(roomId, state);
}

export async function halligalliRingBell(roomId, playerId) {
  const { data, error } = await supabase.rpc('ring_halligalli_bell', {
    p_room_id: roomId,
    p_player_id: playerId,
  });
  if (error) {
    console.error('ring_halligalli_bell RPC 실패:', error);
    return 'late';
  }
  return data; // 'first' | 'second' | 'late'
}

export async function halligalliResolveBell(roomId) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (!state || state.phase !== 'bell_resolving') return;

  const correct = checkBellCondition(state.top_cards);
  const actualWinner =
    state.options?.secondPlace && state.second_bell_winner
      ? state.second_bell_winner
      : state.bell_winner;

  let newState = correct
    ? halliCollect(state, actualWinner)
    : penalizeWrongBell(state, state.bell_winner);

  newState.bell_correct = correct;
  newState.last_bell_winner_id = state.bell_winner;
  newState.last_bell_second_winner_id = state.second_bell_winner ?? null;
  newState.bell_winner = null;
  newState.second_bell_winner = null;
  newState.bell_window_closes_at = null;
  newState.last_flip_at = null;
  newState.turn_started_at = Date.now();

  const active = newState.turn_order.filter((id) => !newState.eliminated.includes(id));
  if (active.length <= 1) {
    newState.phase = 'ended';
    newState.winner_id = active[0] ?? null;
  } else {
    newState.phase = 'playing';
    // 다음 활성 플레이어부터 시작
    const prevIdx = state.turn_order.indexOf(state.bell_winner ?? state.turn_order[state.turn_index]);
    newState.turn_index = halliAdvanceTurn(newState, prevIdx);
  }

  await updateGameState(roomId, newState);
}

export async function halligalliDiscardTopCards(roomId) {
  const state = await fetchLatestState(roomId);
  if (!state || state.phase !== 'playing') return;
  if (!state.last_flip_at || Date.now() - state.last_flip_at < 10000) return;
  const newState = halliDiscard(state);
  newState.last_flip_at = null;
  newState.turn_started_at = Date.now();
  await updateGameState(roomId, newState);
}

export async function halligalliKickPlayer(roomId, playerId) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (!state || state.phase !== 'playing') return;
  if (state.eliminated.includes(playerId)) return;

  state.eliminated.push(playerId);
  const active = state.turn_order.filter(id => !state.eliminated.includes(id));

  if (active.length <= 1) {
    state.phase = 'ended';
    state.winner_id = active[0] ?? null;
  } else if (state.turn_order[state.turn_index] === playerId) {
    state.turn_index = halliAdvanceTurn(state, state.turn_index);
    state.turn_started_at = Date.now();
  }
  await updateGameState(roomId, state);
}

export async function blokusKickColor(roomId, color) {
  const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
  if (!state || state.phase !== 'playing') return;

  if (!state.passed.includes(color)) state.passed.push(color);

  if (state.turn_order[state.turn_index] === color) {
    const { nextIndex } = _blokusAdvanceTurn(state);
    state.turn_index = nextIndex;
    state.turn_started_at = new Date().toISOString();
  }

  if (state.passed.length >= state.turn_order.length) {
    state.phase = 'ended';
    state.scores = _blokusCalcScores(state);
  }
  await updateGameState(roomId, state);
}

// ─────────────────────────────────────────
// 라스베가스 액션 (typing_rooms)
// ─────────────────────────────────────────

export async function lasVegasRollDice(roomId, playerId) {
  try {
    const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    if (state.phase !== 'playing') return { error: '게임 진행 중이 아닙니다.' };
    if (state.current_player !== String(playerId)) return { error: '현재 차례가 아닙니다.' };
    if (state.current_roll !== null) return { error: '이미 주사위를 굴렸습니다.' };
    const next = rollForCurrent(state);
    await updateGameState(roomId, next);
    return next;
  } catch (e) {
    return { error: e.message };
  }
}

export async function lasVegasPlaceDice(roomId, playerId, diceValue) {
  try {
    const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    if (state.current_player !== String(playerId)) return { error: '현재 차례가 아닙니다.' };
    if (state.current_roll && state.current_roll.player_id !== String(playerId)) return { error: '현재 차례가 아닙니다.' };
    const next = lasVegasPlace(state, diceValue);
    if (next.error) return next;
    await updateGameState(roomId, next);
    return next;
  } catch (e) {
    return { error: e.message };
  }
}

export async function lasVegasShowRoundResult(roomId) {
  try {
    const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    if (state.phase !== 'round_end') return { error: '정산 중이 아닙니다.' };
    state.phase = 'round_result_shown';
    await updateGameState(roomId, state);
    return state;
  } catch (e) {
    return { error: e.message };
  }
}

export async function lasVegasInitNextRound(roomId) {
  try {
    const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    if (state.phase !== 'round_result_shown') return { error: '라운드 결과 확인 단계가 아닙니다.' };
    const next = lasVegasNextRound(state);
    await updateGameState(roomId, next);
    return next;
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 요트다이스 액션 (typing_rooms)
// ─────────────────────────────────────────

function yachtCheckTurn(state, playerId) {
  if (!state || state.selected_game !== 'yacht') return '요트다이스 진행 중이 아닙니다.';
  if (state.phase !== 'playing') return '게임 진행 중이 아닙니다.';
  if (yachtCurrentPlayerId(state) !== String(playerId)) return '현재 차례가 아닙니다.';
  return null;
}

/** 주사위 굴리기 — held(5개 boolean)인 주사위는 유지 */
export async function yachtRoll(roomId, playerId, held) {
  try {
    const state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    const err = yachtCheckTurn(state, playerId);
    if (err) return { error: err };
    if (state.rolls_left <= 0) return { error: '더 이상 굴릴 수 없습니다.' };
    const firstRoll = state.rolls_left === YACHT_MAX_ROLLS;
    const keep = firstRoll ? [false, false, false, false, false]
      : Array.from({ length: 5 }, (_, i) => Boolean(held?.[i]));
    if (keep.every(Boolean)) return { error: '모든 주사위가 고정되어 있습니다.' };
    state.held = keep;
    state.dice = yachtRollFive(state.dice, keep);
    state.rolls_left -= 1;
    state.roll_seq = (state.roll_seq ?? 0) + 1;
    await updateGameState(roomId, state);
    return state;
  } catch (e) {
    return { error: e.message };
  }
}

/** 점수 기록 — 점수는 저장된 주사위로 다시 계산 */
export async function yachtScore(roomId, playerId, category) {
  try {
    let state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    const err = yachtCheckTurn(state, playerId);
    if (err) return { error: err };
    if (state.rolls_left >= YACHT_MAX_ROLLS) return { error: '먼저 주사위를 굴려주세요.' };
    if (!YACHT_CATEGORY_KEYS.includes(category)) return { error: '알 수 없는 칸입니다.' };
    const pid = String(playerId);
    if (state.scores[pid][category] != null) return { error: '이미 기록한 칸입니다.' };
    const score = yachtScoreCategory(state.dice, category);
    state.scores[pid][category] = score;
    state.last_action = { player_id: pid, category, score, dice: state.dice };
    state = yachtAdvanceTurn(state);
    await updateGameState(roomId, state);
    return state;
  } catch (e) {
    return { error: e.message };
  }
}

/** 방장 전용: 접속이 끊긴 플레이어를 순서에서 제외 (점수판은 결과에서 빠짐) */
export async function yachtRemovePlayer(roomId, targetId) {
  try {
    let state = JSON.parse(JSON.stringify(await fetchLatestState(roomId)));
    if (!state || state.selected_game !== 'yacht' || state.phase !== 'playing') return { error: '게임 진행 중이 아닙니다.' };
    const tid = String(targetId);
    const idx = state.player_order.indexOf(tid);
    if (idx < 0) return { error: '플레이어를 찾을 수 없습니다.' };
    const wasCurrent = idx === state.turn_index;
    state.player_order.splice(idx, 1);
    delete state.scores[tid];
    if (state.player_order.length === 0) {
      state.phase = 'finished';
      state.winners = [];
    } else if (wasCurrent) {
      // 다음 사람 차례로: advanceTurn 은 turn_index+1 부터 찾으므로 한 칸 앞으로
      state.turn_index = (idx - 1 + state.player_order.length) % state.player_order.length;
      state = yachtAdvanceTurn(state);
    } else {
      if (idx < state.turn_index) state.turn_index -= 1;
      if (state.player_order.length > 0 && state.player_order.every((p) => YACHT_CATEGORY_KEYS.every((k) => state.scores[p][k] != null))) {
        state.phase = 'finished';
        state.winners = yachtDetermineWinners(state);
      }
    }
    await updateGameState(roomId, state);
    await leaveRoom(tid);
    return state;
  } catch (e) {
    return { error: e.message };
  }
}

// ─────────────────────────────────────────
// 콘콘콘 액션 (typing_rooms)
// 판정 로직: utils/games/conconconLogic.js · 서버 시계 RPC: scripts/create_conconcon_rpc.sql
// ─────────────────────────────────────────

let clockOffset = 0;   // 서버 시각 - 내 시각 (ms)
let clockSynced = false;

/** 서버 기준 현재 시각 (epoch ms) */
export function serverNow() {
  return Date.now() + clockOffset;
}

/**
 * server_now_ms() RPC로 내 시계와 서버 시계의 차이를 잰다.
 * 3번 재서 왕복 지연이 가장 짧은 값의 중간 시점 기준으로 보정한다. RPC가 없으면 내 시계를 그대로 쓴다.
 */
export async function syncServerClock(force = false) {
  if (clockSynced && !force) return clockOffset;
  let best = null;
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const { data, error } = await supabase.rpc('server_now_ms');
    const t1 = Date.now();
    if (error || data == null) {
      console.warn('server_now_ms RPC 실패 — 내 시계를 기준으로 진행합니다:', error?.message);
      break;
    }
    const rtt = t1 - t0;
    if (!best || rtt < best.rtt) best = { rtt, offset: Number(data) - (t0 + rtt / 2) };
  }
  if (best) clockOffset = Math.round(best.offset);
  clockSynced = true;
  return clockOffset;
}

/**
 * 최신 상태를 읽어 mutate(state, t)를 적용하고, version 이 그대로일 때만 저장한다.
 * 다른 사람이 먼저 저장했으면 다시 읽어 최대 5번 재시도. mutate 가 null 을 돌려주면 저장하지 않는다.
 */
async function conconconWrite(roomId, mutate, atMs = null) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = await fetchLatestState(roomId);
    if (!state || state.selected_game !== 'conconcon') return { error: '콘콘콘 진행 중이 아닙니다.' };
    // atMs: 사용자가 누른 시각(서버 기준). 이미 처리된 시각보다 앞설 수는 없다
    const t = Math.max(atMs ?? serverNow(), state.resolved_at ?? 0);
    const next = mutate(state, t);
    if (!next) return { ok: true, skipped: true };
    if (next.error) return next;
    next.version = (state.version ?? 0) + 1;
    const { data, error } = await supabase
      .from('typing_rooms')
      .update({ game_state: next })
      .eq('id', roomId)
      .eq('game_state->>version', String(state.version ?? 0))
      .select('id');
    if (error) return { error: error.message };
    if (data?.length) return { ok: true, state: next };
  }
  return { error: '동시에 너무 많은 요청이 몰렸습니다. 다시 시도해주세요.' };
}

/**
 * 목적지 선택 — 카운트가 0일 때만 반영된다
 * @param {number} [atMs] - 누른 시각(서버 기준). 네트워크 지연만큼 늦게 출발하지 않도록 사용
 */
export async function conconconChoose(roomId, playerId, target, atMs = null) {
  try {
    return await conconconWrite(roomId, (state, t) => {
      const res = conconconApplyChoose(conconconAdvanceTo(state, t), String(playerId), target, t);
      return res.state ?? { error: res.error };
    }, atMs == null ? null : Math.min(atMs, serverNow()));
  } catch (e) {
    return { error: e.message };
  }
}

/** 도착·귀환·종료 시각이 지났으면 반영 (여러 명이 불러도 한 번만 저장) */
export async function conconconTick(roomId) {
  try {
    return await conconconWrite(roomId, (state, t) =>
      (conconconHasDueEvent(state, t) ? conconconAdvanceTo(state, t) : null));
  } catch (e) {
    return { error: e.message };
  }
}

/** 플레이어 이탈 — 구역 콘과 들고 있던 콘을 중앙으로 반환 */
export async function conconconRemovePlayer(roomId, playerId) {
  try {
    // 끝난 판의 결과(콘 개수)는 건드리지 않는다
    return await conconconWrite(roomId, (state, t) =>
      (state.phase === 'playing' ? conconconRemove(conconconAdvanceTo(state, t), String(playerId), t) : null));
  } catch (e) {
    return { error: e.message };
  }
}
