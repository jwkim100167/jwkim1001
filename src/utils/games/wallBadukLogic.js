/**
 * 벽바둑 (Wall Baduk) 순수 게임 로직 — 2인 / 3인 모드
 * supabase import 없음 — 순수 함수만 포함
 */

// ─────────────────────────────────────────
// 상수 / 모드 설정
// ─────────────────────────────────────────

export const BOARD_SIZE = 7;
export const TURN_SECONDS = 90;

export const COLOR_LABEL = { black: '흑', white: '백', red: '빨', green: '초', blue: '파' };

/**
 * 모드별 규칙
 *  - 2인: 원작 2라운드(1:1). 사각 2 + 원형 2, 원형 말 시작 위치 고정, 벽 부수기 없음
 *  - 3인: 원작 1라운드. 사각 1 + 원형 1, 배치 시 종류 선택, 벽 부수기 1회
 *         선 플레이어는 방장이 지정 (placeOrder 는 선 기준으로 buildPlaceOrder 가 생성)
 */
export const MODES = {
  2: {
    players: 2,
    colors: ['black', 'white'],
    placeOrder: ['black', 'white', 'white', 'black'],
    pieceCounts: { square: 2, circle: 2 },
    presetPieces: [
      { id: 'black-c0', color: 'black', shape: 'circle', row: 1, col: 1 },
      { id: 'black-c1', color: 'black', shape: 'circle', row: 5, col: 5 },
      { id: 'white-c0', color: 'white', shape: 'circle', row: 1, col: 5 },
      { id: 'white-c1', color: 'white', shape: 'circle', row: 5, col: 1 },
    ],
    wallBreak: false,
  },
  3: {
    players: 3,
    colors: ['red', 'green', 'blue'],
    // 첫 번째 말은 선부터, 두 번째 말은 역순 (기본값: 빨이 선)
    placeOrder: ['red', 'green', 'blue', 'blue', 'green', 'red'],
    pieceCounts: { square: 1, circle: 1 },
    presetPieces: [],
    wallBreak: true,
  },
};

export function getModeConfig(mode) {
  return MODES[mode] ?? MODES[2];
}

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// ─────────────────────────────────────────
// 벽 유틸리티
// ─────────────────────────────────────────

/** 인접한 두 칸 사이의 벽 키 */
export function wallKeyBetween(r1, c1, r2, c2) {
  if (r1 === r2) return `r${r1}c${Math.min(c1, c2)}-right`;
  return `r${Math.min(r1, r2)}c${c1}-down`;
}

/** 두 칸 사이에 벽이 있는지 확인 */
export function hasWall(walls, r1, c1, r2, c2) {
  if (r1 !== r2 && c1 !== c2) return false;
  return walls.includes(wallKeyBetween(r1, c1, r2, c2));
}

/** 두 칸이 인접(상하좌우)하고 사이에 벽이 없는지 확인 */
export function canPassBetween(walls, r1, c1, r2, c2) {
  const dr = Math.abs(r1 - r2);
  const dc = Math.abs(c1 - c2);
  if (dr + dc !== 1) return false;
  return !hasWall(walls, r1, c1, r2, c2);
}

// ─────────────────────────────────────────
// 말 이동
// ─────────────────────────────────────────

/**
 * 말의 이동 가능 목적지 목록
 *  - 사각 말: 상하좌우 한 방향으로 1~2칸 직진
 *  - 원형 말: 상하좌우 1칸, 이후 좌/우로 꺾어 1칸 더 (ㄱ자)
 *  - 벽은 통과 불가, 다른 말이 있는 칸은 경유/도착 불가
 *  - allowBreak 이면 경로의 벽 하나를 부수고 지나갈 수 있음 (breakWall 에 부술 벽 키)
 *    같은 목적지에 벽을 부수지 않는 경로가 있으면 그쪽을 우선
 * @returns {{ row: number, col: number, breakWall: string | null }[]}
 */
