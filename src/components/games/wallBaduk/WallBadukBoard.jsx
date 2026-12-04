/**
 * WallBaduk - 보드 순수 컴포넌트
 *
 * Props:
 *   gameState      — game_state 전체
 *   myColor        — 'black' | 'white' | null
 *   selectedPiece  — 현재 선택된 말 id | null
 *   validMoves     — [{row, col}] (move 단계 이동 가능 목적지)
 *   wallMode       — 'place' | 'break' | null
 *   onCellClick    — (row, col) => void
 *   onPieceClick   — (pieceId, row, col) => void
 *   onWallClick    — (wallKey) => void
 */
export default function WallBadukBoard({
  gameState,
  myColor,
  selectedPiece,
  validMoves = [],
  wallMode,
  onCellClick,
  onPieceClick,
  onWallClick,
}) {
  if (!gameState) return null;

  const { boardSize = 7, pieces = [], walls = [], phase, currentTurn, turnSubPhase } = gameState;
  const isMyTurn = myColor && myColor === currentTurn;

  // 유효 이동 목적지 빠른 조회
  const validSet = new Set(validMoves.map((m) => `${m.row},${m.col}`));

  // 말 위치 맵
  const pieceAt = {};
  pieces.forEach((p) => {
    pieceAt[`${p.row},${p.col}`] = p;
  });

  const cells = [];

  for (let row = 0; row < boardSize; row++) {
    for (let col = 0; col < boardSize; col++) {
      const key = `${row},${col}`;
      const piece = pieceAt[key];
      const isValidMove = validSet.has(key);
      const isSelected = piece && piece.id === selectedPiece;

      // 아래쪽 벽 키: r{row}c{col}-down
      const wallDownKey = `r${row}c${col}-down`;
      const hasWallDown = walls.includes(wallDownKey);
      const showWallTriggerDown = row < boardSize - 1 && isMyTurn && turnSubPhase === 'wall' && wallMode !== null;
      const isBreakableDown = wallMode === 'break' && hasWallDown;

      // 오른쪽 벽 키: r{row}c{col}-right
      const wallRightKey = `r${row}c${col}-right`;
      const hasWallRight = walls.includes(wallRightKey);
      const showWallTriggerRight = col < boardSize - 1 && isMyTurn && turnSubPhase === 'wall' && wallMode !== null;
      const isBreakableRight = wallMode === 'break' && hasWallRight;

      // 셀 클릭 핸들러 결정
      const handleCellClick = () => {
        if (!isMyTurn) return;
        if (phase === 'placing') {
          if (!piece) onCellClick(row, col);
        } else if (phase === 'playing' && turnSubPhase === 'move') {
          if (isValidMove) onCellClick(row, col);
        }
      };

      // 셀 클릭 가능 여부
      const isCellClickable =
        isMyTurn &&
        ((phase === 'placing' && !piece) ||
          (phase === 'playing' && turnSubPhase === 'move' && isValidMove));

      cells.push(
        <div
          key={key}
          className={[
            'wb-cell',
            isValidMove ? 'valid-move' : '',
            isCellClickable ? 'clickable' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={handleCellClick}
        >
          {/* 말 */}
          {piece && (
            <div
              className={[
                'wb-piece',
                piece.color,
                isSelected ? 'selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={(e) => {
                e.stopPropagation();
                if (isMyTurn && phase === 'playing' && turnSubPhase === 'move' && piece.color === myColor) {
                  onPieceClick(piece.id, row, col);
                }
              }}
            />
          )}

          {/* 아래쪽 벽 (설치됨) */}
          {hasWallDown && row < boardSize - 1 && (
            <div
              className={[
                'wb-wall-h',
                wallMode === 'break' ? 'breakable-wall' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          )}

          {/* 오른쪽 벽 (설치됨) */}
          {hasWallRight && col < boardSize - 1 && (
            <div
              className={[
                'wb-wall-v',
                wallMode === 'break' ? 'breakable-wall' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          )}

          {/* 아래쪽 벽 트리거 (클릭 영역) */}
          {row < boardSize - 1 && showWallTriggerDown && (
            <div
              className={[
                'wb-wall-trigger-h',
                isBreakableDown ? 'breakable' : '',
                // place 모드일 때 이미 벽이 있으면 비활성
                wallMode === 'place' && hasWallDown ? 'blocked' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={(e) => {
                e.stopPropagation();
                if (wallMode === 'place' && !hasWallDown) {
                  onWallClick(wallDownKey);
                } else if (wallMode === 'break' && hasWallDown) {
                  onWallClick(wallDownKey);
                }
              }}
              style={
                wallMode === 'place' && hasWallDown
                  ? { cursor: 'not-allowed', opacity: 0 }
                  : {}
              }
            />
          )}

          {/* 오른쪽 벽 트리거 (클릭 영역) */}
          {col < boardSize - 1 && showWallTriggerRight && (
            <div
              className={[
                'wb-wall-trigger-v',
                isBreakableRight ? 'breakable' : '',
                wallMode === 'place' && hasWallRight ? 'blocked' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={(e) => {
                e.stopPropagation();
                if (wallMode === 'place' && !hasWallRight) {
                  onWallClick(wallRightKey);
                } else if (wallMode === 'break' && hasWallRight) {
                  onWallClick(wallRightKey);
                }
              }}
              style={
                wallMode === 'place' && hasWallRight
                  ? { cursor: 'not-allowed', opacity: 0 }
                  : {}
              }
            />
          )}
        </div>
      );
    }
  }

  return (
    <div className="wb-board-wrap">
      <div className="wb-board">{cells}</div>
    </div>
  );
}
