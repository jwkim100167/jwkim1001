/**
 * 콘콘콘 — 순수 게임 로직 (기획서: docs/games/conconcon.md)
 *
 * 판정은 "시각"만으로 결정된다. advanceTo(state, t)는 t까지의 도착·귀환·종료를 시간순으로 처리하며,
 * 어느 클라이언트가 계산해도 같은 결과가 나온다. 모든 시각은 서버 기준 epoch ms.
 *
 * 장소(place): 'center' 또는 구역 주인의 player id. 내 구역 = 내 id.
 */

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 5;
export const WIN_CONES = 3;
export const COUNTDOWN_MS = 1500;
export const GAME_MS = 60000;
const LOG_LIMIT = 20;

/**
 * 편도 이동 시간(ms) 고정 표. 반지름 1인 원 위 거리 2·sin(π·k/n)을 미리 계산해 박아 둔 값.
 * 박진감을 위해 처음 기획(중앙 왕복 2초)의 절반으로 줄인 값. 중앙 왕복 = 1초.
 * center = 중앙↔구역, 숫자 키 k = 원 위에서 k칸 떨어진 구역. 6명은 나중을 대비해 표에만 둔다.
 */
export const ONE_WAY_MS = {
  3: { center: 500, 1: 866 },
  4: { center: 500, 1: 707, 2: 1000 },
  5: { center: 500, 1: 588, 2: 951 },
  6: { center: 500, 1: 500, 2: 866, 3: 1000 },
};

/** 콘 개수 = 2 × 인원 − 1 */
export const coneCountFor = (n) => 2 * n - 1;

/** 판정 단위 0.01초 */
const round10 = (ms) => Math.round(ms / 10) * 10;

/** 두 장소 사이 편도 시간(ms). seats 는 시작 시점의 좌석 순서(이탈해도 바뀌지 않음) */
export function distanceMs(seats, a, b) {
  if (a === b) return 0;
  const n = seats.length;
  const table = ONE_WAY_MS[n];
  if (!table) throw new Error(`지원하지 않는 인원입니다: ${n}`);
  if (a === 'center' || b === 'center') return table.center;
  const i = seats.indexOf(a);
  const j = seats.indexOf(b);
  if (i < 0 || j < 0) throw new Error('알 수 없는 장소입니다.');
  const diff = Math.abs(i - j);
  return table[Math.min(diff, n - diff)];
}

/**
 * from 에서 target 을 고를 때 걸리는 카운트(ms).
 * target 이 내 구역이면 바로 복귀, 아니면 from → target → 내 구역.
 */
export function tripDuration(seats, home, from, target) {
  if (target === home) return distanceMs(seats, from, home);
  return distanceMs(seats, from, target) + distanceMs(seats, target, home);
}

const clone = (s) => JSON.parse(JSON.stringify(s));

function pushLog(state, entry) {
  state.log = [...(state.log ?? []), entry].slice(-LOG_LIMIT);
}

/** 게임 시작 상태. players: [{ id }] — 입장 순서가 좌석 순서 */
export function initConconconState(players, now) {
  const seats = players.map((p) => String(p.id));
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new Error(`콘콘콘은 ${MIN_PLAYERS}~${MAX_PLAYERS}명이 있어야 시작할 수 있습니다. (현재 ${seats.length}명)`);
  }
  const startAt = round10(now + COUNTDOWN_MS);
  const zones = {};
  const ps = {};
  seats.forEach((pid) => {
    zones[pid] = 0;
    ps[pid] = { at: pid, carrying: false, trip: null };
  });
  return {
    selected_game: 'conconcon',
    phase: 'playing',
    version: 1,
    seq: 0,
    seats,
    start_at: startAt,
    end_at: startAt + GAME_MS,
    resolved_at: round10(now),
    center: coneCountFor(seats.length),
    zones,
    players: ps,
    log: [],
    result: null,
  };
}

/** 플레이어의 다음 이벤트 { t, seq, pid, kind } (없으면 null) */
function eventOf(pid, p) {
  const trip = p.trip;
  if (!trip) return null;
  if (trip.phase === 'out') return { t: trip.arrive_at, seq: trip.seq, pid, kind: 'arrive' };
  return { t: trip.return_at, seq: trip.seq, pid, kind: 'return' };
}

