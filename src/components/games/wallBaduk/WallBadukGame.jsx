/**
 * WallBaduk - 로비 + 대기실
 * CobraGame.jsx 패턴 기반
 */
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import {
  createRoom,
  joinRoom,
  getRoomPlayers,
  getRoomData,
  leaveRoom,
  deleteRoom,
  deleteRoomIfEmpty,
  promoteToHost,
  startGame,
  subscribeToRoom,
  unsubscribeFromRoom,
} from '../../../services/games/supabaseWallBaduk';
import { getModeConfig, COLOR_LABEL } from '../../../utils/games/wallBadukLogic';
import WallBadukPlay from './WallBadukPlay';
import RulesModal from './RulesModal';
import './WallBadukGame.css';

const COLOR_BORDER = { black: '#475569', white: '#cbd5e1', red: '#ef4444', green: '#22c55e', blue: '#3b82f6' };
const COLOR_AVATAR_BG = { black: '#1e293b', white: '#e2e8f0', red: '#7f1d1d', green: '#14532d', blue: '#1e3a8a' };
const COLOR_AVATAR_TEXT = { black: '#94a3b8', white: '#334155', red: '#fecaca', green: '#bbf7d0', blue: '#bfdbfe' };

/**
 * @param {{ mode?: 2 | 3 }} props - 2: 벽바둑(2인), 3: 벽바둑(3인)
 */
