/**
 * WallBaduk - 플레이 화면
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
  breakWall,
  skipWallAction,
} from '../../../services/games/supabaseWallBaduk';
import { isValidMove } from '../../../utils/games/wallBadukLogic';
import WallBadukBoard from './WallBadukBoard';
import RulesModal from './RulesModal';

const COLOR_LABEL = { black: '흑', white: '백' };
const COLOR_TURN_DOT = { black: '#475569', white: '#e2e8f0' };

export default function WallBadukPlay({ roomId, myColor, players, onLeave }) {
  const [gameState, setGameState] = useState(null);
  const [selectedPiece, setSelectedPiece] = useState(null); // pieceId
  const [validMoves, setValidMoves] = useState([]);
  const [wallMode, setWallMode] = useState(null); // 'place' | 'break' | null
  const [message, setMessage] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [opponentLeft, setOpponentLeft] = useState(false);

  const channelRef = useRef(null);
  const busyRef = useRef(false);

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
      }
    );

    return () => {
      if (channelRef.current) {
        unsubscribeFromRoom(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [roomId]); // eslint-disable-line

  // 상대방 이탈 감지
  useEffect(() => {
    if (!players || players.length < 2) {
      setOpponentLeft(true);
    } else {
      setOpponentLeft(false);
    }
  }, [players]);

  // 선택 취소 + validMoves 초기화
  const clearSelection = () => {
    setSelectedPiece(null);
    setValidMoves([]);
  };

  // 에러 메시지 자동 소멸
  useEffect(() => {
    if (!errMsg) return;
    const t = setTimeout(() => setErrMsg(''), 3000);
    return () => clearTimeout(t);
  }, [errMsg]);

  // 액션 단계 메시지 갱신
  useEffect(() => {
    if (!gameState) { setMessage(''); return; }
    const { phase, currentTurn, turnSubPhase, placingCounts } = gameState;
    const isMyTurn = myColor === currentTurn;
    const colorLabel = COLOR_LABEL[currentTurn] || currentTurn;

    if (phase === 'placing') {
      const total = (placingCounts?.black ?? 0) + (placingCounts?.white ?? 0);
      if (isMyTurn) {
        setMessage(`내 차례 — 말을 놓을 칸을 선택하세요 (${total + 1}/8)`);
      } else {
        setMessage(`${colorLabel}이 말을 놓는 중... (${total + 1}/8)`);
      }
    } else if (phase === 'playing') {
      if (!isMyTurn) {
        setMessage(`${colorLabel}의 차례`);
        clearSelection();
        setWallMode(null);
      } else if (turnSubPhase === 'move') {
        if (selectedPiece) {
          setMessage('이동할 목적지를 선택하세요 (녹색 칸)');
        } else {
          setMessage('내 차례 — 이동할 말을 선택하세요');
        }
      } else if (turnSubPhase === 'wall') {
        if (!wallMode) {
          setMessage('벽 액션을 선택하세요');
        } else if (wallMode === 'place') {
          setMessage('벽을 설치할 경계를 클릭하세요');
        } else if (wallMode === 'break') {
          setMessage('부술 벽을 클릭하세요 (빨간색)');
        }
      }
    } else if (phase === 'finished') {
      setMessage('게임 종료!');
    }
  }, [gameState, myColor, selectedPiece, wallMode]); // eslint-disable-line

  // 말 선택 시 validMoves 계산
  const computeValidMoves = (pieceId, pieces, walls) => {
    const boardSize = 7;
    const moves = [];
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        if (isValidMove(pieces, walls, pieceId, r, c)) {
          moves.push({ row: r, col: c });
        }
      }
    }
    return moves;
  };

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

  // 셀 클릭 (배치 or 이동 목적지)
  const handleCellClick = (row, col) => {
    if (!gameState || !myColor) return;
    const { phase, currentTurn, turnSubPhase, pieces, walls } = gameState;
    if (myColor !== currentTurn) return;

    if (phase === 'placing') {
      act(async () => {
        const result = await placePiece(roomId, myColor, row, col);
        if (result?.error) throw new Error(result.error);
      });
    } else if (phase === 'playing' && turnSubPhase === 'move') {
      if (!selectedPiece) return;
      act(async () => {
        const result = await movePiece(roomId, myColor, selectedPiece, row, col);
        if (result?.error) throw new Error(result.error);
        clearSelection();
        // wall 단계로 넘어가므로 wallMode 초기화
        setWallMode(null);
      });
    }
  };

  // 말 클릭 (선택 or 취소)
  const handlePieceClick = (pieceId, row, col) => {
    if (!gameState || !myColor) return;
    const { phase, currentTurn, turnSubPhase, pieces, walls } = gameState;
    if (phase !== 'playing' || turnSubPhase !== 'move' || myColor !== currentTurn) return;

    if (selectedPiece === pieceId) {
      // 같은 말 다시 클릭 → 선택 취소
      clearSelection();
    } else {
      setSelectedPiece(pieceId);
      const moves = computeValidMoves(pieceId, pieces, walls);
      setValidMoves(moves);
    }
  };

  // 벽 클릭
  const handleWallClick = (wallKey) => {
    if (!gameState || !myColor || !wallMode) return;
    const { phase, currentTurn, turnSubPhase } = gameState;
    if (phase !== 'playing' || turnSubPhase !== 'wall' || myColor !== currentTurn) return;

    if (wallMode === 'place') {
      act(async () => {
        const result = await placeWall(roomId, myColor, wallKey);
        if (result?.error) throw new Error(result.error);
        setWallMode(null);
      });
    } else if (wallMode === 'break') {
      act(async () => {
        const result = await breakWall(roomId, myColor, wallKey);
        if (result?.error) throw new Error(result.error);
        setWallMode(null);
      });
    }
  };

  // 제자리 (현재 선택된 말의 위치로 이동)
  const handleStay = () => {
    if (!gameState || !selectedPiece) return;
    const piece = gameState.pieces.find((p) => p.id === selectedPiece);
    if (!piece) return;
    act(async () => {
      const result = await movePiece(roomId, myColor, selectedPiece, piece.row, piece.col);
      if (result?.error) throw new Error(result.error);
      clearSelection();
      setWallMode(null);
    });
  };

  // 패스
  const handlePass = () => {
    act(async () => {
      const result = await skipWallAction(roomId, myColor);
      if (result?.error) throw new Error(result.error);
      setWallMode(null);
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

  const { phase, currentTurn, turnSubPhase, scores, winner, wallBreakUsed } = gameState;
  const isMyTurn = myColor === currentTurn;
  const myPlayer = players?.find((p) => p.color === myColor);
  const oppPlayer = players?.find((p) => p.color !== myColor);

  // 종료 화면
  if (phase === 'finished') {
    const winnerLabel =
      winner === 'draw'
        ? '무승부'
        : winner === myColor
        ? '승리!'
        : '패배...';
    const winnerColor =
      winner === 'draw' ? '#fbbf24' : winner === myColor ? '#34d399' : '#f87171';

    return (
      <div className="wb-play-wrap">
        <button className="wb-rules-btn" onClick={() => setShowRules(true)}>📖</button>
        {showRules && <RulesModal onClose={() => setShowRules(false)} />}

        <div className="wb-winner-banner" style={{ color: winnerColor, borderColor: winnerColor }}>
          {winner === 'draw'
            ? '무승부!'
            : `${COLOR_LABEL[winner] ?? winner} 승리!`}
        </div>

        <div className="wb-score-row">
          <div className="wb-score-card black">
            <div className="wb-score-label">흑 ({myColor === 'black' ? '나' : oppPlayer?.player_name ?? '상대'})</div>
            <div className="wb-score-value">{scores?.black ?? 0}</div>
            <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>칸</div>
          </div>
          <div className="wb-score-card white">
            <div className="wb-score-label">백 ({myColor === 'white' ? '나' : oppPlayer?.player_name ?? '상대'})</div>
            <div className="wb-score-value">{scores?.white ?? 0}</div>
            <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>칸</div>
          </div>
        </div>

        <WallBadukBoard
          gameState={gameState}
          myColor={myColor}
          selectedPiece={null}
          validMoves={[]}
          wallMode={null}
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

  return (
    <div className="wb-play-wrap">
      <button className="wb-rules-btn" onClick={() => setShowRules(true)}>📖</button>
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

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
        </div>
      </div>

      {/* 액션 메시지 */}
      <div className={`wb-action-msg${isMyTurn ? ' my-turn' : ''}`}>
        {message}
      </div>

      {/* 상대방 이탈 배너 */}
      {opponentLeft && (
        <div className="wb-opponent-left-banner">
          상대방이 나갔습니다.
        </div>
      )}

      {/* 보드 */}
      <WallBadukBoard
        gameState={gameState}
        myColor={myColor}
        selectedPiece={selectedPiece}
        validMoves={validMoves}
        wallMode={wallMode}
        onCellClick={handleCellClick}
        onPieceClick={handlePieceClick}
        onWallClick={handleWallClick}
      />

      {/* 액션 버튼 영역 */}
      <div className="wb-action-bar">
        {/* 이동 단계: 말이 선택됐을 때 제자리 버튼 */}
        {isMyTurn && phase === 'playing' && turnSubPhase === 'move' && selectedPiece && (
          <div className="wb-action-bar-row">
            <button
              className="wb-action-btn wb-action-btn-stay"
              onClick={handleStay}
              disabled={busy}
            >
              제자리
            </button>
            <button
              className="wb-action-btn wb-action-btn-pass"
              onClick={clearSelection}
              disabled={busy}
            >
              선택 취소
            </button>
          </div>
        )}

        {/* 벽 단계: 모드 선택 버튼 */}
        {isMyTurn && phase === 'playing' && turnSubPhase === 'wall' && (
          <div className="wb-action-bar-row">
            <button
              className={`wb-action-btn wb-action-btn-wall-place${wallMode === 'place' ? ' active' : ''}`}
              onClick={() => setWallMode(wallMode === 'place' ? null : 'place')}
              disabled={busy}
            >
              벽 설치
            </button>
            <button
              className={`wb-action-btn wb-action-btn-wall-break${wallMode === 'break' ? ' active' : ''}`}
              onClick={() => setWallMode(wallMode === 'break' ? null : 'break')}
              disabled={busy || wallBreakUsed?.[myColor]}
              title={wallBreakUsed?.[myColor] ? '이미 사용함' : ''}
            >
              {wallBreakUsed?.[myColor] ? '부수기 (사용됨)' : '벽 부수기'}
            </button>
            <button
              className="wb-action-btn wb-action-btn-pass"
              onClick={handlePass}
              disabled={busy}
            >
              패스
            </button>
          </div>
        )}
      </div>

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