function earliestEvent(state) {
  let best = null;
  for (const [pid, p] of Object.entries(state.players)) {
    const e = eventOf(pid, p);
    if (!e) continue;
    if (!best || e.t < best.t || (e.t === best.t && e.seq < best.seq)) best = e;
  }
  return best;
}

function finish(state, type, winners, t) {
  state.phase = 'finished';
  // 진행 중이던 이동은 그대로 멈춘다(화면은 result.at 시각 위치로 고정). 이후 입력은 phase 로 막힌다.
  state.result = { type, winners, at: t };
}

function finishByTime(state) {
  const active = Object.keys(state.players);
  const max = Math.max(0, ...active.map((pid) => state.zones[pid] ?? 0));
  const top = active.filter((pid) => (state.zones[pid] ?? 0) === max);
  if (top.length === 1) finish(state, 'timeout', top, state.end_at);
  else finish(state, 'draw', [], state.end_at);
}

function applyEvent(state, e) {
  const p = state.players[e.pid];
  const trip = p.trip;
  if (e.kind === 'arrive') {
    const where = trip.target;
    const available = where === 'center' ? state.center : (state.zones[where] ?? 0);
    if (available > 0) {
      if (where === 'center') state.center -= 1;
      else state.zones[where] -= 1;
      p.carrying = true;
      trip.phase = 'back';
      pushLog(state, { t: e.t, type: 'pick', pid: e.pid, from: where });
    } else {
      // 빈 곳: 그 자리에서 다시 고른다
      p.trip = null;
      p.at = where;
      pushLog(state, { t: e.t, type: 'miss', pid: e.pid, where });
    }
    return;
  }
  // 귀환
  p.trip = null;
  p.at = e.pid;
  if (p.carrying) {
    p.carrying = false;
    state.zones[e.pid] = (state.zones[e.pid] ?? 0) + 1;
    pushLog(state, { t: e.t, type: 'drop', pid: e.pid, count: state.zones[e.pid] });
    if (state.zones[e.pid] >= WIN_CONES) finish(state, 'win', [e.pid], e.t);
  }
}

/** t 시각까지 일어난 일을 모두 처리한 새 상태 */
export function advanceTo(state, t) {
  if (!state || state.phase !== 'playing') return state;
  const s = clone(state);
  for (;;) {
    const e = earliestEvent(s);
    // 제한 시간 종료 시각 이후의 도착은 반영하지 않는다
    if (e && e.t <= t && e.t < s.end_at) {
      applyEvent(s, e);
      if (s.phase !== 'playing') break;
      continue;
    }
    if (t >= s.end_at) finishByTime(s);
    break;
  }
  s.resolved_at = Math.max(s.resolved_at ?? 0, round10(t));
  return s;
}

/** 다음에 처리할 일이 생기는 시각 (끝났으면 null) */
export function nextEventAt(state) {
  if (!state || state.phase !== 'playing') return null;
  const e = earliestEvent(state);
  return e && e.t < state.end_at ? e.t : state.end_at;
}

/** t 시각에 처리할 일이 남아 있는지 */
export const hasDueEvent = (state, t) => {
  const next = nextEventAt(state);
  return next != null && next <= t;
};

/** 지금 목적지를 고를 수 있는지 (카운트 0) */
export function canChoose(state, pid, t) {
  if (!state || state.phase !== 'playing') return false;
  if (t < state.start_at) return false;
  const p = state.players[pid];
  return Boolean(p && !p.trip);
}

/** 고를 수 있는 목적지 목록 (지금 있는 곳 제외, 나간 사람 구역 제외) */
export function choiceTargets(state, pid) {
  const p = state.players[pid];
  if (!p || p.trip) return [];
  const targets = ['center', ...state.seats.filter((s) => s === pid || state.players[s])];
  return targets.filter((tg) => tg !== p.at);
}