export function getValidMoves(pieces, walls, pieceId, boardSize = BOARD_SIZE, allowBreak = false) {
  const piece = pieces.find(p => p.id === pieceId);
  if (!piece) return [];

  const inBoard = (r, c) => r >= 0 && r < boardSize && c >= 0 && c < boardSize;
  const occupied = (r, c) => pieces.some(p => p.id !== pieceId && p.row === r && p.col === c);

  // 한 걸음 시도: 결과 = 이번 경로에서 부순 벽 키(없으면 null), 불가하면 undefined
  const step = (r1, c1, r2, c2, brokenSoFar) => {
    if (!inBoard(r2, c2) || occupied(r2, c2)) return undefined;
    if (!hasWall(walls, r1, c1, r2, c2)) return brokenSoFar;
    if (allowBreak && brokenSoFar === null) return wallKeyBetween(r1, c1, r2, c2);
    return undefined;
  };

  const result = new Map();
  const add = (r, c, breakWall) => {
    const key = `${r},${c}`;
    const prev = result.get(key);
    if (!prev || (prev.breakWall && !breakWall)) result.set(key, { row: r, col: c, breakWall });
  };

  const { row, col } = piece;
  for (const [dr, dc] of DIRS) {
    const r1 = row + dr, c1 = col + dc;
    const b1 = step(row, col, r1, c1, null);
    if (b1 === undefined) continue;
    add(r1, c1, b1);

    const nexts = piece.shape === 'circle'
      ? [[r1 + dc, c1 + dr], [r1 - dc, c1 - dr]]   // 좌/우로 꺾기
      : [[r1 + dr, c1 + dc]];                       // 직진
    for (const [r2, c2] of nexts) {
      const b2 = step(r1, c1, r2, c2, b1);
      if (b2 !== undefined) add(r2, c2, b2);
    }
  }

  return [...result.values()];
}

/** 해당 색의 말 중 하나라도 움직일 수 있는지 */
export function hasAnyMove(pieces, walls, color, boardSize = BOARD_SIZE, allowBreak = false) {
  return pieces
    .filter(p => p.color === color)
    .some(p => getValidMoves(pieces, walls, p.id, boardSize, allowBreak).length > 0);
}

// ─────────────────────────────────────────
// 경로(방향 목록) 기반 이동 — 조이스틱 UI / 서버 검증 공용
// ─────────────────────────────────────────

export const DIR_DELTA = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const isVertical = (d) => d === 'up' || d === 'down';

/**
 * 방향 목록대로 말을 움직였을 때 결과
 *  - 사각 말: 같은 방향으로 1~2칸
 *  - 원형 말: 1칸, 또는 1칸 후 수직 방향으로 1칸 (ㄱ자)
 *  - 벽: allowBreak 이면 경로 전체에서 1개까지 부수고 통과
 * @param {string[]} dirs - 예: ['up', 'right']. 빈 배열 = 제자리
 * @returns {{ row: number, col: number, breakWall: string | null } | null} - 불가능하면 null
 */
export function simulatePath(pieces, walls, pieceId, dirs, boardSize = BOARD_SIZE, allowBreak = false) {
  const piece = pieces.find(p => p.id === pieceId);
  if (!piece || dirs.length > 2 || dirs.some(d => !DIR_DELTA[d])) return null;

  if (dirs.length === 2) {
    const turned = isVertical(dirs[0]) !== isVertical(dirs[1]);
    if (piece.shape === 'circle' ? !turned : dirs[0] !== dirs[1]) return null;
  }

  let { row, col } = piece;
  let breakWall = null;
  for (const d of dirs) {
    const [dr, dc] = DIR_DELTA[d];
    const nr = row + dr, nc = col + dc;
    if (nr < 0 || nr >= boardSize || nc < 0 || nc >= boardSize) return null;
    if (pieces.some(p => p.id !== pieceId && p.row === nr && p.col === nc)) return null;
    if (hasWall(walls, row, col, nr, nc)) {
      if (!allowBreak || breakWall) return null;
      breakWall = wallKeyBetween(row, col, nr, nc);
    }
    row = nr; col = nc;
  }
  return { row, col, breakWall };
}

/**
 * 현재 경로에서 다음에 누를 수 있는 방향
 * @returns {{ [dir]: 'ok' | 'break' | null }} - break: 벽을 부숴야 갈 수 있음
 */
