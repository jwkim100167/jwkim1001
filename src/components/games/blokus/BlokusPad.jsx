/**
 * Blokus - 블럭 조작 패널 (보드 위 반투명 오버레이, 벽바둑 TurnPad 형식)
 *
 * 블럭을 고른 내 차례에만 표시:
 *   조이스틱으로 한 칸씩 이동 → 회전/뒤집기 → 여기에 놓기 / 취소
 *   👁 버튼으로 패널을 거의 투명하게 만들어 판을 확인할 수 있음
 *   position 으로 위/아래에 붙어 이동 중인 블럭을 가리지 않음
 *
 * Props:
 *   pieceCells — 회전/뒤집기가 적용된 블럭 셀 [[r,c], ...]
 *   color      — 내 색 hex
 *   valid      — 현재 위치에 놓을 수 있는지
 *   canMove    — { up, down, left, right: boolean }
 *   position   — 'top' | 'bottom'
 *   faded      — 흐리게 상태 (부모가 보관 → 턴 안에서 블럭을 바꿔도 유지)
 *   onToggleFade(), onMove(dr, dc), onRotate(), onFlip(), onCancel(), onPlace()
 */

const DIRS = {
  up: { arrow: '▲', label: '위', delta: [-1, 0] },
  down: { arrow: '▼', label: '아래', delta: [1, 0] },
  left: { arrow: '◀', label: '왼쪽', delta: [0, -1] },
  right: { arrow: '▶', label: '오른쪽', delta: [0, 1] },
};

export default function BlokusPad({
  pieceCells,
  color,
  valid,
  canMove = {},
  position = 'bottom',
  faded = false,
  onToggleFade,
  onMove,
  onRotate,
  onFlip,
  onCancel,
  onPlace,
}) {
  const dirButton = (dir) => (
    <button
      key={dir}
      className={`blk-pad-dir blk-pad-${dir}`}
      disabled={!canMove[dir]}
      onClick={() => onMove(...DIRS[dir].delta)}
      aria-label={DIRS[dir].label}
    >
      {DIRS[dir].arrow}
    </button>
  );

  return (
    <div className={`blk-pad-overlay blk-pad-${position}`}>
      <div className={`blk-pad${faded ? ' faded' : ''}`}>
        <button
          className="blk-pad-eye"
          onClick={onToggleFade}
          title={faded ? '패널 진하게' : '판 보기 (패널 흐리게)'}
        >
          {faded ? '🎮' : '👁'}
        </button>


        <div className="blk-pad-body">
          {/* 조이스틱 — 가운데는 현재 블럭 미리보기 (못 놓으면 빨강) */}
          <div className="blk-pad-stick">
            {dirButton('up')}
            {dirButton('left')}
            <div className={`blk-pad-center${valid ? '' : ' invalid'}`}>
              <PieceMini cells={pieceCells} color={valid ? color : '#ef4444'} />
            </div>
            {dirButton('right')}
            {dirButton('down')}
          </div>

          {/* 회전 / 뒤집기 / 취소 / 놓기 */}
          <div className="blk-pad-side">
            <div className="blk-pad-actions">
              <button className="blk-pad-btn secondary" onClick={onRotate}>↻ 회전</button>
              <button className="blk-pad-btn secondary" onClick={onFlip}>↔ 뒤집기</button>
            </div>
            <button className="blk-pad-btn primary" onClick={onPlace} disabled={!valid}>
              ✅ 여기에 놓기
            </button>
            <button className="blk-pad-btn danger" onClick={onCancel}>✕ 취소</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Piece Mini Renderer (패널 미리보기 + 피스 목록 공용) ──
export function PieceMini({ cells, color }) {
  const SIZE = 5;
  const cellSet = new Set(cells.map(([r, c]) => `${r},${c}`));

  return (
    <div
      className="blk-piece-mini"
      style={{
        gridTemplateColumns: `repeat(${SIZE}, 1fr)`,
        gridTemplateRows: `repeat(${SIZE}, 1fr)`,
      }}
    >
      {Array.from({ length: SIZE * SIZE }).map((_, i) => {
        const r = Math.floor(i / SIZE);
        const c = i % SIZE;
        return (
          <div
            key={i}
            className="blk-piece-mini-cell"
            style={{ background: cellSet.has(`${r},${c}`) ? color : 'transparent' }}
          />
        );
      })}
    </div>
  );
}
