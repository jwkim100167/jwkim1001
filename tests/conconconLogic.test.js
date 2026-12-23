import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_WAY_MS,
  COUNTDOWN_MS,
  GAME_MS,
  coneCountFor,
  distanceMs,
  tripDuration,
  initConconconState,
  advanceTo,
  applyChoose,
  removePlayer,
  canChoose,
  choiceTargets,
  countLeftMs,
  nextEventAt,
  hasDueEvent,
  formatCount,
} from '../src/utils/games/conconconLogic.js';

const T0 = 1_000_000;
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
const start = (n) => initConconconState(players(n), T0 - COUNTDOWN_MS); // start_at === T0

/** t 까지 진행 후 선택. 실패하면 테스트 실패 */
function choose(state, pid, target, t) {
  const res = applyChoose(advanceTo(state, t), pid, target, t);
  assert.ok(res.state, `choose ${pid}→${target} @${t}: ${res.error}`);
  return res.state;
}

// ── 거리 표 ──
test('거리 표: 기획서 왕복 카운트의 절반', () => {
  const seats3 = ['a', 'b', 'c'];
  assert.equal(distanceMs(seats3, 'center', 'a') * 2, 1000);
  assert.equal(distanceMs(seats3, 'a', 'b') * 2, 1732);
  const seats4 = ['a', 'b', 'c', 'd'];
  assert.equal(distanceMs(seats4, 'a', 'b') * 2, 1414);
  assert.equal(distanceMs(seats4, 'a', 'c') * 2, 2000);
  assert.equal(distanceMs(seats4, 'a', 'd'), distanceMs(seats4, 'a', 'b')); // 원형: 양옆은 같은 거리
  const seats5 = ['a', 'b', 'c', 'd', 'e'];
  assert.equal(distanceMs(seats5, 'a', 'b') * 2, 1176);
  assert.equal(distanceMs(seats5, 'a', 'c') * 2, 1902);
  assert.equal(distanceMs(seats5, 'a', 'e'), ONE_WAY_MS[5][1]);
  assert.equal(distanceMs(['a', 'b', 'c', 'd', 'e', 'f'], 'a', 'd'), 1000);
});

test('콘 개수 = 2 × 인원 − 1', () => {
  assert.equal(coneCountFor(3), 5);
  assert.equal(coneCountFor(4), 7);
  assert.equal(coneCountFor(5), 9);
});

// ── 시작 ──
test('정상: 4명으로 시작하면 중앙 콘 7개, 3초 뒤 시작, 1분 제한', () => {
  const s = start(4);
  assert.equal(s.center, 7);
  assert.equal(s.start_at, T0);
  assert.equal(s.end_at, T0 + GAME_MS);
  assert.equal(GAME_MS, 60000);
  assert.equal(COUNTDOWN_MS, 3000);
  assert.deepEqual(Object.values(s.zones), [0, 0, 0, 0]);
});

test('예외: 2명이나 7명은 시작 불가', () => {
  assert.throws(() => initConconconState(players(2), T0), /3~6명/);
  assert.throws(() => initConconconState(players(7), T0), /3~6명/);
});

test('정상: 6명으로 시작하면 중앙 콘 11개, 거리 = 옆 1칸·두 칸·맞은편', () => {
  const s = start(6);
  assert.equal(s.center, 11);
  assert.equal(coneCountFor(6), 11);
  assert.equal(tripDuration(s.seats, 'p0', 'p0', 'center'), 1000);
  assert.equal(tripDuration(s.seats, 'p0', 'p0', 'p1'), 1000);
  assert.equal(tripDuration(s.seats, 'p0', 'p0', 'p5'), 1000);
  assert.equal(tripDuration(s.seats, 'p0', 'p0', 'p2'), 1732);
  assert.equal(tripDuration(s.seats, 'p0', 'p0', 'p3'), 2000);
  // 맞은편에서 뺏어 오기
  let t = choose(s, 'p3', 'center', T0);
  t = advanceTo(t, T0 + 1000);
  t = choose(t, 'p0', 'p3', T0 + 1000);
  t = advanceTo(t, T0 + 3000);
  assert.equal(t.zones.p0, 1);
  assert.equal(t.zones.p3, 0);
});