export function getStepOptions(pieces, walls, pieceId, dirs, boardSize = BOARD_SIZE, allowBreak = false) {
  const current = simulatePath(pieces, walls, pieceId, dirs, boardSize, allowBreak);
  const options = {};
  for (const d of Object.keys(DIR_DELTA)) {
    const next = current && simulatePath(pieces, walls, pieceId, [...dirs, d], boardSize, allowBreak);
    options[d] = !next ? null : next.breakWall && next.breakWall !== current.breakWall ? 'break' : 'ok';
  }
  return options;
}

/**
 * 경로 이동 유효성 (서버 검증용)
 * 제자리(빈 경로)는 내 말이 모두 움직일 수 없을 때만 허용
 */
export function resolvePath(pieces, walls, pieceId, dirs, boardSize = BOARD_SIZE, allowBreak = false) {
  const piece = pieces.find(p => p.id === pieceId);
  if (!piece) return null;
  if (dirs.length === 0) {
    return hasAnyMove(pieces, walls, piece.color, boardSize, allowBreak)
      ? null
      : { row: piece.row, col: piece.col, breakWall: null };
  }
  return simulatePath(pieces, walls, pieceId, dirs, boardSize, allowBreak);
}

// ─────────────────────────────────────────
// 벽 설치 후보
// ─────────────────────────────────────────

/** 말 기준 방향 → 그 면의 벽 키 (판 밖이면 null) */
export function wallKeyForSide(piece, dir, boardSize = BOARD_SIZE) {
  const [dr, dc] = DIR_DELTA[dir];
  const nr = piece.row + dr, nc = piece.col + dc;
  if (nr < 0 || nr >= boardSize || nc < 0 || nc >= boardSize) return null;
  return wallKeyBetween(piece.row, piece.col, nr, nc);
}

/**
 * 말의 상하좌우 면 중 벽을 세울 수 있는 면의 벽 키 목록
 * (판 가장자리와 이미 벽이 있는 면은 제외)
 */
export function getWallOptions(walls, piece, boardSize = BOARD_SIZE) {
  if (!piece) return [];
  const { row: r, col: c } = piece;
  const keys = [];
  if (r > 0) keys.push(`r${r - 1}c${c}-down`);           // 위
  if (r < boardSize - 1) keys.push(`r${r}c${c}-down`);   // 아래
  if (c > 0) keys.push(`r${r}c${c - 1}-right`);          // 왼쪽
  if (c < boardSize - 1) keys.push(`r${r}c${c}-right`);  // 오른쪽
  return keys.filter(k => !walls.includes(k));
}

// ─────────────────────────────────────────
// BFS 영역 탐색
// ─────────────────────────────────────────

/**
 * BFS로 (row, col)에서 벽 없이 연결된 모든 칸 반환
 * @returns {Set<string>} - "r,c" 형식의 칸 집합
 */
export function getRegion(walls, row, col, boardSize) {
  const visited = new Set();
  const queue = [[row, col]];
  visited.add(`${row},${col}`);

  while (queue.length > 0) {
    const [r, c] = queue.shift();
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= boardSize || nc < 0 || nc >= boardSize) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      if (!canPassBetween(walls, r, c, nr, nc)) continue;
      visited.add(key);
      queue.push([nr, nc]);
    }
  }

  return visited;
}

// ─────────────────────────────────────────
// 종료 조건 및 점수
// ─────────────────────────────────────────

/**
 * 종료 판정: 서로 다른 색의 말이 같은 영역에 하나도 없으면 true
 */
export function isGameOver(pieces, walls, boardSize) {
  const colors = new Set(pieces.map(p => p.color));
  if (colors.size < 2) return false;

  for (const piece of pieces) {
    const region = getRegion(walls, piece.row, piece.col, boardSize);
    if (pieces.some(o => o.color !== piece.color && region.has(`${o.row},${o.col}`))) return false;
  }
  return true;
}

/**
 * 색깔별 점수: 내 말들이 속한 영역 칸 수 합 (같은 영역 중복 없음) + 가장 넓은 단일 영역
 * @returns {{ [color]: { score: number, maxRegion: number } }}
 */
