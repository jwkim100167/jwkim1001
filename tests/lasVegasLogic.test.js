import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEUTRAL,
  createBillDeck,
  dealCasinos,
  settleCasino,
  settleRound,
  initLasVegasState,
  rollForCurrent,
  placeDice,
  previewPlacement,
  nextRound,
  determineWinners,
  handTotal,
} from '../src/utils/games/lasVegasLogic.js';

// 재현 가능한 의사 난수 (mulberry32)
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sum = (a) => a.reduce((s, v) => s + v, 0);

// ── 기획서 테스트 케이스 ──

test('A3, B3, C1 → C가 최고액 획득', () => {
  const r = settleCasino([90000, 50000], { A: 3, B: 3, C: 1 });
  assert.deepEqual(r.awards, [{ player_id: 'C', amount: 90000, rank: 1 }]);
  assert.deepEqual(r.tiedOut.sort(), ['A', 'B']);
  assert.deepEqual(r.toDeckBottom, [50000]);
});

test('A2, B2, C1, D1 → 모두 제외, 획득 없음', () => {
  const r = settleCasino([60000, 30000], { A: 2, B: 2, C: 1, D: 1 });
  assert.deepEqual(r.awards, []);
  assert.equal(r.tiedOut.length, 4);
  assert.deepEqual(r.toDeckBottom, [60000, 30000]);
});

test('A5, B3, C3, D1 → A 1순위, D 2순위', () => {
  const r = settleCasino([80000, 40000, 10000], { A: 5, B: 3, C: 3, D: 1 });
  assert.deepEqual(r.awards, [
    { player_id: 'A', amount: 80000, rank: 1 },
    { player_id: 'D', amount: 40000, rank: 2 },
  ]);
  assert.deepEqual(r.toDeckBottom, [10000]);
});

test('지폐 1장, 유효 2명 → 1순위만 획득', () => {
  const r = settleCasino([70000], { A: 4, B: 2 });
  assert.deepEqual(r.awards, [{ player_id: 'A', amount: 70000, rank: 1 }]);
  assert.deepEqual(r.toDeckBottom, []);
});

test('중립이 1순위 → 최고액은 더미 아래, 다음 사람은 차순위 지폐', () => {
  const r = settleCasino([60000, 20000], { [NEUTRAL]: 4, A: 2 });
  assert.deepEqual(r.awards, [
    { player_id: NEUTRAL, amount: 60000, rank: 1 },
    { player_id: 'A', amount: 20000, rank: 2 },
  ]);
  assert.deepEqual(r.toDeckBottom, [60000]);
});

test('첫 지폐가 2만 → 합계 5만 이상까지 추가', () => {
  const deck = [20000, 10000, 10000, 30000, 90000, 90000, 90000, 90000, 50000];
  const { casinos, deck: rest } = dealCasinos(deck);
  assert.deepEqual(casinos['1'].bills, [30000, 20000, 10000, 10000]);
  assert.deepEqual(casinos['2'].bills, [90000]);
  assert.deepEqual(casinos['6'].bills, [50000]);
  assert.equal(rest.length, 0);
});

// ── 추가 검증 ──

test('지폐 더미는 54장, 공식 구성', () => {
  const deck = createBillDeck(seeded(1));
  assert.equal(deck.length, 54);
  assert.equal(deck.filter((b) => b === 20000).length, 8);
  assert.equal(deck.filter((b) => b === 90000).length, 5);
});

test('카지노마다 5만 이상, 더미가 바닥나면 있는 만큼만', () => {
  const { casinos } = dealCasinos(createBillDeck(seeded(2)));
  for (const c of Object.values(casinos)) assert.ok(sum(c.bills) >= 50000);
  const short = dealCasinos([10000, 10000]);
  assert.deepEqual(short.casinos['1'].bills, [10000, 10000]);
  assert.deepEqual(short.casinos['2'].bills, []);
});

function playOutRound(state, rng) {
  let s = state;
  let guard = 0;
  while (s.phase === 'playing') {
    s = rollForCurrent(s, rng);
    const faces = Object.keys({ ...s.current_roll.results, ...s.current_roll.neutral });
    s = placeDice(s, faces[Math.floor(rng() * faces.length)]);
    assert.ok(!s.error, s.error);
    if (++guard > 200) throw new Error('라운드가 끝나지 않음');
  }
  return s;
}

function billsInPlay(s) {
  const onTable = s.phase === 'playing' ? Object.values(s.casinos).flatMap((c) => c.bills) : [];
  return s.deck.length + onTable.length + Object.values(s.won).flat().length;
}