test('카운트다운 중에는 선택할 수 없음', () => {
  const s = start(3);
  assert.equal(canChoose(s, 'p0', T0 - 1), false);
  assert.ok(applyChoose(s, 'p0', 'center', T0 - 1).error);
  assert.equal(canChoose(s, 'p0', T0), true);
});

// ── 기본 이동 ──
test('정상: 중앙 선택 → 카운트 1부터 감소, 중앙 -1 · 내 구역 +1, 0이 되면 다시 선택 가능', () => {
  let s = choose(start(3), 'p0', 'center', T0);
  assert.equal(countLeftMs(s, 'p0', T0), 1000);
  assert.equal(formatCount(countLeftMs(s, 'p0', T0 + 250)), '0.8');
  assert.equal(canChoose(s, 'p0', T0 + 500), false);

  const mid = advanceTo(s, T0 + 500); // 절반에서 집음
  assert.equal(mid.center, 4);
  assert.equal(mid.players.p0.carrying, true);
  assert.equal(mid.zones.p0, 0); // 들고 있는 콘은 세지 않음

  s = advanceTo(s, T0 + 1000);
  assert.equal(s.center, 4);
  assert.equal(s.zones.p0, 1);
  assert.equal(countLeftMs(s, 'p0', T0 + 1000), 0);
  assert.equal(canChoose(s, 'p0', T0 + 1000), true);
});

test('정상: 상대 구역에서 뺏고 복귀 → 상대 -1, 나 +1', () => {
  let s = choose(start(3), 'p1', 'center', T0);
  s = advanceTo(s, T0 + 1000);
  assert.equal(s.zones.p1, 1);
  s = choose(s, 'p0', 'p1', T0 + 1000);
  assert.equal(countLeftMs(s, 'p0', T0 + 1000), 1730); // 866 + 866 → 0.01초 반올림
  s = advanceTo(s, T0 + 1000 + 1730);
  assert.equal(s.zones.p1, 0);
  assert.equal(s.zones.p0, 1);
  assert.ok(s.log.some((l) => l.type === 'pick' && l.pid === 'p0' && l.from === 'p1'));
});

test('예외: 카운트 중에 다른 곳을 선택하면 무시', () => {
  const s = choose(start(3), 'p0', 'center', T0);
  const res = applyChoose(advanceTo(s, T0 + 250), 'p0', 'p1', T0 + 250);
  assert.ok(res.error);
  assert.ok(res.ignored);
});

test('예외: 자기 구역에 있을 때 자기 구역 선택은 무시', () => {
  const res = applyChoose(start(3), 'p0', 'p0', T0);
  assert.ok(res.error);
  assert.ok(!choiceTargets(start(3), 'p0').includes('p0'));
});

// ── 빈 곳 재선택 ──
test('경계: A 구역에 콘이 없어 B를 다시 선택 → A→B→내 구역 거리만큼 카운트', () => {
  // 4명: p0 이 p2(먼 상대, 빈 구역)로 감
  let s = choose(start(4), 'p0', 'p2', T0);
  const arrive = T0 + 1000;
  s = advanceTo(s, arrive);
  assert.equal(s.players.p0.trip, null);
  assert.equal(s.players.p0.at, 'p2');
  assert.equal(countLeftMs(s, 'p0', arrive), 0); // 남은 복귀 구간 취소 → 바로 0
  assert.equal(canChoose(s, 'p0', arrive), true);

  // 그 자리에서 중앙 선택: p2→center(500) + center→p0(500)
  s = choose(s, 'p0', 'center', arrive);
  assert.equal(countLeftMs(s, 'p0', arrive), tripDuration(s.seats, 'p0', 'p2', 'center'));
  assert.equal(countLeftMs(s, 'p0', arrive), 1000);
  s = advanceTo(s, arrive + 1000);
  assert.equal(s.zones.p0, 1);
});

