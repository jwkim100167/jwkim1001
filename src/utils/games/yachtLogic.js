/**
 * 요트다이스 순수 로직 (미니게임천국 버전)
 * - 12칸: 1~6 / 초이스 / 포카드 / 풀하우스 / 스몰·라지 스트레이트 / 요트
 * - 상단(1~6) 합계 63 이상이면 보너스 35
 */

export const TOTAL_ROUNDS = 12;
export const MAX_ROLLS = 3;
export const BONUS_THRESHOLD = 63;
export const BONUS_SCORE = 35;

export const UPPER_CATEGORIES = [
  { key: 'ones',   name: '1 (에이스)', desc: '1이 나온 주사위의 합', face: 1 },
  { key: 'twos',   name: '2 (듀스)',   desc: '2가 나온 주사위의 합', face: 2 },
  { key: 'threes', name: '3 (트레이)', desc: '3이 나온 주사위의 합', face: 3 },
  { key: 'fours',  name: '4 (포)',     desc: '4가 나온 주사위의 합', face: 4 },
  { key: 'fives',  name: '5 (파이브)', desc: '5가 나온 주사위의 합', face: 5 },
  { key: 'sixes',  name: '6 (식스)',   desc: '6이 나온 주사위의 합', face: 6 },
];

export const LOWER_CATEGORIES = [
  { key: 'choice',        name: '초이스',          desc: '주사위 5개의 합' },
  { key: 'fourKind',      name: '포카드',          desc: '같은 눈 4개 이상 → 5개 합' },
  { key: 'fullHouse',     name: '풀하우스',        desc: '같은 눈 3개 + 2개 → 5개 합' },
  { key: 'smallStraight', name: '스몰 스트레이트', desc: '연속된 숫자 4개 → 15점' },
  { key: 'largeStraight', name: '라지 스트레이트', desc: '연속된 숫자 5개 → 30점' },
  { key: 'yacht',         name: '요트',            desc: '5개 모두 같은 눈 → 50점' },
];

export const CATEGORIES = [...UPPER_CATEGORIES, ...LOWER_CATEGORIES];
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);

function counts(dice) {
  const c = [0, 0, 0, 0, 0, 0, 0];
  dice.forEach((d) => { if (d >= 1 && d <= 6) c[d] += 1; });
  return c;
}

const sum = (dice) => dice.reduce((a, b) => a + b, 0);

function hasRun(dice, len) {
  const set = new Set(dice);
  for (let start = 1; start + len - 1 <= 6; start += 1) {
    let ok = true;
    for (let v = start; v < start + len; v += 1) {
      if (!set.has(v)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

/** 주사위 5개(1~6)로 해당 칸 점수 계산 */
export function scoreCategory(dice, key) {
  if (!Array.isArray(dice) || dice.length !== 5 || dice.some((d) => d < 1 || d > 6)) return 0;
  const c = counts(dice);
  const upper = UPPER_CATEGORIES.find((u) => u.key === key);
  if (upper) return c[upper.face] * upper.face;

  switch (key) {
    case 'choice':
      return sum(dice);
    case 'fourKind':
      return c.some((n) => n >= 4) ? sum(dice) : 0;
    case 'fullHouse': {
      const nonZero = c.filter((n) => n > 0).sort();
      return nonZero.length === 2 && nonZero[0] === 2 && nonZero[1] === 3 ? sum(dice) : 0;
    }
    case 'smallStraight':
      return hasRun(dice, 4) ? 15 : 0;
    case 'largeStraight':
      return hasRun(dice, 5) ? 30 : 0;
    case 'yacht':
      return c.some((n) => n === 5) ? 50 : 0;
    default:
      return 0;
  }
}

/** 빈칸에 대한 예상 점수 { key: score } */
export function previewScores(dice, sheet) {
  const result = {};
  CATEGORY_KEYS.forEach((key) => {
    if (sheet?.[key] == null) result[key] = scoreCategory(dice, key);
  });
  return result;
}

export function emptySheet() {
  const sheet = {};
  CATEGORY_KEYS.forEach((k) => { sheet[k] = null; });
  return sheet;
}

export function upperSum(sheet) {
  return UPPER_CATEGORIES.reduce((acc, c) => acc + (sheet?.[c.key] ?? 0), 0);
}

export function bonusScore(sheet) {
  return upperSum(sheet) >= BONUS_THRESHOLD ? BONUS_SCORE : 0;
}

export function totalScore(sheet) {
  const all = CATEGORY_KEYS.reduce((acc, k) => acc + (sheet?.[k] ?? 0), 0);
  return all + bonusScore(sheet);
}

/** held 가 true 인 주사위는 유지, 나머지는 새로 굴림 */
export function rollFive(dice, held) {
  return Array.from({ length: 5 }, (_, i) => (
    held?.[i] && dice?.[i] >= 1 ? dice[i] : Math.floor(Math.random() * 6) + 1
  ));
}

export function initYachtState(players) {
  const order = players.map((p) => String(p.id));
  const scores = {};
  order.forEach((pid) => { scores[pid] = emptySheet(); });
  return {
    selected_game: 'yacht',
    phase: 'playing',
    player_order: order,
    turn_index: 0,
    round: 1,
    dice: [0, 0, 0, 0, 0],
    held: [false, false, false, false, false],
    rolls_left: MAX_ROLLS,
    roll_seq: 0,
    scores,
    last_action: null,
    winners: [],
  };
}

export function currentPlayerId(state) {
  return state?.player_order?.[state.turn_index] ?? null;
}

function filledCount(sheet) {
  return CATEGORY_KEYS.filter((k) => sheet?.[k] != null).length;
}

function isSheetFull(sheet) {
  return filledCount(sheet) === CATEGORY_KEYS.length;
}

export function determineWinners(state) {
  const totals = state.player_order.map((pid) => totalScore(state.scores[pid]));
  const max = Math.max(...totals);
  return state.player_order.filter((_, i) => totals[i] === max);
}

/** 턴 넘기기: 고정 해제, 굴림 초기화. 모두 다 채웠으면 종료 */
export function advanceTurn(state) {
  const next = { ...state };
  next.dice = [0, 0, 0, 0, 0];
  next.held = [false, false, false, false, false];
  next.rolls_left = MAX_ROLLS;

  const order = next.player_order;
  if (order.length === 0 || order.every((pid) => isSheetFull(next.scores[pid]))) {
    next.phase = 'finished';
    next.winners = order.length ? determineWinners(next) : [];
    return next;
  }

  let idx = next.turn_index;
  for (let step = 0; step < order.length; step += 1) {
    idx = (idx + 1) % order.length;
    if (!isSheetFull(next.scores[order[idx]])) break;
  }
  next.turn_index = idx;
  next.round = Math.min(TOTAL_ROUNDS, filledCount(next.scores[order[idx]]) + 1);
  return next;
}
