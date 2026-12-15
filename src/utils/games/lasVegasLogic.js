// 라스베가스 보드게임 순수 로직 (2012 오리지널 룰 기준)
// Supabase import 없음 — 순수 함수만. 랜덤이 필요한 함수는 rng(기본 Math.random)를 받는다.

export const NEUTRAL = 'neutral';
export const DICE_PER_PLAYER = 8;
export const TOTAL_ROUNDS = 4;
export const CASINO_MIN_TOTAL = 50000;

// 공식 지폐 구성 54장
const BILL_COUNTS = {
  10000: 6, 20000: 8, 30000: 8, 40000: 6, 50000: 6,
  60000: 5, 70000: 5, 80000: 5, 90000: 5,
};

function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const sum = (arr) => arr.reduce((s, v) => s + v, 0);

/** 54장 지폐 더미를 섞어서 반환 (배열 앞쪽이 더미 맨 위) */
export function createBillDeck(rng = Math.random) {
  const deck = [];
  for (const [value, count] of Object.entries(BILL_COUNTS)) {
    for (let i = 0; i < count; i++) deck.push(Number(value));
  }
  return shuffle(deck, rng);
}

/**
 * 카지노 1~6에 더미 위에서부터 합계 5만 이상이 될 때까지 지폐를 깐다.
 * 더미가 바닥나면 있는 만큼만 깐다.
 * 반환: { casinos: { "1": { bills, placements: {} }, ... }, deck }
 */
export function dealCasinos(deck) {
  const rest = [...deck];
  const casinos = {};
  for (let c = 1; c <= 6; c++) {
    const bills = [];
    while (sum(bills) < CASINO_MIN_TOTAL && rest.length > 0) {
      bills.push(rest.shift());
    }
    bills.sort((a, b) => b - a);
    casinos[String(c)] = { bills, placements: {} };
  }
  return { casinos, deck: rest };
}

/** count개 주사위를 굴려 눈별 개수 집계 { "1": n, ... } (0인 눈 제외) */
export function rollDice(count, rng = Math.random) {
  const result = {};
  for (let i = 0; i < count; i++) {
    const face = String(Math.floor(rng() * 6) + 1);
    result[face] = (result[face] ?? 0) + 1;
  }
  return result;
}

/**
 * 카지노 하나 정산.
 * 1) 주사위 수가 같은 참가자들은 모두 제외
 * 2) 남은 참가자가 주사위 많은 순서대로 큰 지폐부터 한 장씩
 * 3) 중립이 딴 지폐와 남은 지폐는 더미 아래로
 * bills는 내림차순이어야 한다.
 * 반환: { awards: [{player_id, amount, rank}], tiedOut: [pid], toDeckBottom: number[] }
 */
export function settleCasino(bills, placements) {
  const entries = Object.entries(placements ?? {}).filter(([, n]) => n > 0);

  const byCount = {};
  for (const [pid, n] of entries) (byCount[n] ??= []).push(pid);

  const tiedOut = [];
  const ranked = [];
  for (const [n, pids] of Object.entries(byCount)) {
    if (pids.length > 1) tiedOut.push(...pids);
    else ranked.push([pids[0], Number(n)]);
  }
  ranked.sort((a, b) => b[1] - a[1]);

  const awards = [];
  const toDeckBottom = [];
  bills.forEach((amount, i) => {
    const winner = ranked[i];
    if (!winner) {
      toDeckBottom.push(amount);
      return;
    }
    awards.push({ player_id: winner[0], amount, rank: i + 1 });
    if (winner[0] === NEUTRAL) toDeckBottom.push(amount);
  });

  return { awards, tiedOut, toDeckBottom };
}

/** 플레이어 손에 남은 주사위 (자기 색 + 흰색) */
export function handTotal(state, pid) {
  return (state.dice?.[pid] ?? 0) + (state.neutral_hand?.[pid] ?? 0);
}

/** 라운드당 1인 흰 주사위 수와, 선 플레이어가 미리 굴려 둘 흰 주사위 수 */
export function neutralSetup(playerCount) {
  if (playerCount === 2) return { perPlayer: 4, prePlaced: 0 };
  if (playerCount === 3) return { perPlayer: 2, prePlaced: 2 };
  if (playerCount === 4) return { perPlayer: 2, prePlaced: 0 };
  return { perPlayer: 0, prePlaced: 0 };
}

