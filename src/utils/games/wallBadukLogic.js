/**
 * 벽바둑2 (Wall Baduk) 순수 게임 로직
 * supabase import 없음 — 순수 함수만 포함
 */

// ─────────────────────────────────────────
// 벽 유틸리티
// ─────────────────────────────────────────

/**
 * 두 칸 사이에 벽이 있는지 확인
 * @param {string[]} walls - 벽 키 배열
 * @param {number} r1
 * @param {number} c1
 * @param {number} r2
 * @param {number} c2
 * @returns {boolean}
 */
export function hasWall(walls, r1, c1, r2, c2) {
  if (r1 === r2) {
    // 같은 행 → 좌우 벽: r{r}c{min(c1,c2)}-right
    const minC = Math.min(c1, c2);
    return walls.includes(`r${r1}c${minC}-right`);
  }
  if (c1 === c2) {
    // 같은 열 → 상하 벽: r{min(r1,r2)}c{c}-down
    const minR = Math.min(r1, r2);
    return walls.includes(`r${minR}c${c1}-down`);
  }
  return false;
}

/**
 * 두 칸이 인접(상하좌우)하고 사이에 벽이 없는지 확인
 * @param {string[]} walls
 * @param {number} r1
 * @param {number} c1
 * @param {number} r2
 * @param {number} c2
 * @returns {boolean}
 */
export function canPassBetween(walls, r1, c1, r2, c2) {
  const dr = Math.abs(r1 - r2);
  const dc = Math.abs(c1 - c2);
  if (dr + dc !== 1) return false; // 인접하지 않음
  return !hasWall(walls, r1, c1, r2, c2);
}

// ─────────────────────────────────────────
// 말 이동 유효성 검사
// ─────────────────────────────────────────

/**
 * 말 이동 경로 유효성 검사 (0~2칸, 꺾기 허용, 벽/말 충돌 검사)
 * @param {{ id: string, row: number, col: number, color: string }[]} pieces
 * @param {string[]} walls
 * @param {string} pieceId - 이동할 말의 id
 * @param {number} toRow
 * @param {number} toCol
 * @returns {boolean}
 */
export function isValidMove(pieces, walls, pieceId, toRow, toCol) {
  const piece = pieces.find(p => p.id === pieceId);
  if (!piece) return false;

  const { row: fromRow, col: fromCol } = piece;

  // 목적지에 말이 있으면 이동 불가 (자기 자신 제외)
  const otherPieces = pieces.filter(p => p.id !== pieceId);
  const occupiedAt = (r, c) => otherPieces.some(p => p.row === r && p.col === c);

  // 0칸: 제자리
  if (fromRow === toRow && fromCol === toCol) return true;

  const dr = Math.abs(toRow - fromRow);
  const dc = Math.abs(toCol - fromCol);
  const dist = dr + dc;

  // 1칸 이동
  if (dist === 1) {
    if (!canPassBetween(walls, fromRow, fromCol, toRow, toCol)) return false;
    if (occupiedAt(toRow, toCol)) return false;
    return true;
  }

  // 2칸 이동: 가능한 모든 중간 칸을 탐색 (맨해튼 거리 정확히 2인 경우만)
  if (dist === 2) {
    // 상하좌우 4방향의 인접 칸을 중간 칸 후보로
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [ddr, ddc] of directions) {
      const midR = fromRow + ddr;
      const midC = fromCol + ddc;
      // 중간 칸이 목적지와 인접해야 함
      if (Math.abs(midR - toRow) + Math.abs(midC - toCol) !== 1) continue;
      // fromRow,fromCol → midR,midC 통과 가능?
      if (!canPassBetween(walls, fromRow, fromCol, midR, midC)) continue;
      // 중간 칸에 말이 있으면 경유 불가
      if (occupiedAt(midR, midC)) continue;
      // midR,midC → toRow,toCol 통과 가능?
      if (!canPassBetween(walls, midR, midC, toRow, toCol)) continue;
      // 목적지에 말이 없어야 함
      if (occupiedAt(toRow, toCol)) continue;
      return true;
    }
  }

  return false;
}

// ─────────────────────────────────────────
// BFS 구역 탐색
// ─────────────────────────────────────────

/**
 * BFS로 (row, col)에서 벽 없이 연결된 모든 칸 반환
 * @param {string[]} walls
 * @param {number} row
 * @param {number} col
 * @param {number} boardSize
 * @returns {Set<string>} - "r,c" 형식의 칸 집합
 */