for (const [n, neutral] of [[2, true], [3, true], [4, true], [5, false], [3, false]]) {
  test(`${n}인${neutral ? ' 중립' : ''} 4라운드 완주 — 지폐 54장 보존`, () => {
    const rng = seeded(n * 10 + (neutral ? 1 : 0));
    const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
    let s = initLasVegasState(players, { useNeutralDice: neutral }, rng);
    assert.equal(billsInPlay(s), 54);
    const starters = [];
    while (s.phase !== 'finished') {
      starters.push(s.current_player);
      s = playOutRound(s, rng);
      assert.equal(s.phase, 'round_end');
      assert.equal(billsInPlay(s), 54);
      for (const pid of s.player_order) assert.equal(handTotal(s, pid), 0);
      s = nextRound(s, rng);
      if (s.phase === 'playing') assert.equal(billsInPlay(s), 54);
    }
    assert.equal(starters.length, 4);
    // 선 플레이어는 라운드마다 다음 사람으로
    assert.equal(starters[1], s.player_order[1 % n]);
    for (const pid of s.player_order) assert.equal(s.scores[pid], sum(s.won[pid]));
    assert.ok(s.winners.length >= 1);
  });
}

test('3인 중립: 흰 주사위 2개씩 + 선 플레이어가 2개 미리 배치', () => {
  const players = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
  const s = initLasVegasState(players, { useNeutralDice: true }, seeded(7));
  for (const pid of s.player_order) assert.equal(s.neutral_hand[pid], 2);
  const placed = sum(Object.values(s.casinos).map((c) => c.placements[NEUTRAL] ?? 0));
  assert.equal(placed, 2);
  assert.equal(s.pre_placed.player_id, s.player_order[0]);
});

test('2인 중립 4개씩, 5인은 중립 옵션 무시', () => {
  const two = initLasVegasState([{ id: 'a' }, { id: 'b' }], { useNeutralDice: true }, seeded(3));
  assert.equal(two.neutral_hand.a, 4);
  const five = initLasVegasState(['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })), { useNeutralDice: true }, seeded(3));
  assert.equal(five.useNeutralDice, false);
  assert.equal(five.neutral_hand.a, 0);
});

test('흰 주사위만 나온 숫자도 선택 가능, 흰 주사위가 남으면 차례 유지', () => {
  let s = initLasVegasState([{ id: 'a' }, { id: 'b' }], { useNeutralDice: true }, seeded(4));
  const pid = s.current_player;
  s = { ...s, dice: { ...s.dice, [pid]: 0 }, current_roll: { player_id: pid, results: {}, neutral: { 3: 2, 5: 2 } } };
  s = placeDice(s, 3);
  assert.equal(s.casinos['3'].placements[NEUTRAL], 2);
  assert.equal(s.neutral_hand[pid], 2);
  assert.ok(!s.finished_players.includes(pid));
});

test('없는 숫자는 선택 불가', () => {
  let s = initLasVegasState([{ id: 'a' }, { id: 'b' }], {}, seeded(5));
  s = { ...s, current_roll: { player_id: s.current_player, results: { 2: 8 }, neutral: {} } };
  assert.ok(placeDice(s, 4).error);
});

test('미리보기: 동점이 되면 제외 표시', () => {
  let s = initLasVegasState([{ id: 'a' }, { id: 'b' }], {}, seeded(6));
  const me = s.current_player;
  const other = s.player_order.find((p) => p !== me);
  s.casinos['4'].placements = { [other]: 2 };
  s.current_roll = { player_id: me, results: { 4: 2, 1: 3 }, neutral: {} };
  const p = previewPlacement(s, 4);
  assert.equal(p.myTied, true);
  assert.equal(p.myAward, null);
  const q = previewPlacement(s, 1);
  assert.equal(q.myAward.rank, 1);
});

test('라운드 정산: 남은 지폐는 1→6번 순서로 더미 아래로', () => {
  const s = {
    player_order: ['a', 'b'],
    scores: { a: 0, b: 0 },
    won: { a: [], b: [] },
    deck: [10000],
    casinos: {
      1: { bills: [90000], placements: {} },
      2: { bills: [80000, 20000], placements: { a: 1 } },
      3: { bills: [70000], placements: { a: 1, b: 1 } },
      4: { bills: [60000], placements: { [NEUTRAL]: 2, b: 1 } },
      5: { bills: [50000], placements: { b: 3 } },
      6: { bills: [40000, 30000], placements: { a: 2, b: 1 } },
    },
  };
  const r = settleRound(s);
  assert.deepEqual(r.deck, [10000, 90000, 20000, 70000, 60000]);
  assert.deepEqual(r.won, { a: [80000, 40000], b: [50000, 30000] });
  assert.equal(r.scores.a, 120000);
});

test('우승: 금액 → 지폐 장수 → 공동 우승', () => {
  assert.deepEqual(determineWinners({ a: 100, b: 100 }, ['a', 'b'], { a: [1], b: [1, 2] }), ['b']);
  assert.deepEqual(determineWinners({ a: 100, b: 100 }, ['a', 'b'], { a: [1, 2], b: [1, 2] }), ['a', 'b']);
  assert.deepEqual(determineWinners({ a: 200, b: 100 }, ['a', 'b'], { a: [1], b: [1, 2] }), ['a']);
});