/**
 * 라운드 시작: 주사위 재지급, 카지노 지폐 깔기, 3인 중립 선배치, 선 플레이어부터 시작.
 * state.deck, state.start_idx, state.round 가 이미 정해져 있어야 한다.
 */
export function startRound(state, rng = Math.random) {
  const s = clone(state);
  const order = s.player_order;
  const neutral = s.useNeutralDice ? neutralSetup(order.length) : { perPlayer: 0, prePlaced: 0 };

  s.dice = {};
  s.neutral_hand = {};
  for (const pid of order) {
    s.dice[pid] = DICE_PER_PLAYER;
    s.neutral_hand[pid] = neutral.perPlayer;
  }

  const { casinos, deck } = dealCasinos(s.deck);
  s.casinos = casinos;
  s.deck = deck;

  s.pre_placed = null;
  if (neutral.prePlaced > 0) {
    const roll = rollDice(neutral.prePlaced, rng);
    for (const [face, n] of Object.entries(roll)) {
      s.casinos[face].placements[NEUTRAL] = (s.casinos[face].placements[NEUTRAL] ?? 0) + n;
    }
    s.pre_placed = { player_id: order[s.start_idx], results: roll };
  }

  s.phase = 'playing';
  s.current_player = order[s.start_idx];
  s.current_roll = null;
  s.finished_players = [];
  s.round_results = null;
  return s;
}

/**
 * 초기 게임 state 생성
 * players: [{ id, name }, ...]
 * options: { useNeutralDice?: boolean }
 */
export function initLasVegasState(players, options = {}, rng = Math.random) {
  const player_order = shuffle(players.map((p) => String(p.id)), rng);
  const useNeutralDice = !!options.useNeutralDice && player_order.length <= 4;

  const scores = {};
  const won = {};
  for (const pid of player_order) {
    scores[pid] = 0;
    won[pid] = [];
  }

  return startRound({
    selected_game: 'lasvegas',
    round: 1,
    player_order,
    start_idx: 0,
    scores,
    won,
    deck: createBillDeck(rng),
    useNeutralDice,
  }, rng);
}

/** 현재 플레이어의 손 주사위(자기 색 + 흰색)를 굴린다 */
export function rollForCurrent(state, rng = Math.random) {
  const s = clone(state);
  const pid = s.current_player;
  s.current_roll = {
    player_id: pid,
    results: rollDice(s.dice[pid] ?? 0, rng),
    neutral: rollDice(s.neutral_hand?.[pid] ?? 0, rng),
  };
  return s;
}

/** 굴린 결과에서 face를 고를 수 있는지 (자기 색이든 흰색이든 1개 이상) */
export function canChooseFace(roll, face) {
  const key = String(face);
  return ((roll?.results?.[key] ?? 0) + (roll?.neutral?.[key] ?? 0)) > 0;
}

/** 라운드 종료 여부 */
export function isRoundOver(state) {
  return state.player_order.every((pid) => handTotal(state, pid) === 0);
}

/** 다음 플레이어로 턴 이동 (손 주사위가 없는 사람은 건너뜀) */
export function advanceTurnLV(state) {
  const s = { ...state };
  const order = s.player_order;
  const currentIdx = order.indexOf(s.current_player);
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(currentIdx + step) % order.length];
    if (handTotal(s, candidate) > 0) {
      s.current_player = candidate;
      return s;
    }
  }
  return s;
}

/**
 * 고른 숫자의 주사위(자기 색 + 흰색)를 모두 같은 번호 카지노에 놓는다.
 * 라운드가 끝나면 정산까지 한다.
 * 반환: 새 state, 또는 { error }
 */