function calcStats(pieces, walls, boardSize, colors) {
  const stats = {};
  for (const color of colors) {
    const counted = new Set();
    let maxRegion = 0;
    for (const piece of pieces.filter(p => p.color === color)) {
      const region = getRegion(walls, piece.row, piece.col, boardSize);
      region.forEach(cell => counted.add(cell));
      maxRegion = Math.max(maxRegion, region.size);
    }
    stats[color] = { score: counted.size, maxRegion };
  }
  return stats;
}

/**
 * 순위 결정
 *  1순위: 영역 칸 수 합계
 *  2순위: 가장 넓은 단일 영역
 *  둘 다 같으면 공동 순위
 * @returns {{
 *   winner: string,                       // 1위 색 또는 'draw' (1위 동률)
 *   scores: { [color]: number },
 *   ranking: { color: string, score: number, maxRegion: number, rank: number }[]
 * }}
 */
export function determineResult(pieces, walls, boardSize, colors) {
  const stats = calcStats(pieces, walls, boardSize, colors);
  const sorted = colors
    .map(color => ({ color, ...stats[color] }))
    .sort((a, b) => b.score - a.score || b.maxRegion - a.maxRegion);

  const same = (a, b) => a.score === b.score && a.maxRegion === b.maxRegion;
  const ranking = sorted.map((entry, i) => ({ ...entry, rank: i + 1 }));
  for (let i = 1; i < ranking.length; i++) {
    if (same(ranking[i], ranking[i - 1])) ranking[i].rank = ranking[i - 1].rank;
  }

  const winner = ranking.length > 1 && ranking[1].rank === 1 ? 'draw' : ranking[0].color;
  const scores = Object.fromEntries(ranking.map(r => [r.color, r.score]));
  return { winner, scores, ranking };
}

// ─────────────────────────────────────────
// 초기 상태 생성
// ─────────────────────────────────────────

/** 선 플레이어부터 색 순서대로 돌린 턴 순서 */
export function buildTurnOrder(colors, firstColor) {
  const start = Math.max(0, colors.indexOf(firstColor));
  return [...colors.slice(start), ...colors.slice(0, start)];
}

/** 3인 배치 순서: 선부터 한 바퀴 → 역순으로 한 바퀴 (예: A B C C B A) */
export function buildPlaceOrder(turnOrder) {
  return [...turnOrder, ...[...turnOrder].reverse()];
}

/**
 * 초기 game_state 생성
 * @param {2 | 3} mode
 * @param {{ [color: string]: string }} userIdMap - color → userId 매핑
 * @param {string} [firstColor] - 3인 모드 선 플레이어 색 (2인은 무시, 흑 고정)
 */
export function createInitialState(mode = 2, userIdMap = {}, firstColor = null) {
  const cfg = getModeConfig(mode);
  const turnOrder = cfg.players === 3 ? buildTurnOrder(cfg.colors, firstColor) : cfg.colors;
  const placeOrder = cfg.players === 3 ? buildPlaceOrder(turnOrder) : cfg.placeOrder;
  return {
    mode: cfg.players,
    boardSize: BOARD_SIZE,
    phase: 'placing',
    turnOrder,
    placeOrder,
    currentTurn: placeOrder[0],
    placeIndex: 0,                       // placeOrder 진행 위치
    pieces: cfg.presetPieces.map(p => ({ ...p })),
    walls: [],
    wallBreakUsed: Object.fromEntries(cfg.colors.map(c => [c, false])),
    scores: {},
    ranking: [],
    winner: null,
    turnSubPhase: 'move',
    movedPieceId: null,
    turnNo: 0,                           // 게임 단계 턴 번호 (타임아웃 중복 처리 방지)
    turnDeadline: null,                  // 현재 턴 마감 시각 (ms)
    user_id_map: userIdMap,
  };
}

/** 배치 단계에서 해당 색이 아직 놓을 수 있는 말 종류 목록 */
export function remainingShapes(state, color) {
  const cfg = getModeConfig(state.mode);
  return ['square', 'circle'].filter(shape => {
    const placed = state.pieces.filter(p => p.color === color && p.shape === shape).length;
    return placed < cfg.pieceCounts[shape];
  });
}
