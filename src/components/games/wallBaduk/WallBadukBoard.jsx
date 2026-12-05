/**
 * WallBaduk - 보드 순수 컴포넌트
 *
 * Props:
 *   gameState      — game_state 전체
 *   myColor        — 'black' | 'white' | null
 *   selectedPiece  — 현재 선택된 말 id | null
 *   wallOptions    — 지금 설치 가능한 벽 키 목록 (wall 단계, 이동한 말의 빈 면)
 *   pendingWall    — 골랐지만 아직 확정하지 않은 벽 키
 *   preview        — { pieceId, row, col, breakWall } 조이스틱 이동 미리보기 | null
 *   onCellClick    — (row, col) => void
 *   onPieceClick   — (pieceId, row, col) => void
 *   onWallClick    — (wallKey) => void
 *   children       — 보드 위에 겹쳐 띄울 오버레이 (조이스틱 패널)
 */
export default function WallBadukBoard({
  gameState,
  myColor,
  selectedPiece,
  wallOptions = [],
  pendingWall = null,
  preview = null,
  onCellClick,
  onPieceClick,
  onWallClick,
  children,
}) {
  if (!gameState) return null;

  const { boardSize = 7, pieces = [], walls = [], phase, currentTurn, turnSubPhase, movedPieceId } = gameState;
  const isMyTurn = myColor && myColor === currentTurn;

  const wallOptionSet = new Set(wallOptions);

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
      const isSelected = piece && piece.id === selectedPiece;
      const isMoved = piece && phase === 'playing' && turnSubPhase === 'wall' && piece.id === movedPieceId;
      const movingPiece = preview && pieces.find((p) => p.id === preview.pieceId);
      const isPreviewOrigin = piece && preview && piece.id === preview.pieceId &&
        (preview.row !== row || preview.col !== col);
      const isPreviewTarget = movingPiece && preview.row === row && preview.col === col && !piece;

      // 아래쪽 / 오른쪽 벽 키
      const wallDownKey = `r${row}c${col}-down`;
      const wallRightKey = `r${row}c${col}-right`;
      const hasWallDown = walls.includes(wallDownKey);
      const hasWallRight = walls.includes(wallRightKey);

      // 셀 클릭: 배치 단계에서 빈 칸만 (이동은 조이스틱 패널로)
      const isCellClickable = isMyTurn && phase === 'placing' && !piece;
      const handleCellClick = () => {
        if (isCellClickable) onCellClick(row, col);
      };

      cells.push(
        <div
          key={key}
          className={[
            'wb-cell',
            isCellClickable ? 'clickable' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={handleCellClick}
        >
          {/* 말 (사각 / 원형) */}
          {piece && (
            <div
              className={[
                'wb-piece',
                piece.color,
                piece.shape === 'square' ? 'square' : 'circle',
                isSelected ? 'selected' : '',
                isMoved ? 'moved' : '',
                isPreviewOrigin ? 'preview-origin' : '',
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

          {/* 이동 미리보기 (반투명 말) */}
          {isPreviewTarget && (
            <div
              className={[
                'wb-piece',
                movingPiece.color,
                movingPiece.shape === 'square' ? 'square' : 'circle',
                'preview-ghost',
              ].join(' ')}
            />
          )}

          {/* 아래쪽 벽 (설치됨, 부술 예정이면 표시) */}
          {hasWallDown && row < boardSize - 1 && (
            <div className={`wb-wall-h${preview?.breakWall === wallDownKey ? ' breaking' : ''}`} />
          )}

          {/* 오른쪽 벽 (설치됨, 부술 예정이면 표시) */}
          {hasWallRight && col < boardSize - 1 && (
            <div className={`wb-wall-v${preview?.breakWall === wallRightKey ? ' breaking' : ''}`} />
          )}

          {/* 벽 설치 후보 (클릭 영역) */}
          {isMyTurn && wallOptionSet.has(wallDownKey) && (
            <div
              className={`wb-wall-trigger-h option${pendingWall === wallDownKey ? ' pending' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onWallClick(wallDownKey);
              }}
            />
          )}
          {isMyTurn && wallOptionSet.has(wallRightKey) && (
            <div
              className={`wb-wall-trigger-v option${pendingWall === wallRightKey ? ' pending' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onWallClick(wallRightKey);
              }}
            />
          )}
        </div>
      );
    }
  }

  return (
    <div className="wb-board-wrap">
      <div className="wb-board">{cells}</div>
      {children}
    </div>
  );
}