/**
 * 목적지 선택. state 는 이미 t 까지 advanceTo 된 상태여야 한다.
 * @returns {{ state } | { error, ignored? }}
 */
export function applyChoose(state, pid, target, t) {
  if (!state || state.phase !== 'playing') return { error: '게임 진행 중이 아닙니다.', ignored: true };
  if (t < state.start_at) return { error: '아직 시작 전입니다.', ignored: true };
  const p = state.players[pid];
  if (!p) return { error: '게임 참가자가 아닙니다.', ignored: true };
  if (p.trip) return { error: '카운트가 0이 되어야 고를 수 있습니다.', ignored: true };
  if (target === p.at) return { error: '지금 있는 곳입니다.', ignored: true };
  if (!choiceTargets(state, pid).includes(target)) return { error: '고를 수 없는 곳입니다.', ignored: true };

  const s = clone(state);
  const me = s.players[pid];
  const depart = round10(t);
  s.seq = (s.seq ?? 0) + 1;
  if (target === pid) {
    me.trip = {
      from: me.at, target, seq: s.seq, phase: 'back',
      depart_at: depart, arrive_at: null,
      return_at: round10(depart + distanceMs(s.seats, me.at, pid)),
    };
  } else {
    // 각 시각은 정확한 합에서 한 번만 반올림 (구간마다 반올림하면 오차가 쌓임)
    const toTarget = distanceMs(s.seats, me.at, target);
    me.trip = {
      from: me.at, target, seq: s.seq, phase: 'out',
      depart_at: depart, arrive_at: round10(depart + toTarget),
      return_at: round10(depart + toTarget + distanceMs(s.seats, target, pid)),
    };
  }
  me.at = null;
  s.resolved_at = Math.max(s.resolved_at ?? 0, depart);
  return { state: s };
}

/**
 * 플레이어 이탈: 구역 콘과 들고 있던 콘을 중앙으로. state 는 이미 t 까지 advanceTo 된 상태.
 * 이미 빠진 사람이면 null.
 */
export function removePlayer(state, pid, t) {
  if (!state?.players?.[pid]) return null;
  const s = clone(state);
  const p = s.players[pid];
  s.center += (s.zones[pid] ?? 0) + (p.carrying ? 1 : 0);
  s.zones[pid] = 0;
  delete s.players[pid];
  pushLog(s, { t: round10(t), type: 'leave', pid });
  if (s.phase === 'playing') {
    const left = Object.keys(s.players);
    if (left.length === 1) finish(s, 'last_one', left, round10(t));
    else if (left.length === 0) finish(s, 'draw', [], round10(t));
  }
  s.resolved_at = Math.max(s.resolved_at ?? 0, round10(t));
  return s;
}

/** 내 카운트(ms). 이동 중이면 내 구역 도착까지 남은 시간, 아니면 0 */
export function countLeftMs(state, pid, t) {
  const trip = state?.players?.[pid]?.trip;
  if (!trip) return 0;
  return Math.max(0, trip.return_at - t);
}

/** 화면 표시용 카운트 (0.1초 단위 올림) */
export const formatCount = (ms) => (Math.ceil(ms / 100) / 10).toFixed(1);

/**
 * 화면용 위치 보간. anchor(place) → { x, y }
 * @returns {{ x, y, moving: boolean, toward: string | null }}
 */
export function positionAt(state, pid, t, anchor) {
  const p = state?.players?.[pid];
  if (!p) return null;
  const trip = p.trip;
  if (!trip) {
    const a = anchor(p.at ?? pid);
    return { ...a, moving: false, toward: null };
  }
  let fromPlace;
  let toPlace;
  let t0;
  let t1;
  if (trip.phase === 'out') {
    fromPlace = trip.from; toPlace = trip.target; t0 = trip.depart_at; t1 = trip.arrive_at;
  } else {
    fromPlace = trip.arrive_at == null ? trip.from : trip.target;
    toPlace = pid;
    t0 = trip.arrive_at ?? trip.depart_at;
    t1 = trip.return_at;
  }
  const a = anchor(fromPlace);
  const b = anchor(toPlace);
  const k = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, moving: true, toward: toPlace };
}