export function getRegion(walls, row, col, boardSize) {
  const visited = new Set();
  const queue = [[row, col]];
  visited.add(`${row},${col}`);

  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  while (queue.length > 0) {
    const [r, c] = queue.shift();
    for (const [dr, dc] of directions) {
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
 * 모든 말이 완전히 분리된 구역에 있는지 판단 (종료 조건)
 * 흑 말과 백 말이 단 하나도 같은 구역에 없을 때 true
 * @param {{ row: number, col: number, color: string }[]} pieces
 * @param {string[]} walls
 * @param {number} boardSize
 * @returns {boolean}
 */
export function isGameOver(pieces, walls, boardSize) {
  const blackPieces = pieces.filter(p => p.color === 'black');
  const whitePieces = pieces.filter(p => p.color === 'white');

  if (blackPieces.length === 0 || whitePieces.length === 0) return false;

  // 각 흑 말의 구역을 구한 뒤, 그 구역에 백 말이 하나라도 있으면 아직 미분리
  for (const bp of blackPieces) {
    const region = getRegion(walls, bp.row, bp.col, boardSize);
    for (const wp of whitePieces) {
      if (region.has(`${wp.row},${wp.col}`)) return false;
    }
  }

  return true;
}

/**
 * 점수 계산: 각 플레이어의 말이 속한 구역 칸수 합산 (같은 구역 중복 카운트 없음)
 * @param {{ row: number, col: number, color: string }[]} pieces
 * @param {string[]} walls
 * @param {number} boardSize
 * @returns {{ black: number, white: number }}
 */
export function calcScores(pieces, walls, boardSize) {
  const scores = { black: 0, white: 0 };

  for (const color of ['black', 'white']) {
    const colorPieces = pieces.filter(p => p.color === color);
    // 중복 없이 구역 합산
    const counted = new Set();
    for (const piece of colorPieces) {
      const region = getRegion(walls, piece.row, piece.col, boardSize);
      for (const cell of region) {
        counted.add(cell);
      }
    }
    scores[color] = counted.size;
  }

  return scores;
}

/**
 * 승자 결정
 * 1순위: 총합 비교
 * 2순위: 단일 최대 구역 비교
 * 3순위: 무승부
 * @param {{ row: number, col: number, color: string }[]} pieces
 * @param {string[]} walls
 * @param {number} boardSize
 * @returns {'black' | 'white' | 'draw'}
 */
export function determineWinner(pieces, walls, boardSize) {
  const scores = calcScores(pieces, walls, boardSize);

  if (scores.black > scores.white) return 'black';
  if (scores.white > scores.black) return 'white';

  // 동점 → 단일 최대 구역 비교
  const getMaxRegion = (color) => {
    const colorPieces = pieces.filter(p => p.color === color);
    let max = 0;
    for (const piece of colorPieces) {
      const size = getRegion(walls, piece.row, piece.col, boardSize).size;
      if (size > max) max = size;
    }
    return max;
  };

  const blackMax = getMaxRegion('black');
  const whiteMax = getMaxRegion('white');

  if (blackMax > whiteMax) return 'black';
  if (whiteMax > blackMax) return 'white';
  return 'draw';
}

/**
 * 승자와 점수를 함께 반환
 * @param {{ row: number, col: number, color: string }[]} pieces
 * @param {string[]} walls
 * @param {number} boardSize
 * @returns {{ winner: 'black' | 'white' | 'draw', scores: { black: number, white: number } }}
 */
export function determineWinnerWithScores(pieces, walls, boardSize) {
  const scores = calcScores(pieces, walls, boardSize);
  const winner = determineWinner(pieces, walls, boardSize);
  return { winner, scores };
}

// ─────────────────────────────────────────
// 초기 상태 생성
// ─────────────────────────────────────────

/**
 * 초기 game_state 생성
 * @param {{ [playerId: string]: string }} userIdMap - playerId → userId 매핑
 * @returns {object}
 */
export function createInitialState(userIdMap = {}) {
  return {
    boardSize: 7,
    phase: 'placing',
    currentTurn: 'black',
    placingCounts: { black: 0, white: 0 },
    pieces: [],
    walls: [],
    wallBreakUsed: { black: false, white: false },
    scores: { black: 0, white: 0 },
    winner: null,
    turnSubPhase: 'move',
    movedPieceId: null,
    user_id_map: userIdMap,
  };
}