test('경계: 빈 곳에서 B(옆 구역) 선택 → A→B + B→내 구역', () => {
  let s = choose(start(4), 'p0', 'p2', T0);
  s = advanceTo(s, T0 + 1000);
  s = choose(s, 'p0', 'p3', T0 + 1000);
  // p2→p3 (1칸 707) + p3→p0 (1칸 707) = 1414 → 0.01초 반올림
  assert.equal(countLeftMs(s, 'p0', T0 + 1000), 1410);
});

test('빈 곳에서 내 구역 선택 → 빈손 복귀', () => {
  let s = choose(start(4), 'p0', 'p2', T0);
  s = advanceTo(s, T0 + 1000);
  s = choose(s, 'p0', 'p0', T0 + 1000);
  assert.equal(countLeftMs(s, 'p0', T0 + 1000), 1000);
  s = advanceTo(s, T0 + 2000);
  assert.equal(s.players.p0.at, 'p0');
  assert.equal(s.zones.p0, 0);
  assert.ok(!choiceTargets(s, 'p0').includes('p0'));
});

// ── 동시 도착 ──
test('경계: 콘 1개를 두 명이 노림 → 먼저 도착한 사람만 획득, 나머지는 다시 선택', () => {
  // p1 이 콘 1개를 가진 상태에서 p0(옆)과 p2(옆)가 노림 — 3명이라 둘 다 866, 출발 시각으로 갈림
  let s = choose(start(3), 'p1', 'center', T0);
  s = advanceTo(s, T0 + 1000);
  // p1 이 다시 중앙으로 떠나 구역을 비움
  s = choose(s, 'p1', 'center', T0 + 1000);
  s = choose(s, 'p0', 'p1', T0 + 1000); // T0+1870 도착
  s = choose(s, 'p2', 'p1', T0 + 1010); // 0.01초 늦게 출발 → T0+1880 도착
  s = advanceTo(s, T0 + 1880);
  assert.equal(s.players.p0.carrying, true);
  assert.equal(s.players.p2.trip, null);
  assert.equal(s.players.p2.at, 'p1');
  assert.ok(canChoose(s, 'p2', T0 + 1880));
});

test('경계: 0.01초까지 같으면 먼저 기록된 선택(seq)이 획득', () => {
  let s = choose(start(3), 'p1', 'center', T0);
  s = advanceTo(s, T0 + 1000);
  s = choose(s, 'p1', 'center', T0 + 1000);
  s = choose(s, 'p2', 'p1', T0 + 1000); // 같은 시각, 먼저 기록
  s = choose(s, 'p0', 'p1', T0 + 1004); // 반올림하면 같은 시각
  s = advanceTo(s, T0 + 2000);
  assert.equal(s.players.p2.carrying, true);
  assert.equal(s.players.p0.at, 'p1');
});

test('콘이 여러 개면 같이 도착해도 각자 하나씩', () => {
  let s = choose(start(3), 'p0', 'center', T0);
  s = choose(s, 'p1', 'center', T0);
  s = advanceTo(s, T0 + 500);
  assert.equal(s.center, 3);
  assert.ok(s.players.p0.carrying && s.players.p1.carrying);
});

// ── 승리 ──
function giveCones(state, pid, k, t) {
  let s = state;
  let now = t;
  for (let i = 0; i < k; i++) {
    s = choose(s, pid, 'center', now);
    now += 1000;
    s = advanceTo(s, now);
  }
  return { s, now };
}

test('경계: 세 번째 콘을 내려놓으면 즉시 승리, 이후 입력 무시', () => {
  const { s, now } = giveCones(start(3), 'p0', 3, T0);
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.result, { type: 'win', winners: ['p0'], at: now });
  assert.ok(applyChoose(s, 'p1', 'center', now).error);
  assert.equal(nextEventAt(s), null);
  assert.equal(advanceTo(s, now + 999999).phase, 'finished');
});

test('경계: 2개 상태에서 콘을 가져오는 중 하나를 뺏김 → 도착 후 2개, 승리 아님', () => {
  let { s, now } = giveCones(start(3), 'p0', 2, T0);
  assert.equal(s.zones.p0, 2);
  s = choose(s, 'p0', 'center', now);
  s = choose(s, 'p1', 'p0', now); // 866 후 도착 → p0 귀환(1000)보다 먼저
  s = advanceTo(s, now + 1000);
  assert.equal(s.zones.p0, 2);
  assert.equal(s.phase, 'playing');
});

