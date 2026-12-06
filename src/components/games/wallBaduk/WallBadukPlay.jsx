/**
 * WallBaduk - 플레이 화면 (2인 / 3인 공용)
 * Props: { roomId, myColor, players, onLeave }
 */
import { useState, useEffect, useRef } from 'react';
import {
  subscribeToRoom,
  unsubscribeFromRoom,
  getRoomData,
  placePiece,
  movePiece,
  placeWall,
  timeoutTurn,
  canBreakWall,
  endGameByLeave,
} from '../../../services/games/supabaseWallBaduk';
import {
  getWallOptions,
  hasAnyMove,
  getModeConfig,
  remainingShapes,
  simulatePath,
  getStepOptions,
  wallKeyForSide,
  DIR_DELTA,
  COLOR_LABEL,
} from '../../../utils/games/wallBadukLogic';
import WallBadukBoard from './WallBadukBoard';
import TurnPad from './TurnPad';
import RulesModal from './RulesModal';
import './WallBadukGame.css'; // 미니게임천국(BrainHub) 방에서 단독으로 렌더링될 때도 스타일 적용

const COLOR_TURN_DOT = { black: '#475569', white: '#e2e8f0', red: '#ef4444', green: '#22c55e', blue: '#3b82f6' };
const SHAPE_LABEL = { square: '⬛ 사각', circle: '⚪ 원형' };
// 다른 클라이언트는 마감 후 이만큼 더 기다렸다가 대신 시간 초과 처리 (현재 플레이어 이탈 대비)
const OPPONENT_TIMEOUT_GRACE_MS = 5000;