export function placeDice(state, face) {
  const key = String(face);
  if (state.phase !== 'playing') return { error: '게임 진행 중이 아닙니다.' };
  if (!state.current_roll) return { error: '주사위를 먼저 굴려주세요.' };
  if (!canChooseFace(state.current_roll, key)) return { error: '유효하지 않은 선택입니다.' };

  let s = clone(state);
  const pid = s.current_player;
  const own = s.current_roll.results?.[key] ?? 0;
  const white = s.current_roll.neutral?.[key] ?? 0;
  const placements = s.casinos[key].placements;

  if (own > 0) placements[pid] = (placements[pid] ?? 0) + own;
  if (white > 0) placements[NEUTRAL] = (placements[NEUTRAL] ?? 0) + white;
  s.dice[pid] -= own;
  if (s.neutral_hand) s.neutral_hand[pid] = (s.neutral_hand[pid] ?? 0) - white;
  s.last_move = { player_id: pid, casino: key, own, neutral: white };
  s.current_roll = null;

  if (handTotal(s, pid) === 0 && !s.finished_players.includes(pid)) s.finished_players.push(pid);

  if (isRoundOver(s)) return settleRound(s);
  return advanceTurnLV(s);
}

/**
 * 숫자를 골랐을 때의 미리보기: 놓일 카지노, 놓은 뒤 예상 순위와 예상 지폐, 동점 제외 여부.
 */
export function previewPlacement(state, face) {
  const key = String(face);
  const roll = state.current_roll;
  if (!roll || !canChooseFace(roll, key)) return null;
  const pid = state.current_player;
  const own = roll.results?.[key] ?? 0;
  const white = roll.neutral?.[key] ?? 0;
  const casino = state.casinos[key];
  const placements = { ...casino.placements };
  if (own > 0) placements[pid] = (placements[pid] ?? 0) + own;
  if (white > 0) placements[NEUTRAL] = (placements[NEUTRAL] ?? 0) + white;

  const result = settleCasino(casino.bills, placements);
  const myAward = result.awards.find((a) => a.player_id === pid) ?? null;
  return {
    casino: key,
    own,
    neutral: white,
    placements,
    ...result,
    myAward,
    myTied: result.tiedOut.includes(pid),
  };
}

/**
 * 전체 카지노 정산. 1→6번 순서로 돌려보낼 지폐를 더미 아래에 붙인다.
 * 반환: phase = 'round_end' 인 새 state
 */
export function settleRound(state) {
  const s = clone(state);
  s.won ??= {};
  const round_results = {};

  for (let c = 1; c <= 6; c++) {
    const key = String(c);
    const casino = s.casinos[key];
    const result = settleCasino(casino.bills, casino.placements);
    round_results[key] = { bills: casino.bills, placements: casino.placements, ...result };

    for (const award of result.awards) {
      if (award.player_id === NEUTRAL) continue;
      (s.won[award.player_id] ??= []).push(award.amount);
      s.scores[award.player_id] = (s.scores[award.player_id] ?? 0) + award.amount;
    }
    s.deck = [...(s.deck ?? []), ...result.toDeckBottom];
  }

  s.round_results = round_results;
  s.phase = 'round_end';
  return s;
}

/** 라운드 결과 확인 후: 다음 라운드 시작 또는 게임 종료 */
export function nextRound(state, rng = Math.random) {
  const s = clone(state);
  if (s.round >= TOTAL_ROUNDS) {
    s.phase = 'finished';
    s.current_roll = null;
    s.winners = determineWinners(s.scores, s.player_order, s.won);
    return s;
  }
  s.round += 1;
  s.start_idx = ((s.start_idx ?? 0) + 1) % s.player_order.length;
  return startRound(s, rng);
}

/**
 * 최종 우승자: 금액 → 지폐 장수 → 공동 우승
 * 반환: string[] (player_id 배열)
 */
export function determineWinners(scores, playerOrder, won = {}) {
  const key = (id) => [scores[id] ?? 0, won?.[id]?.length ?? 0];
  let best = null;
  for (const id of playerOrder) {
    const [m, c] = key(id);
    if (!best || m > best[0] || (m === best[0] && c > best[1])) best = [m, c];
  }
  return playerOrder.filter((id) => {
    const [m, c] = key(id);
    return m === best[0] && c === best[1];
  });
}

/** 최종 순위 정렬 (금액 → 지폐 장수) */
export function rankPlayers(scores, playerOrder, won = {}) {
  return [...playerOrder].sort((a, b) =>
    (scores[b] ?? 0) - (scores[a] ?? 0) || (won?.[b]?.length ?? 0) - (won?.[a]?.length ?? 0));
}