test('같은 시각에 귀환과 뺏기가 겹치면 seq 순서', () => {
  // 4명: p0 이 중앙(왕복 1000), p2 가 p0(먼 상대 편도 1000) → 둘 다 now+1000 에 p0 구역 도착
  let { s, now } = giveCones(start(4), 'p0', 1, T0);
  s = choose(s, 'p0', 'center', now); // seq 먼저 → 먼저 내려놓음
  s = choose(s, 'p2', 'p0', now);
  s = advanceTo(s, now + 1000);
  assert.equal(s.zones.p0, 1); // 2개로 늘었다가 p2 가 1개 가져감
  assert.equal(s.players.p2.carrying, true);
});

// ── 2분 종료 ──
test('경계: 1분 종료, 최다 동수 → 무승부', () => {
  let s = choose(start(3), 'p0', 'center', T0);
  s = choose(s, 'p1', 'center', T0);
  s = advanceTo(s, T0 + GAME_MS);
  assert.equal(s.phase, 'finished');
  assert.equal(s.result.type, 'draw');
  assert.deepEqual(s.result.winners, []);
});

test('1분 종료, 최다 1명 → 그 사람 승리 (들고 있는 콘은 세지 않음)', () => {
  let { s, now } = giveCones(start(3), 'p0', 1, T0);
  s = choose(s, 'p1', 'center', T0 + GAME_MS - 750); // 종료 시각에 아직 들고 오는 중
  s = advanceTo(s, now);
  s = advanceTo(s, T0 + GAME_MS + 5000);
  assert.equal(s.result.type, 'timeout');
  assert.deepEqual(s.result.winners, ['p0']);
  assert.equal(s.zones.p1, 0);
});

test('nextEventAt / hasDueEvent', () => {
  const s0 = start(3);
  assert.equal(nextEventAt(s0), T0 + GAME_MS);
  const s = choose(s0, 'p0', 'center', T0);
  assert.equal(nextEventAt(s), T0 + 500);
  assert.equal(hasDueEvent(s, T0 + 499), false);
  assert.equal(hasDueEvent(s, T0 + 500), true);
});

// ── 이탈 ──
test('예외: 콘을 든 채 이탈 → 든 콘과 구역 콘 모두 중앙 반환', () => {
  let { s, now } = giveCones(start(4), 'p0', 1, T0);
  s = choose(s, 'p0', 'center', now);
  s = advanceTo(s, now + 500);
  assert.equal(s.center, 5);
  s = removePlayer(s, 'p0', now + 500);
  assert.equal(s.center, 7);
  assert.equal(s.players.p0, undefined);
  assert.equal(s.zones.p0, 0);
  assert.equal(s.phase, 'playing'); // 3명 남음
  assert.ok(!choiceTargets(s, 'p1').includes('p0')); // 나간 자리는 고를 수 없음
  assert.equal(removePlayer(s, 'p0', now + 500), null); // 두 번 처리하지 않음
});

test('이탈로 2명 남으면 계속, 1명 남으면 그 사람 승리', () => {
  let s = removePlayer(start(3), 'p2', T0);
  assert.equal(s.phase, 'playing');
  // 좌석 거리는 그대로 (3명 기준)
  assert.equal(distanceMs(s.seats, 'p0', 'p1'), 866);
  s = removePlayer(s, 'p1', T0 + 10);
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.result.winners, ['p0']);
  assert.equal(s.result.type, 'last_one');
});

test('나간 사람 구역으로 가던 중이면 도착 후 빈 곳으로 처리', () => {
  let { s, now } = giveCones(start(3), 'p1', 1, T0);
  s = choose(s, 'p0', 'p1', now);
  s = removePlayer(s, 'p1', now + 100);
  s = advanceTo(s, now + 870);
  assert.equal(s.players.p0.at, 'p1');
  assert.equal(s.players.p0.carrying, false);
});
