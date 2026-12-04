// 라스베가스 보드게임 순수 로직
// Supabase import 없음 — 순수 함수만

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// 지폐 풀
const BILL_POOL = [10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000, 90000];

/**
 * 카지노 1~6에 지폐 배분
 * 반환: { "1": { bills: [...], placements: {} }, ..., "6": ... }
 */
export function dealCasinoBills() {
  const pool = shuffle([...BILL_POOL, ...BILL_POOL, ...BILL_POOL, ...BILL_POOL]);
  // 충분한 풀: 9종 × 4 = 36장. 카지노당 최대 4장 × 6 = 24장이므로 충분
  let idx = 0;
  const casinos = {};

  for (let c = 1; c <= 6; c++) {
    const bills = [];
    // 2장 먼저 배치
    bills.push(pool[idx++]);
    bills.push(pool[idx++]);

    // 합계가 50000 미만이면 최대 4장까지 1장씩 추가
    while (bills.reduce((s, b) => s + b, 0) < 50000 && bills.length < 4) {
      bills.push(pool[idx++]);
    }

    // 내림차순 정렬
    bills.sort((a, b) => b - a);

    casinos[String(c)] = { bills, placements: {} };
  }

  return casinos;
}

/**
 * count개 주사위를 굴려 눈별 개수 집계
 * 반환: { "1": n, "3": n, ... } (0인 눈 제외)
 */
export function rollDice(count) {
  const result = {};
  for (let i = 0; i < count; i++) {
    const face = String(Math.floor(Math.random() * 6) + 1);
    result[face] = (result[face] ?? 0) + 1;
  }
  return result;
}

/**
 * 카지노 단일 정산
 * 반환: { awards: [{player_id, amount, rank}], wasted_bills: number[] }
 */
export function settleSingleCasino(casinoNum, casino) {
  const { bills, placements } = casino;

  if (Object.keys(placements).length === 0) {
    return { awards: [], wasted_bills: [...bills] };
  }

  // placements를 주사위 수 내림차순 정렬
  const sorted = Object.entries(placements).sort((a, b) => b[1] - a[1]);

  const awards = [];
  const wasted_bills = [];

  // 최대 2등 순위까지만 처리
  // billIndex: 현재 지급 대상 지폐 인덱스
  let billIndex = 0;
  let rankNum = 1;
  let i = 0;

  while (i < sorted.length && rankNum <= 2 && billIndex < bills.length) {
    const currentDice = sorted[i][1];
    // 같은 주사위 수를 가진 플레이어들 묶기
    const group = [];
    while (i < sorted.length && sorted[i][1] === currentDice) {
      group.push(sorted[i][0]);
      i++;
    }

    if (group.length === 1) {
      // 단독 → 지폐 획득
      awards.push({ player_id: group[0], amount: bills[billIndex], rank: rankNum });
      billIndex++;
    } else {
      // 동점 → 해당 순위 지폐 소멸
      wasted_bills.push(bills[billIndex]);
      billIndex++;
    }

    rankNum++;
  }

  // 지급되지 않은 나머지 지폐 소멸
  while (billIndex < bills.length) {
    wasted_bills.push(bills[billIndex]);
    billIndex++;
  }

  return { awards, wasted_bills };
}

/**
 * 전체 카지노 정산
 * 반환: 수정된 state 복사본
 */
export function settleAllCasinos(state) {
  const s = deepClone(state);
  const round_results = {};

  for (let c = 1; c <= 6; c++) {
    const key = String(c);
    const result = settleSingleCasino(key, s.casinos[key]);
    round_results[key] = result;

    for (const award of result.awards) {
      s.scores[award.player_id] = (s.scores[award.player_id] ?? 0) + award.amount;
    }
  }

  s.round_results = round_results;
  s.phase = 'round_end';

  return s;
}

/**
 * 라운드 종료 여부
 * 반환: boolean
 */
export function isRoundOver(state) {
  return state.finished_players.length === state.player_order.length;
}

/**
 * 다음 플레이어로 턴 이동 (finished_players 건너뜀)
 * 반환: 수정된 state 복사본
 */
export function advanceTurnLV(state) {
  const s = { ...state };
  const order = s.player_order;
  const currentIdx = order.indexOf(s.current_player);
  const n = order.length;

  for (let step = 1; step <= n; step++) {
    const nextIdx = (currentIdx + step) % n;
    const candidate = order[nextIdx];
    if (!s.finished_players.includes(candidate)) {
      s.current_player = candidate;
      return s;
    }
  }

  // 모두 finished인 경우 그대로 반환
  return s;
}

/**
 * 초기 게임 state 생성
 * players: [{ id, name }, ...]
 * options: { useNeutralDice?: boolean }
 */
export function initLasVegasState(players, options = {}) {
  const { useNeutralDice = false } = options;

  const player_order = shuffle(players.map((p) => p.id));

  const scores = {};
  const dice = {};
  for (const p of players) {
    scores[p.id] = 0;
    dice[p.id] = 8;
  }

  return {
    selected_game: 'lasvegas',
    phase: 'playing',
    round: 1,
    player_order,
    current_player: player_order[0],
    finished_players: [],
    scores,
    dice,
    current_roll: null,
    casinos: dealCasinoBills(),
    round_results: null,
    useNeutralDice,
  };
}

/**
 * 최종 우승자 결정 (동점 공동 우승)
 * 반환: string[] (player_id 배열)
 */
export function determineWinners(scores, playerOrder) {
  const max = Math.max(...playerOrder.map((id) => scores[id] ?? 0));
  return playerOrder.filter((id) => (scores[id] ?? 0) === max);
}