export default function WallBadukPlay({ roomId, myColor, players, onLeave }) {
  const [gameState, setGameState] = useState(null);
  const [selectedPiece, setSelectedPiece] = useState(null); // pieceId
  const [path, setPath] = useState([]);                     // 조이스틱 이동 미리보기 경로
  const [pendingWall, setPendingWall] = useState(null);     // 골랐지만 확정 전인 벽 키
  const [placeShape, setPlaceShape] = useState('square');   // 3인 배치 시 놓을 말 종류
  const [message, setMessage] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const channelRef = useRef(null);
  const busyRef = useRef(false);
  const timeoutSentRef = useRef(null); // 시간 초과 처리를 요청한 turnNo
  const leaveSentRef = useRef(false);  // 이탈 종료 요청 여부

  const mode = gameState?.mode ?? 2;
  const modeCfg = getModeConfig(mode);

  // 방 구독
  useEffect(() => {
    if (!roomId) return;

    const loadState = async () => {
      try {
        const room = await getRoomData(roomId);
        if (room?.game_state) setGameState(room.game_state);
      } catch { /* ignore */ }
    };

    loadState();

    channelRef.current = subscribeToRoom(
      roomId,
      loadState,
      () => {
        // 방이 삭제됨 (호스트가 나감)
        onLeave?.();
      },
      'play' // 로비 채널과 분리 (같은 topic 이면 realtime-js 가 채널을 공유함)
    );

    return () => {
      if (channelRef.current) {
        unsubscribeFromRoom(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [roomId]); // eslint-disable-line


  // 선택 취소 + 미리보기 경로 초기화
  const clearSelection = () => {
    setSelectedPiece(null);
    setPath([]);
  };

  // 턴/단계가 바뀌면 확정 전 벽 선택 초기화
  useEffect(() => {
    setPendingWall(null);
  }, [gameState?.turnNo, gameState?.turnSubPhase]);

  // 에러 메시지 자동 소멸
  useEffect(() => {
    if (!errMsg) return;
    const t = setTimeout(() => setErrMsg(''), 3000);
    return () => clearTimeout(t);
  }, [errMsg]);

  // 배치 단계: 놓을 수 있는 말 종류가 바뀌면 선택값 보정
  const myRemainingShapes =
    gameState?.phase === 'placing' && myColor ? remainingShapes(gameState, myColor) : [];
  useEffect(() => {
    if (myRemainingShapes.length > 0 && !myRemainingShapes.includes(placeShape)) {
      setPlaceShape(myRemainingShapes[0]);
    }
  }, [myRemainingShapes.join(','), placeShape]); // eslint-disable-line

  // 액션 단계 메시지 갱신
  useEffect(() => {
    if (!gameState) { setMessage(''); return; }
    const { phase, currentTurn, turnSubPhase, placeIndex } = gameState;
    const isMyTurn = myColor === currentTurn;
    const colorLabel = COLOR_LABEL[currentTurn] || currentTurn;

    if (phase === 'placing') {
      const step = `${(placeIndex ?? 0) + 1}/${modeCfg.placeOrder.length}`;
      if (isMyTurn) {
        setMessage(`내 차례 — 말을 놓을 칸을 선택하세요 (${step})`);
      } else {
        setMessage(`${colorLabel}이 말을 놓는 중... (${step})`);
      }
    } else if (phase === 'playing') {
      if (!isMyTurn) {
        setMessage(`${colorLabel}의 차례`);
        clearSelection();
      } else if (turnSubPhase === 'move') {
        const allowBreak = canBreakWall(gameState, myColor);
        if (!hasAnyMove(gameState.pieces, gameState.walls, myColor, gameState.boardSize, allowBreak)) {
          setMessage('움직일 수 있는 말이 없습니다 — 말을 고르고 제자리를 누르세요');
        } else if (selectedPiece) {
          setMessage('방향을 눌러 이동하고, 원하는 곳에서 멈추세요');
        } else {
          setMessage('내 차례 — 이동할 말을 선택하세요');
        }
      } else if (turnSubPhase === 'wall') {
        setMessage('벽을 세울 면을 고르세요');
      }
    } else if (phase === 'finished') {
      setMessage('게임 종료!');
    }
  }, [gameState, myColor, selectedPiece]); // eslint-disable-line

  // 타이머 틱 (배치 + 게임 단계)
  const timedPhase = gameState?.phase === 'placing' || gameState?.phase === 'playing';
  useEffect(() => {
    if (!timedPhase) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timedPhase]);

  // 시간 초과 처리: 현재 플레이어는 마감 즉시, 다른 플레이어는 유예 시간 후 대신 처리
  useEffect(() => {
    if (!gameState || !timedPhase || !gameState.turnDeadline) return;
    const { turnNo, turnDeadline, currentTurn } = gameState;
    const waitUntil = turnDeadline + (currentTurn === myColor ? 0 : OPPONENT_TIMEOUT_GRACE_MS);
    if (now < waitUntil || timeoutSentRef.current === turnNo) return;
    timeoutSentRef.current = turnNo;
    clearSelection();
    timeoutTurn(roomId, turnNo).then((result) => {
      if (result?.error) setErrMsg(result.error);
    });
  }, [now, gameState, timedPhase, myColor, roomId]);

  // 게임 중 플레이어 이탈 감지 → 게임 종료 (탭 닫기 포함, 남은 사람 화면에서 처리)
  useEffect(() => {
    if (!gameState || !timedPhase || !Array.isArray(players) || leaveSentRef.current) return;
    const present = new Set(players.map((p) => p.color));
    const order = gameState.turnOrder ?? modeCfg.colors;
    const leftColors = order.filter((c) => !present.has(c));
    if (leftColors.length === 0) return;
    leaveSentRef.current = true;
    clearSelection();
    endGameByLeave(roomId, leftColors).then((result) => {
      if (result?.error) {
        leaveSentRef.current = false;
        setErrMsg(result.error);
      }
    });
  }, [players, gameState, timedPhase, roomId]); // eslint-disable-line

  // 액션 래퍼
  const act = async (fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrMsg('');
    try {
      await fn();
    } catch (e) {
      setErrMsg(e.message || '오류가 발생했습니다.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // 셀 클릭 (배치 단계 전용 — 이동은 조이스틱 패널로)
  const handleCellClick = (row, col) => {
    if (!gameState || !myColor) return;
    if (gameState.phase !== 'placing' || myColor !== gameState.currentTurn) return;
    act(async () => {
      const result = await placePiece(roomId, myColor, row, col, placeShape);
      if (result?.error) throw new Error(result.error);
    });
  };

  // 말 선택 (보드에서 클릭 또는 패널에서 선택) — 다른 말을 고르면 경로 초기화
  const handlePieceClick = (pieceId) => {
    if (!gameState || !myColor) return;
    const { phase, currentTurn, turnSubPhase } = gameState;
    if (phase !== 'playing' || turnSubPhase !== 'move' || myColor !== currentTurn) return;
    const piece = gameState.pieces.find((p) => p.id === pieceId);
    if (piece?.color !== myColor) return;
    setSelectedPiece(pieceId);
    setPath([]);
  };

  // 조이스틱 한 칸 이동 (미리보기) — 현재 말/경로 기준으로 다시 검증
  const handleStep = (dir) => {
    if (!gameState || !selectedPiece || path.length >= 2) return;
    const opts = getStepOptions(
      gameState.pieces, gameState.walls, selectedPiece, path,
      gameState.boardSize, canBreakWall(gameState, myColor)
    );
    if (!opts[dir]) return;
    setPath([...path, dir]);
  };

  // 이동 확정 (여기서 멈춤)
  const handleConfirmMove = () => {
    if (!selectedPiece || path.length === 0) return;
    const movePath = path;
    act(async () => {
      const result = await movePiece(roomId, myColor, selectedPiece, movePath);
      if (result?.error) throw new Error(result.error);
      clearSelection();
    });
  };

  // 벽 면 고르기 (보드의 노란 면 또는 패널 방향) — 확정 전까지는 선택만
  const handlePickWall = (wallKey) => {
    if (!gameState || !myColor) return;
    const { phase, currentTurn, turnSubPhase } = gameState;
    if (phase !== 'playing' || turnSubPhase !== 'wall' || myColor !== currentTurn) return;
    setPendingWall(wallKey);
  };

  // 벽 설치 확정
  const handleConfirmWall = () => {
    if (!pendingWall) return;
    const wallKey = pendingWall;
    act(async () => {
      const result = await placeWall(roomId, myColor, wallKey);
      if (result?.error) throw new Error(result.error);
      setPendingWall(null);
    });
  };

  // 제자리 — 내 말이 모두 움직일 수 없을 때만 허용
  const handleStay = () => {
    if (!gameState || !selectedPiece) return;
    act(async () => {
      const result = await movePiece(roomId, myColor, selectedPiece, []);
      if (result?.error) throw new Error(result.error);
      clearSelection();
    });
  };

  // 렌더링
  if (!gameState) {
    return (
      <div className="wb-play-wrap">
        <div className="wb-waiting-msg">
          <span className="wb-spinner" />
          게임 로딩 중...
        </div>
      </div>
    );
  }

  const { phase, currentTurn, turnSubPhase, winner, turnDeadline } = gameState;
  const isMyTurn = myColor === currentTurn;
  const nameOf = (color) =>
    color === myColor ? '나' : players?.find((p) => p.color === color)?.player_name ?? '상대';

  const rulesBtn = <button className="wb-rules-btn" onClick={() => setShowRules(true)}>📖</button>;
  const rulesModal = showRules && <RulesModal mode={mode} onClose={() => setShowRules(false)} />;

  // 종료 화면 — 플레이어 이탈로 끝난 경우 (승패 없음)
  if (phase === 'finished' && gameState.endReason === 'left') {
    const leftLabel = (gameState.leftColors ?? []).map((c) => COLOR_LABEL[c] ?? c).join(', ');
    return (
      <div className="wb-play-wrap">
        {rulesBtn}
        {rulesModal}

        <div className="wb-winner-banner" style={{ color: '#f87171', borderColor: '#f87171' }}>
          {leftLabel ? `${leftLabel} 플레이어가 나가서` : '플레이어가 나가서'} 게임이 종료되었습니다
        </div>

        <WallBadukBoard
          gameState={gameState}
          myColor={myColor}
          selectedPiece={null}
          onCellClick={() => {}}
          onPieceClick={() => {}}
          onWallClick={() => {}}
        />

        <div className="wb-action-bar">
          <button className="wb-btn wb-btn-leave wb-btn-full" onClick={onLeave}>
            나가기
          </button>
        </div>
      </div>
    );
  }

  // 종료 화면
  if (phase === 'finished') {
    const ranking = gameState.ranking?.length
      ? gameState.ranking
      : modeCfg.colors.map((color) => ({ color, score: gameState.scores?.[color] ?? 0, rank: null }));
    const myRank = ranking.find((r) => r.color === myColor)?.rank;
    const bannerColor =
      winner === 'draw' ? '#fbbf24' : myRank === 1 ? '#34d399' : '#f87171';
    const bannerText =
      winner !== 'draw'
        ? `${COLOR_LABEL[winner] ?? winner} 승리!`
        : modeCfg.players === 2
        ? '무승부!'
        : `공동 1위! (${ranking.filter((r) => r.rank === 1).map((r) => COLOR_LABEL[r.color]).join(', ')})`;

    return (
      <div className="wb-play-wrap">
        {rulesBtn}
        {rulesModal}

        <div className="wb-winner-banner" style={{ color: bannerColor, borderColor: bannerColor }}>
          {bannerText}
        </div>

        <div className="wb-score-row">
          {ranking.map((r) => (
            <div key={r.color} className={`wb-score-card ${r.color}`}>
              {r.rank && <div className="wb-score-rank">{r.rank}위</div>}
              <div className="wb-score-label">{COLOR_LABEL[r.color]} ({nameOf(r.color)})</div>
              <div className="wb-score-value">{r.score}</div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>칸</div>
            </div>
          ))}
        </div>

        <WallBadukBoard
          gameState={gameState}
          myColor={myColor}
          selectedPiece={null}
          onCellClick={() => {}}
          onPieceClick={() => {}}
          onWallClick={() => {}}
        />

        <div className="wb-action-bar">
          <button className="wb-btn wb-btn-leave wb-btn-full" onClick={onLeave}>
            나가기
          </button>
        </div>
      </div>
    );
  }

  const secondsLeft = turnDeadline ? Math.max(0, Math.ceil((turnDeadline - now) / 1000)) : null;
  const { pieces, walls, boardSize } = gameState;
  const myTurnPlaying = isMyTurn && phase === 'playing';
  const allowBreak = myTurnPlaying && canBreakWall(gameState, myColor);
  const canStay =
    myTurnPlaying && turnSubPhase === 'move' &&
    !hasAnyMove(pieces, walls, myColor, boardSize, allowBreak);

  // 이동 미리보기 / 조이스틱 방향 상태
  const previewMove = myTurnPlaying && turnSubPhase === 'move' && selectedPiece
    ? simulatePath(pieces, walls, selectedPiece, path, boardSize, allowBreak)
    : null;
  const preview = previewMove ? { pieceId: selectedPiece, ...previewMove } : null;
  const stepOptions = previewMove
    ? getStepOptions(pieces, walls, selectedPiece, path, boardSize, allowBreak)
    : {};

  // 벽 단계: 이동한 말의 면별 설치 가능 벽
  const movedPiece = pieces.find((p) => p.id === gameState.movedPieceId);
  const wallOptions = myTurnPlaying && turnSubPhase === 'wall'
    ? getWallOptions(walls, movedPiece, boardSize)
    : [];
  const wallSides = {};
  if (movedPiece && wallOptions.length) {
    for (const dir of Object.keys(DIR_DELTA)) {
      const key = wallKeyForSide(movedPiece, dir, boardSize);
      wallSides[dir] = key && wallOptions.includes(key) ? key : null;
    }
  }
  const showShapePicker = isMyTurn && phase === 'placing' && modeCfg.pieceCounts.circle > 0 && !modeCfg.presetPieces.length;

  return (
    <div className="wb-play-wrap">
      {rulesBtn}
      {rulesModal}

      {/* 헤더: 페이즈 + 턴 정보 */}
      <div className="wb-play-header">
        <div className="wb-phase-banner">
          {phase === 'placing' ? '배치 단계' : '게임 진행'}
        </div>
        <div className="wb-turn-info">
          <span
            className="wb-turn-dot"
            style={{ background: COLOR_TURN_DOT[currentTurn] ?? '#888' }}
          />
          <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.9rem' }}>
            {isMyTurn ? '내 차례' : `${COLOR_LABEL[currentTurn] ?? currentTurn}의 차례`}
          </span>
          {secondsLeft !== null && (
            <span className={`wb-timer${secondsLeft <= 10 ? ' urgent' : ''}`}>
              ⏱ {secondsLeft}초
            </span>
          )}
        </div>
      </div>

      {/* 액션 메시지 */}
      <div className={`wb-action-msg${isMyTurn ? ' my-turn' : ''}`}>
        {message}
      </div>

      {/* 3인: 벽 부수기 사용 현황 */}
      {modeCfg.wallBreak && phase === 'playing' && (
        <div className="wb-break-status">
          💥 벽 부수기 남음:{' '}
          {modeCfg.colors
            .filter((c) => !gameState.wallBreakUsed?.[c])
            .map((c) => COLOR_LABEL[c])
            .join(', ') || '없음'}
        </div>
      )}

      {/* 3인 배치 단계: 놓을 말 종류 선택 */}
      {showShapePicker && (
        <div className="wb-shape-picker">
          {['square', 'circle'].map((shape) => (
            <button
              key={shape}
              className={`wb-shape-btn${placeShape === shape ? ' active' : ''}`}
              onClick={() => setPlaceShape(shape)}
              disabled={!myRemainingShapes.includes(shape)}
            >
              {SHAPE_LABEL[shape]}
            </button>
          ))}
        </div>
      )}

      {/* 보드 */}
      <WallBadukBoard
        gameState={gameState}
        myColor={myColor}
        selectedPiece={selectedPiece}
        wallOptions={wallOptions}
        pendingWall={pendingWall}
        preview={preview}
        onCellClick={handleCellClick}
        onPieceClick={handlePieceClick}
        onWallClick={handlePickWall}
      >
        {/* 내 차례: 조이스틱 패널 (보드 위 반투명) */}
        {myTurnPlaying && (
          <TurnPad
            subPhase={turnSubPhase}
            myPieces={pieces.filter((p) => p.color === myColor)}
            selectedPiece={selectedPiece}
            path={path}
            stepOptions={stepOptions}
            wallSides={wallSides}
            pendingWall={pendingWall}
            canStay={canStay}
            busy={busy}
            onSelectPiece={handlePieceClick}
            onStep={handleStep}
            onReset={() => setPath([])}
            onConfirm={handleConfirmMove}
            onStay={handleStay}
            onPickWall={handlePickWall}
            onConfirmWall={handleConfirmWall}
          />
        )}
      </WallBadukBoard>

      {/* 에러 메시지 */}
      {errMsg && <div className="wb-err-msg">{errMsg}</div>}

      {/* 나가기 버튼 */}
      <button
        className="wb-btn wb-btn-leave"
        style={{ marginTop: 4, minWidth: 120 }}
        onClick={onLeave}
      >
        나가기
      </button>
    </div>
  );
}