export default function WallBadukGame({ mode = 2 }) {
  const maxPlayers = getModeConfig(mode).players;
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [view, setView] = useState('lobby'); // lobby | create | join | waiting
  const [playerName, setPlayerName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [currentRoom, setCurrentRoom] = useState(null);
  const [currentPlayer, setCurrentPlayer] = useState(null);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [firstColor, setFirstColor] = useState(null); // 3인: 방장이 지정한 선 플레이어 색 (null = 방장)

  const channelRef = useRef(null);
  const currentPlayerRef = useRef(null);
  useEffect(() => { currentPlayerRef.current = currentPlayer; }, [currentPlayer]);

  // 방 입장 시 데이터 로드 + 실시간 구독
  useEffect(() => {
    if (!currentRoom) return;

    const loadAll = async () => {
      try {
        const [playersData, roomFull] = await Promise.all([
          getRoomPlayers(currentRoom.id),
          getRoomData(currentRoom.id),
        ]);
        setPlayers(playersData);

        // 호스트 이탈 시 첫 번째 플레이어가 자동 승계
        const self = currentPlayerRef.current;
        if (self) {
          const freshSelf = playersData.find((p) => p.id === self.id);
          if (freshSelf && freshSelf.is_host !== self.is_host) {
            setCurrentPlayer(freshSelf);
            currentPlayerRef.current = freshSelf;
          }
          const hasHost = playersData.some((p) => p.is_host);
          if (!hasHost && playersData.length > 0 && freshSelf && playersData[0].id === freshSelf.id) {
            await promoteToHost(freshSelf.id);
          }
        }

        // 게임 시작 감지
        const phase = roomFull?.game_state?.phase;
        if (phase === 'placing' || phase === 'playing') {
          setGameStarted(true);
        }
      } catch { /* ignore */ }
    };

    loadAll();

    channelRef.current = subscribeToRoom(
      currentRoom.id,
      loadAll,
      () => {
        // 방 삭제됨 (호스트가 나감)
        setCurrentRoom(null);
        setCurrentPlayer(null);
        setPlayers([]);
        setGameStarted(false);
        setView('lobby');
      }
    );

    return () => {
      if (channelRef.current) {
        unsubscribeFromRoom(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [currentRoom]);

  // 게임 시작 Realtime 이벤트 누락 대비 — 3초마다 방 데이터 재조회
  useEffect(() => {
    if (view !== 'waiting' || !currentRoom || gameStarted) return;
    const timer = setInterval(async () => {
      try {
        const roomFull = await getRoomData(currentRoom.id);
        const phase = roomFull?.game_state?.phase;
        if (phase === 'placing' || phase === 'playing') {
          setGameStarted(true);
        }
      } catch { /* ignore */ }
    }, 3000);
    return () => clearInterval(timer);
  }, [view, currentRoom, gameStarted]);

  // 페이지 나갈 때 플레이어 정리
  useEffect(() => {
    if (!currentPlayer) return;
    const handleBeforeUnload = () => leaveRoom(currentPlayer.id);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentPlayer]);

  const handleCreateRoom = async () => {
    if (!isAuthenticated) { setShowLoginPrompt(true); return; }
    if (!playerName.trim()) return setError('이름을 입력해주세요.');
    if (playerName.trim().length > 8) return setError('이름은 8자 이하로 입력해주세요.');
    setLoading(true); setError('');
    try {
      const result = await createRoom(playerName.trim(), user?.uuid ?? null, mode);
      if (result?.error) throw new Error(result.error);
      setCurrentRoom(result.room);
      setCurrentPlayer(result.player);
      setView('waiting');
    } catch (e) {
      setError(e.message || '방 만들기에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!joinCode.trim()) return setError('방 코드를 입력해주세요.');
    if (!playerName.trim()) return setError('이름을 입력해주세요.');
    if (playerName.trim().length > 8) return setError('이름은 8자 이하로 입력해주세요.');
    setLoading(true); setError('');
    try {
      const result = await joinRoom(joinCode.trim(), playerName.trim(), user?.uuid ?? null, mode);
      if (result?.error) throw new Error(result.error);
      setCurrentRoom(result.room);
      setCurrentPlayer(result.player);
      setView('waiting');
    } catch (e) {
      setError(e.message || '방 입장에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    if (currentPlayer) {
      try {
        await leaveRoom(currentPlayer.id);
        if (currentRoom) {
          // 대기실: 방장이 나가면 방 삭제
          // 게임 시작 후: 남은 사람이 이탈 종료/결과 화면을 볼 수 있도록 마지막 사람이 나갈 때 삭제
          if (gameStarted) await deleteRoomIfEmpty(currentRoom.id);
          else if (currentPlayer.is_host) await deleteRoom(currentRoom.id);
        }
      } catch { /* ignore */ }
    }
    setCurrentRoom(null);
    setCurrentPlayer(null);
    setPlayers([]);
    setGameStarted(false);
    setFirstColor(null);
    setError('');
    setView('lobby');
  };

  const handleStartGame = async () => {
    if (players.length < maxPlayers) return;
    setLoading(true); setError('');
    try {
      const first = players.some((p) => p.color === firstColor) ? firstColor : currentPlayer.color;
      const result = await startGame(currentRoom.id, players, mode, first);
      if (result?.error) throw new Error(result.error);
    } catch (e) {
      setError(e.message || '게임 시작에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(currentRoom.code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const goToLobby = () => { setError(''); setView('lobby'); };

  // ────── 게임 진행 중 ──────
  if (view === 'waiting' && gameStarted && currentPlayer) {
    return (
      <WallBadukPlay
        roomId={currentRoom.id}
        myColor={currentPlayer.color}
        players={players}
        onLeave={handleLeave}
      />
    );
  }

  // ────── LOGIN PROMPT ──────
  const loginPromptDialog = showLoginPrompt && (
    <div className="wb-modal-overlay">
      <div className="wb-modal-dialog">
        <p className="wb-modal-msg">방 만들기는 로그인이 필요합니다.{'\n'}로그인하시겠습니까?</p>
        <div className="wb-modal-btns">
          <button className="wb-btn wb-btn-secondary" onClick={() => setShowLoginPrompt(false)}>취소</button>
          <button className="wb-btn wb-btn-primary" onClick={() => navigate('/login')}>로그인</button>
        </div>
      </div>
    </div>
  );

  const rulesBtn = (
    <button className="wb-rules-btn" onClick={() => setShowRules(true)}>📖</button>
  );
  const rulesModal = showRules && <RulesModal mode={mode} onClose={() => setShowRules(false)} />;

  // ────── LOBBY ──────
  if (view === 'lobby') {
    return (
      <div className="wb-wrap">
        {loginPromptDialog}
        {rulesModal}
        {rulesBtn}
        <button className="wb-back-btn" onClick={() => navigate('/')}>← 홈으로</button>
        <div className="wb-container">
          <div className="wb-logo">
            <div className="wb-logo-icon">🧱</div>
            <h1 className="wb-title">벽바둑({maxPlayers}인)</h1>
            <p className="wb-subtitle">벽을 세워 영역을 차지하라</p>
          </div>
          <div className="wb-lobby-actions">
            <button
              className="wb-btn wb-btn-primary"
              onClick={() => isAuthenticated ? setView('create') : setShowLoginPrompt(true)}
            >
              <span className="wb-btn-icon">+</span>방 만들기
            </button>
            <button
              className="wb-btn wb-btn-secondary"
              onClick={() => setView('join')}
            >
              <span className="wb-btn-icon">→</span>방 입장하기
            </button>
          </div>
          <div className="wb-info">
            <div className="wb-info-item">
              <span className="wb-info-num">{maxPlayers}</span>
              <span className="wb-info-label">인원</span>
            </div>
            <div className="wb-info-divider" />
            <div className="wb-info-item">
              <span className="wb-info-num">7×7</span>
              <span className="wb-info-label">보드</span>
            </div>
            <div className="wb-info-divider" />
            <div className="wb-info-item">
              <span className="wb-info-num">실시간</span>
              <span className="wb-info-label">멀티플레이</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ────── CREATE ──────
  if (view === 'create') {
    return (
      <div className="wb-wrap">
        {loginPromptDialog}
        {rulesModal}
        {rulesBtn}
        <button className="wb-back-btn" onClick={goToLobby}>← 뒤로</button>
        <div className="wb-container wb-container-sm">
          <div className="wb-form-header">
            <div className="wb-form-icon">🏠</div>
            <h2>방 만들기</h2>
            <p>이름을 입력하면 방이 생성됩니다.</p>
          </div>
          <div className="wb-form">
            <label className="wb-label">닉네임</label>
            <input
              className="wb-input"
              type="text"
              placeholder="이름 입력 (최대 8자)"
              value={playerName}
              onChange={(e) => { setPlayerName(e.target.value); setError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleCreateRoom()}
              maxLength={8}
              autoFocus
            />
            {error && <div className="wb-error">{error}</div>}
            <button
              className="wb-btn wb-btn-primary wb-btn-full"
              onClick={handleCreateRoom}
              disabled={loading}
            >
              {loading ? '생성 중...' : '방 만들기'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ────── JOIN ──────
  if (view === 'join') {
    return (
      <div className="wb-wrap">
        {rulesModal}
        {rulesBtn}
        <button className="wb-back-btn" onClick={goToLobby}>← 뒤로</button>
        <div className="wb-container wb-container-sm">
          <div className="wb-form-header">
            <div className="wb-form-icon">🔑</div>
            <h2>방 입장하기</h2>
            <p>공유받은 방 코드를 입력하세요.</p>
          </div>
          <div className="wb-form">
            <label className="wb-label">방 코드</label>
            <input
              className="wb-input wb-input-code"
              type="text"
              placeholder="XXXXXX"
              value={joinCode}
              onChange={(e) => { setJoinCode(e.target.value.toUpperCase()); setError(''); }}
              maxLength={6}
              autoFocus
            />
            <label className="wb-label">닉네임</label>
            <input
              className="wb-input"
              type="text"
              placeholder="이름 입력 (최대 8자)"
              value={playerName}
              onChange={(e) => { setPlayerName(e.target.value); setError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleJoinRoom()}
              maxLength={8}
            />
            {error && <div className="wb-error">{error}</div>}
            <button
              className="wb-btn wb-btn-secondary wb-btn-full"
              onClick={handleJoinRoom}
              disabled={loading}
            >
              {loading ? '입장 중...' : '입장하기'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ────── WAITING ──────
  if (view === 'waiting' && currentRoom && currentPlayer) {
    const isHost = currentPlayer.is_host;

    return (
      <div className="wb-wrap">
        {rulesModal}
        {rulesBtn}
        <div className="wb-container">
          <div className="wb-room-header">
            <p className="wb-room-label">방 코드</p>
            <div className="wb-room-code-row">
              <span className="wb-room-code">{currentRoom.code}</span>
              <button className="wb-copy-btn" onClick={handleCopyCode}>
                {copied ? '복사됨!' : '복사'}
              </button>
            </div>
            <p className="wb-room-hint">이 코드를 친구에게 공유하세요</p>
          </div>

          <div className="wb-players-section">
            <div className="wb-players-header">
              <span>플레이어</span>
              <span className="wb-player-count">{players.length} / {maxPlayers}</span>
            </div>
            <div className="wb-player-slots">
              {Array.from({ length: maxPlayers }).map((_, idx) => {
                const p = players[idx];
                const color = p?.color;
                return (
                  <div
                    key={idx}
                    className={`wb-player-slot ${p ? 'occupied' : 'empty'} ${p?.id === currentPlayer.id ? 'me' : ''}`}
                    style={
                      p && color
                        ? { borderLeftColor: COLOR_BORDER[color] ?? '#6366f1' }
                        : {}
                    }
                  >
                    {p ? (
                      <>
                        <span
                          className="wb-player-avatar"
                          style={{
                            background: COLOR_AVATAR_BG[color] ?? '#1e293b',
                            color: COLOR_AVATAR_TEXT[color] ?? '#94a3b8',
                          }}
                        >
                          {p.player_name[0].toUpperCase()}
                        </span>
                        <span className="wb-player-name">
                          {p.player_name}
                          {p.id === currentPlayer.id && <span className="wb-me-badge">나</span>}
                        </span>
                        {p.is_host && <span className="wb-host-badge">방장</span>}
                        {color && (
                          <span className={`wb-color-badge ${color}`}>
                            {COLOR_LABEL[color] ?? color}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="wb-player-avatar empty-avatar">?</span>
                        <span className="wb-player-name empty-name">대기 중...</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3인: 방장이 선 플레이어 지정 */}
          {isHost && maxPlayers === 3 && players.length > 1 && (
            <div className="wb-first-picker">
              <div className="wb-label">선 플레이어</div>
              <div className="wb-shape-picker">
                {players.map((p) => {
                  const selected = (firstColor ?? currentPlayer.color) === p.color;
                  return (
                    <button
                      key={p.id}
                      className={`wb-shape-btn${selected ? ' active' : ''}`}
                      style={selected ? { borderColor: COLOR_BORDER[p.color] } : {}}
                      onClick={() => setFirstColor(p.color)}
                    >
                      {COLOR_LABEL[p.color]} {p.player_name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && <div className="wb-error">{error}</div>}

          <div className="wb-waiting-actions">
            {isHost && (
              <button
                className="wb-btn wb-btn-start"
                onClick={handleStartGame}
                disabled={players.length < maxPlayers || loading}
                title={players.length < maxPlayers ? `${maxPlayers}명이어야 시작할 수 있습니다` : ''}
              >
                {loading
                  ? '시작 중...'
                  : players.length < maxPlayers
                  ? '다른 플레이어를 기다리는 중...'
                  : '게임 시작 🧱'}
              </button>
            )}
            {!isHost && (
              <div className="wb-waiting-msg">
                <span className="wb-spinner" />
                방장이 게임을 시작할 때까지 기다려주세요
              </div>
            )}
            <button className="wb-btn wb-btn-leave" onClick={handleLeave}>
              {isHost ? '방 삭제하고 나가기' : '방 나가기'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
