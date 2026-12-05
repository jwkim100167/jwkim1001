/**
 * WallBaduk - 턴 조작 패널 (보드 위 반투명 오버레이)
 *
 * 이동 단계: 말 선택 → 조이스틱으로 한 칸씩 이동 미리보기 → 여기서 멈춤(확정) / 다시
 *   - 사각 말: 첫 방향 이후 같은 방향만 가능 (최대 2칸)
 *   - 원형 말: 첫 방향 이후 수직 방향만 가능 (ㄱ자, 최대 2칸)
 *   - 벽에 막힌 방향은 벽 부수기가 남아 있으면 💥 표시 → 확인 후 부수고 이동
 * 벽 단계: 조이스틱으로 이동한 말의 어느 면에 세울지 고른 뒤 "벽 설치 확정"
 *
 * Props:
 *   subPhase      — 'move' | 'wall'
 *   myPieces      — 내 말 목록
 *   selectedPiece — 선택된 말 id
 *   path          — 현재 미리보기 경로 (방향 배열)
 *   stepOptions   — { up|down|left|right: 'ok' | 'break' | null }
 *   wallSides     — { up|down|left|right: wallKey | null } (벽 단계)
 *   pendingWall   — 벽 단계에서 고른 벽 키 (확정 전)
 *   canStay       — 제자리 허용 여부
 *   busy
 *   onSelectPiece(id), onStep(dir), onReset(), onConfirm(), onStay(),
 *   onPickWall(key | null), onConfirmWall()
 */
import { useState, useEffect } from 'react';

const ARROWS = { up: '▲', down: '▼', left: '◀', right: '▶' };
const DIR_LABEL = { up: '위', down: '아래', left: '왼쪽', right: '오른쪽' };
const SHAPE_ICON = { square: '⬛', circle: '⚪' };
const SHAPE_NAME = { square: '사각', circle: '원형' };

export default function TurnPad({
  subPhase,
  myPieces = [],
  selectedPiece,
  path = [],
  stepOptions = {},
  wallSides = {},
  pendingWall = null,
  canStay,
  busy,
  onSelectPiece,
  onStep,
  onReset,
  onConfirm,
  onStay,
  onPickWall,
  onConfirmWall,
}) {
  const [faded, setFaded] = useState(false);
  const [breakDir, setBreakDir] = useState(null); // 벽 부수기 확인 대기 방향

  // 선택한 말이나 경로가 바뀌면 대기 중인 부수기 확인은 무효
  useEffect(() => { setBreakDir(null); }, [selectedPiece, path.length, subPhase]);

  const selected = myPieces.find((p) => p.id === selectedPiece);
  const pathFull = path.length >= 2;

  // 말 이름: 같은 종류가 여러 개면 번호 표시
  const pieceName = (piece) => {
    const same = myPieces.filter((p) => p.shape === piece.shape);
    const num = same.length > 1 ? ` ${same.indexOf(piece) + 1}` : '';
    return `${SHAPE_ICON[piece.shape]} ${SHAPE_NAME[piece.shape]}${num}`;
  };

  const handleDir = (dir) => {
    if (busy) return;
    if (subPhase === 'wall') {
      if (wallSides[dir]) onPickWall(wallSides[dir] === pendingWall ? null : wallSides[dir]);
      return;
    }
    const opt = stepOptions[dir];
    if (opt === 'ok') onStep(dir);
    else if (opt === 'break') setBreakDir(dir);
  };

  const dirButton = (dir) => {
    let state = null;
    if (subPhase === 'wall') state = wallSides[dir] ? 'ok' : null;
    else if (selected && !pathFull) state = stepOptions[dir];
    const picked = subPhase === 'wall' && wallSides[dir] && wallSides[dir] === pendingWall;
    return (
      <button
        key={dir}
        className={[
          'wb-pad-dir',
          `wb-pad-${dir}`,
          state === 'break' ? 'break' : '',
          subPhase === 'wall' ? 'wall' : '',
          picked ? 'picked' : '',
        ].filter(Boolean).join(' ')}
        disabled={!state || busy}
        onClick={() => handleDir(dir)}
        aria-label={DIR_LABEL[dir]}
      >
        {state === 'break' ? '💥' : ARROWS[dir]}
      </button>
    );
  };

  return (
    <div className={`wb-pad-overlay${breakDir ? ' blocking' : ''}`}>
      <div className={`wb-pad${faded ? ' faded' : ''}`}>
        <button
          className="wb-pad-eye"
          onClick={() => setFaded((f) => !f)}
          title={faded ? '패널 진하게' : '판 보기 (패널 흐리게)'}
        >
          {faded ? '🎮' : '👁'}
        </button>

        <div className="wb-pad-title">
          {subPhase === 'wall' ? '🧱 벽을 세울 면을 고르세요' : '🎯 이동할 말을 고르세요'}
        </div>

        {/* 말 선택 (이동 단계) */}
        {subPhase === 'move' && (
          <div className="wb-pad-pieces">
            {myPieces.map((p) => (
              <button
                key={p.id}
                className={`wb-pad-piece${p.id === selectedPiece ? ' active' : ''}`}
                onClick={() => onSelectPiece(p.id)}
                disabled={busy}
              >
                {pieceName(p)}
              </button>
            ))}
          </div>
        )}

        {/* 조이스틱 */}
        <div className="wb-pad-stick">
          {dirButton('up')}
          {dirButton('left')}
          <div className="wb-pad-center">
            {subPhase === 'wall' ? '🧱' : selected ? SHAPE_ICON[selected.shape] : '·'}
            {subPhase === 'move' && selected && <span className="wb-pad-steps">{path.length}/2</span>}
          </div>
          {dirButton('right')}
          {dirButton('down')}
        </div>

        {/* 하단 버튼 (이동 단계) */}
        {subPhase === 'move' && selected && (
          <div className="wb-pad-actions">
            {path.length > 0 && (
              <>
                <button className="wb-pad-btn secondary" onClick={onReset} disabled={busy}>
                  ↺ 다시
                </button>
                <button className="wb-pad-btn primary" onClick={onConfirm} disabled={busy}>
                  {pathFull ? '✅ 이동 확정' : '✋ 여기서 멈춤'}
                </button>
              </>
            )}
            {path.length === 0 && canStay && (
              <button className="wb-pad-btn primary" onClick={onStay} disabled={busy}>
                ⏸ 제자리
              </button>
            )}
          </div>
        )}

        {/* 하단 버튼 (벽 단계) — 면을 고른 뒤 확정해야 설치 */}
        {subPhase === 'wall' && pendingWall && (
          <div className="wb-pad-actions">
            <button className="wb-pad-btn secondary" onClick={() => onPickWall(null)} disabled={busy}>
              취소
            </button>
            <button className="wb-pad-btn primary" onClick={onConfirmWall} disabled={busy}>
              🧱 벽 설치 확정
            </button>
          </div>
        )}

        {/* 벽 부수기 확인 */}
        {breakDir && (
          <div className="wb-pad-confirm">
            <p>💥 벽 부수기를 사용하시겠습니까?<br /><small>게임 중 한 번만 쓸 수 있어요</small></p>
            <div className="wb-pad-actions">
              <button className="wb-pad-btn secondary" onClick={() => setBreakDir(null)}>
                아니오
              </button>
              <button
                className="wb-pad-btn danger"
                onClick={() => { onStep(breakDir); setBreakDir(null); }}
              >
                부수고 이동
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
