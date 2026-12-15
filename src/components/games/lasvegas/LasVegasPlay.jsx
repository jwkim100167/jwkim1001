import React, { useRef } from 'react';
import './LasVegasPlay.css';
import { NEUTRAL, rankPlayers } from '../../../utils/games/lasVegasLogic';
import { Die, RollReveal, DiceGroup } from './LasVegasDice';

// 플레이어 순서별 주사위 색 (한 기기 모드와 같은 팔레트)
const DICE_COLORS = ['#ff3b5c', '#3b9dff', '#2ee68a', '#ffb020', '#b76bff'];

function formatMoney(amount) {
  return `${(amount / 10000).toFixed(0)}만원`;
}

export default function LasVegasPlay({
  gameState,
  currentPlayer,
  players,
  roomId,
  onResetGame,
  onLeaveToRoom,
  onLeaveToHome,
  onlinePlayerIds = null,
  actions = {},
}) {
  const myPlayerId = String(currentPlayer?.id);
  const isMyTurn = gameState?.current_player === myPlayerId;
  const isHost = currentPlayer?.is_host;

  // 굴린 결과마다 고유한 표시 (같은 결과가 다시 와도 새로 굴린 것과 구분)
  const roll = gameState?.current_roll;
  const rollSig = roll
    ? `${gameState.round}-${gameState.current_player}-${(gameState.dice?.[gameState.current_player] ?? 0)}-${JSON.stringify(roll)}`
    : null;
  // 화면에 처음 들어왔을 때 이미 있던 결과는 연출 없이 보여 준다
  const initialRollSig = useRef(rollSig);

  if (!gameState) return <div className="lv-wrap"><p>게임 데이터를 불러오는 중...</p></div>;

  const {
    phase,
    round,
    player_order,
    current_player,
    dice,
    current_roll,
    casinos,
    scores,
    won,
    neutral_hand,
    round_results,
    winners,
  } = gameState;

  const getPlayerName = (pid) => {
    if (pid === NEUTRAL) return '중립(흰색)';
    const p = players.find((pl) => String(pl.id) === String(pid));
    return p?.player_name ?? pid;
  };

  const isOnline = (pid) => {
    if (!onlinePlayerIds) return true;
    return onlinePlayerIds.includes(String(pid));
  };

  // ── playing 화면 ──
  if (phase === 'playing') {
    const currentTurnName = getPlayerName(current_player);
    const turnColor = DICE_COLORS[Math.max(0, player_order.indexOf(current_player)) % DICE_COLORS.length];

    const handleRollDice = () => {
      actions.rollDice?.(roomId, myPlayerId);
    };

    const handlePlaceDice = (diceValue) => {
      actions.placeDice?.(roomId, myPlayerId, diceValue);
    };

    // current_roll.results 는 { "1": 2, "3": 1, ... } 형태
    // current_roll.neutral 은 흰 주사위 결과 (중립 옵션)
    const rollEntries = current_roll
      ? ['1', '2', '3', '4', '5', '6']
        .map((val) => [val, current_roll.results?.[val] ?? 0, current_roll.neutral?.[val] ?? 0])
        .filter(([, own, white]) => own + white > 0)
      : [];

    return (
      <div className="lv-wrap">
        {/* 헤더 */}
        <div className="lv-header">
          <span className="lv-round-label">라운드 {round} / 4</span>
          <span className="lv-turn-label">
            {isMyTurn ? '내 차례' : `${currentTurnName}의 차례`}
          </span>
        </div>

        {/* 플레이어 점수 목록 */}
        <div className="lv-players">
          {player_order.map((pid) => {
            const name = getPlayerName(pid);
            const score = scores?.[pid] ?? 0;
            const diceLeft = (dice?.[pid] ?? 0) + (neutral_hand?.[pid] ?? 0);
            const isMe = pid === myPlayerId;
            const online = isOnline(pid);
            const isCurrent = pid === current_player;
            return (
              <div
                key={pid}
                className={`lv-player-chip${isMe ? ' lv-player-chip-me' : ''}${isCurrent ? ' lv-player-chip-active' : ''}${!online ? ' lv-player-chip-offline' : ''}`}
              >
                <span className="lv-player-name">{name}{isMe ? ' (나)' : ''}</span>
                <span className="lv-player-score">{formatMoney(score)}</span>
                <span className="lv-player-dice">주사위 {diceLeft}개</span>
              </div>
            );
          })}
        </div>

        {/* 카지노 보드 */}
        <div className="lv-casinos">
          {Object.entries(casinos).map(([num, casino]) => {
            const placements = casino.placements ?? {};
            return (
              <div key={num} className="lv-casino-card">
                <div className="lv-casino-num">{num}</div>
                <div className="lv-casino-bills">
                  {(casino.bills ?? []).map((bill, i) => (
                    <span key={i} className="lv-bill">{formatMoney(bill)}</span>
                  ))}
                </div>
                <div className="lv-placements">
                  {Object.entries(placements).map(([pid, cnt]) => (
                    <span key={pid} className="lv-placement-entry">
                      {getPlayerName(pid)}: {cnt}개
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* 하단 액션 패널 */}
        <div className="lv-action-panel">
          {!isMyTurn && !current_roll && (
            <p className="lv-wait-msg">{currentTurnName}님이 주사위를 굴릴 차례예요</p>
          )}
          {isMyTurn && current_roll === null && (
            <button className="lv-roll-btn" onClick={handleRollDice}>
              <span className="lv-roll-btn-dice">
                <Die face="5" color={turnColor} size="sm" />
                <Die face="2" color={turnColor} size="sm" />
              </span>
              주사위 굴리기 (남은 주사위 {(dice?.[myPlayerId] ?? 0) + (neutral_hand?.[myPlayerId] ?? 0)}개)
            </button>
          )}
          {current_roll && (
            <div className="lv-dice-result">
              <RollReveal
                rollKey={rollSig}
                animateOnMount={rollSig !== initialRollSig.current}
                results={current_roll.results}
                neutral={current_roll.neutral}
                color={turnColor}
              >
                <p className="lv-dice-result-title">
                  {isMyTurn ? '주사위 결과 — 놓을 숫자(카지노)를 고르세요' : `${currentTurnName}님의 주사위 결과 — 고르는 중…`}
                </p>
                <div className="lv-dice-entries">
                  {rollEntries.map(([val, own, white], gi) => (
                    <button
                      key={val}
                      className="lv-select-btn lv-face-btn"
                      onClick={() => handlePlaceDice(Number(val))}
                      disabled={!isMyTurn}
                    >
                      <DiceGroup face={val} own={own} white={white} color={turnColor} baseDelay={gi * 60} />
                      {isMyTurn && <span className="lv-face-go">{val}번 카지노에 놓기</span>}
                    </button>
                  ))}
                </div>
              </RollReveal>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── round_end 화면 ──
  if (phase === 'round_end') {
    return (
      <div className="lv-wrap">
        <div className="lv-modal">
          <h2 className="lv-modal-title">라운드 {round} 정산</h2>
          {round_results && (
            <div className="lv-round-results">
              {Object.entries(round_results).map(([casinoNum, result]) => (
                <div key={casinoNum} className="lv-result-row">
                  <span className="lv-result-casino">{casinoNum}번 카지노</span>
                  {result.awards?.map((award, j) => (
                    <span key={j} className="lv-result-payout">
                      {getPlayerName(award.player_id)}: {formatMoney(award.amount)}
                    </span>
                  ))}
                  {(!result.awards || result.awards.length === 0) && (
                    <span className="lv-result-no-payout">지급 없음</span>
                  )}
                  {result.tiedOut?.length > 0 && (
                    <span className="lv-result-no-payout">
                      동점 제외: {result.tiedOut.map(getPlayerName).join(', ')}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          {isHost && (
            <button
              className="lv-modal-btn"
              onClick={() => actions.showRoundResult?.(roomId)}
            >
              결과 확인
            </button>
          )}
          {!isHost && <p className="lv-wait-msg">방장이 결과를 확인 중입니다...</p>}
        </div>
      </div>
    );
  }

  // ── round_result_shown 화면 ──
  if (phase === 'round_result_shown') {
    const sorted = rankPlayers(scores ?? {}, player_order, won);
    return (
      <div className="lv-wrap">
        <div className="lv-modal">
          <h2 className="lv-modal-title">라운드 {round} 종료</h2>
          <p className="lv-modal-sub">현재 누적 점수</p>
          <div className="lv-score-list">
            {sorted.map((pid, rank) => (
              <div key={pid} className={`lv-score-row${pid === myPlayerId ? ' lv-score-row-me' : ''}`}>
                <span className="lv-score-rank">{rank + 1}위</span>
                <span className="lv-score-name">{getPlayerName(pid)}</span>
                <span className="lv-score-val">{formatMoney(scores?.[pid] ?? 0)}</span>
              </div>
            ))}
          </div>
          {isHost && (
            <button
              className="lv-modal-btn"
              onClick={() => actions.initNextRound?.(roomId)}
            >
              {round >= 4 ? '최종 결과 보기' : '다음 라운드'}
            </button>
          )}
          {!isHost && <p className="lv-wait-msg">방장이 다음 라운드를 준비 중입니다...</p>}
        </div>
      </div>
    );
  }

  // ── finished 화면 ──
  if (phase === 'finished') {
    const sorted = rankPlayers(scores ?? {}, player_order ?? [], won);
    const winnerSet = new Set((winners ?? []).map(String));
    return (
      <div className="lv-wrap">
        <div className="lv-modal lv-modal-finished">
          <h2 className="lv-modal-title">게임 종료!</h2>
          <div className="lv-score-list">
            {sorted.map((pid, rank) => {
              const isWinner = winnerSet.has(String(pid));
              return (
                <div
                  key={pid}
                  className={`lv-score-row${pid === myPlayerId ? ' lv-score-row-me' : ''}${isWinner ? ' lv-score-row-winner' : ''}`}
                >
                  <span className="lv-score-rank">{rank + 1}위{isWinner ? ' 우승' : ''}</span>
                  <span className="lv-score-name">{getPlayerName(pid)}</span>
                  <span className="lv-score-val">{formatMoney(scores?.[pid] ?? 0)}</span>
                </div>
              );
            })}
          </div>
          <div className="lv-modal-actions">
            {onResetGame && (
              <button className="lv-modal-btn" onClick={onResetGame}>다시 하기</button>
            )}
            <button className="lv-modal-btn lv-modal-btn-secondary" onClick={onLeaveToRoom}>
              방으로 돌아가기
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <div className="lv-wrap"><p>알 수 없는 게임 상태입니다: {phase}</p></div>;
}
