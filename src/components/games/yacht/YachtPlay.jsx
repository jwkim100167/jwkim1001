import { useEffect, useRef, useState } from 'react';
import RulesModal from './RulesModal';
import {
  UPPER_CATEGORIES, LOWER_CATEGORIES, CATEGORIES, TOTAL_ROUNDS, MAX_ROLLS,
  BONUS_THRESHOLD, BONUS_SCORE,
  previewScores, upperSum, bonusScore, totalScore, currentPlayerId,
} from '../../../utils/games/yachtLogic';
import './YachtPlay.css';

const ROLL_MS = 700;          // 판으로 굴러가는 시간
const STAGGER_MS = 45;        // 주사위별 출발 간격
const SOUND_KEY = 'yacht_sound';
const NO_HOLD = [false, false, false, false, false];

// 주사위 판(arena) 좌표계: 위 고정 칸(rack) + 아래 펠트 판(tray). px 단위 세로, % 단위 가로
const RACK_H = 66;
const GAP = 10;
const TRAY_TOP = RACK_H + GAP;
const TRAY_H = 186;
const ARENA_H = TRAY_TOP + TRAY_H;

// 판 위 5칸(2+3 배치) — 주사위 인덱스별 고정 칸 + 시드 흔들림으로 겹치지 않게 흩뿌림
const TRAY_CELLS = [[30, 0.30], [70, 0.28], [17, 0.70], [50, 0.72], [83, 0.68]];

// 주사위 눈 위치 (3x3 격자 인덱스)
const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// 큐브 면 배치: 앞1 뒤6 / 오른3 왼4 / 위5 아래2 (마주보는 면 합 7)
const FACES = [
  { v: 1, t: 'rotateY(0deg)' },
  { v: 6, t: 'rotateY(180deg)' },
  { v: 3, t: 'rotateY(90deg)' },
  { v: 4, t: 'rotateY(-90deg)' },
  { v: 5, t: 'rotateX(90deg)' },
  { v: 2, t: 'rotateX(-90deg)' },
];
// 해당 값이 앞을 보도록 하는 큐브 회전 [x, y]
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };

function seeded(seq, i, salt) {
  // mulberry32 — 모든 클라이언트에서 같은 배치가 나오도록 roll_seq 기반
  let t = (seq * 2654435761 + i * 40503 + salt * 97) >>> 0;
  t = (t + 0x6D2B79F5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}

function trayPos(i, seq) {
  const [cx, cy] = TRAY_CELLS[i];
  const x = cx + (seeded(seq, i, 1) - 0.5) * 12;
  const y = TRAY_TOP + (cy + (seeded(seq, i, 2) - 0.5) * 0.16) * TRAY_H;
  const rz = (seeded(seq, i, 3) - 0.5) * 70;
  return { x, y, rz };
}

function cubeRot(value, seq, i) {
  const [fx, fy] = FACE_ROT[value] ?? FACE_ROT[1];
  // seq 가 오를수록 회전량이 커져 항상 앞으로 구르며 멈춤
  const sx = seq * 3 + Math.floor(seeded(seq, i, 4) * 2);
  const sy = seq * 2 + Math.floor(seeded(seq, i, 5) * 2);
  return `rotateX(${sx * 360 + fx}deg) rotateY(${sy * 360 + fy}deg)`;
}

function FacePips({ value }) {
  return (
    <span className="yd-pips">
      {Array.from({ length: 9 }, (_, k) => (
        <span key={k} className={PIPS[value].includes(k) ? 'yd-pip' : 'yd-pip-empty'} />
      ))}
    </span>
  );
}

function Cube({ value, rot, delay }) {
  return (
    <span className="yd-cube" style={{ transform: rot, transitionDelay: delay }}>
      {FACES.map((f) => (
        <span key={f.v} className={`yd-face${value === 0 ? ' is-blank' : ''}`} style={{ transform: `${f.t} translateZ(var(--half))` }}>
          {value === 0 ? (f.v === 1 ? '?' : null) : <FacePips value={f.v} />}
        </span>
      ))}
    </span>
  );
}

let audioCtx = null;
function beep(freq, ms) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.type = 'triangle';
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + ms / 1000);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + ms / 1000);
  } catch { /* ignore */ }
}

function rattle() {
  [0, 70, 150, 260].forEach((d, k) => setTimeout(() => beep(180 + k * 40, 60), d));
}

const CATEGORY_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.name]));

export default function YachtPlay({
  gameState,
  currentPlayer,
  players,
  roomId,
  onResetGame,
  onLeaveToRoom,
  onlinePlayerIds = null,
  actions = {},
}) {
  const myId = String(currentPlayer?.id);
  const isHost = Boolean(currentPlayer?.is_host);

  const rollSeq = gameState?.roll_seq ?? 0;

  const [busy, setBusy] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [flight, setFlight] = useState(null);          // { stage: 'start'|'go', rolled: bool[] }
  const [rolledSeq, setRolledSeq] = useState(() => Array(5).fill(rollSeq)); // 주사위별 마지막으로 굴린 seq
  const [localHeld, setLocalHeld] = useState(NO_HOLD);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [confirm, setConfirm] = useState(null); // { message, onYes }
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');

  const turnPid = gameState ? currentPlayerId(gameState) : null;
  const turnKey = `${turnPid}-${gameState?.round}`;
  const soundRef = useRef(soundOn);
  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);

  // 굴림 연출: roll_seq 가 바뀌면 모든 클라이언트에서 재생
  // 1) start: 굴린 주사위를 판 오른쪽 아래 바깥으로 순간 이동  2) go: 목표 위치로 날아가며 회전
  const prevSeqRef = useRef(rollSeq);
  useEffect(() => {
    if (rollSeq === prevSeqRef.current) return undefined;
    prevSeqRef.current = rollSeq;
    const held = gameState?.held ?? NO_HOLD;
    const rolled = held.map((h) => !h);
    const applySeq = () => setRolledSeq((prev) => prev.map((s, i) => (rolled[i] ? rollSeq : s)));

    setRolling(true);
    setSelected(null);
    setLocalHeld(held);
    setFlight({ stage: 'start', rolled });
    if (soundRef.current) rattle();

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        applySeq();
        setFlight({ stage: 'go', rolled });
      });
    });
    const done = setTimeout(() => {
      setFlight(null);
      setRolling(false);
    }, ROLL_MS + STAGGER_MS * 5 + 80);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(done);
      applySeq();
      setFlight(null);
      setRolling(false);
    };
  }, [rollSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  // 턴이 바뀌면 고정 해제 + 선택 초기화
  useEffect(() => {
    setLocalHeld(NO_HOLD);
    setSelected(null);
    setError('');
  }, [turnKey]);

  if (!gameState) return <div className="yd-wrap"><p>게임 데이터를 불러오는 중...</p></div>;

  const { phase, player_order: order = [], scores = {}, rolls_left: rollsLeft, dice, last_action: lastAction } = gameState;

  const getName = (pid) => players.find((p) => String(p.id) === String(pid))?.player_name ?? '나간 플레이어';
  const isOnline = (pid) => !onlinePlayerIds || onlinePlayerIds.includes(String(pid));

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
  };

  const askConfirm = (message, onYes) => setConfirm({ message, onYes });

  const runAction = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fn();
      if (res?.error) setError(res.error);
    } catch (e) {
      setError(e.message || '오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const confirmModal = confirm && (
    <div className="yd-modal-overlay">
      <div className="yd-modal yd-confirm" role="alertdialog">
        <p>{confirm.message}</p>
        <div className="yd-modal-actions">
          <button className="yd-btn yd-btn-secondary" onClick={() => setConfirm(null)}>취소</button>
          <button className="yd-btn yd-btn-danger" onClick={() => { const f = confirm.onYes; setConfirm(null); f(); }}>확인</button>
        </div>
      </div>
    </div>
  );

  const rulesModal = showRules && <RulesModal onClose={() => setShowRules(false)} />;

  // ── 종료 화면 ──
  if (phase === 'finished') {
    const ranked = [...order].sort((a, b) => totalScore(scores[b]) - totalScore(scores[a]));
    const winners = new Set((gameState.winners ?? []).map(String));
    const isTie = winners.size > 1;
    const solo = order.length === 1;
    let myResult = null;
    if (!solo && order.includes(myId)) {
      if (!winners.has(myId)) myResult = '패배';
      else myResult = isTie ? '공동 우승' : '승리';
    }
    return (
      <div className="yd-wrap">
        {rulesModal}
        <div className="yd-finish">
          <div className="yd-finish-trophy" aria-hidden="true">{myResult === '패배' ? '🎲' : '🏆'}</div>
          <h2 className="yd-finish-title">게임 종료</h2>
          {myResult && <p className={`yd-finish-result yd-result-${myResult === '패배' ? 'lose' : 'win'}`}>{myResult}</p>}
          {isTie && <p className="yd-finish-sub">최고 점수 동점 — 공동 우승입니다</p>}
          <div className="yd-finish-list">
            {ranked.map((pid, idx) => {
              const total = totalScore(scores[pid]);
              const rank = ranked.findIndex((p) => totalScore(scores[p]) === total) + 1;
              return (
                <div
                  key={pid}
                  className={`yd-finish-row${pid === myId ? ' is-me' : ''}${winners.has(pid) ? ' is-winner' : ''}`}
                  style={{ animationDelay: `${idx * 90}ms` }}
                >
                  <span className="yd-finish-rank">{rank}위{winners.has(pid) ? ' 👑' : ''}</span>
                  <span className="yd-finish-name">{getName(pid)}{pid === myId ? ' (나)' : ''}</span>
                  <span className="yd-finish-detail">보너스 {bonusScore(scores[pid])}</span>
                  <span className="yd-finish-score">{total}점</span>
                </div>
              );
            })}
          </div>
          <div className="yd-modal-actions">
            {onResetGame
              ? <button className="yd-btn yd-btn-primary" onClick={onResetGame}>다시 하기</button>
              : <p className="yd-hint">방장이 다시 하기를 누르면 대기실로 돌아갑니다</p>}
            <button className="yd-btn yd-btn-secondary" onClick={onLeaveToRoom}>나가기</button>
          </div>
        </div>
      </div>
    );
  }

  // ── 진행 화면 ──
  const isMyTurn = turnPid === myId;
  const hasRolled = rollsLeft < MAX_ROLLS;
  const shownHeld = isMyTurn ? localHeld : (gameState.held ?? NO_HOLD);
  const locked = busy || rolling;
  const canRoll = isMyTurn && !locked && rollsLeft > 0 && !(hasRolled && localHeld.every(Boolean));
  const canHold = isMyTurn && !locked && hasRolled && rollsLeft > 0;
  const previews = hasRolled && !rolling ? previewScores(dice, scores[turnPid]) : {};
  const round = Math.min(TOTAL_ROUNDS, gameState.round ?? 1);

  const handleRoll = () => {
    if (!canRoll) return;
    setSelected(null);
    runAction(() => actions.roll?.(roomId, myId, localHeld));
  };

  const handleToggleHold = (i) => {
    if (!canHold) return;
    setLocalHeld((prev) => prev.map((h, idx) => (idx === i ? !h : h)));
  };

  const handleSelect = (key) => {
    if (!isMyTurn || locked || !hasRolled) return;
    if (scores[myId]?.[key] != null) return;
    setSelected((prev) => (prev === key ? null : key));
  };

  const handleRecord = () => {
    if (!selected || locked) return;
    const key = selected;
    runAction(async () => {
      const res = await actions.score?.(roomId, myId, key);
      if (!res?.error && soundRef.current) beep(660, 150);
      setSelected(null);
      return res;
    });
  };

  const handleLeave = () => askConfirm('게임 중에 나가면 다시 들어올 수 없습니다. 나갈까요?', async () => {
    // 내 차례가 막히지 않도록 순서에서 빠진 뒤 나감
    try { await actions.removePlayer?.(roomId, myId); } catch { /* ignore */ }
    onLeaveToRoom();
  });
  const handleNewGame = () => askConfirm('진행 중인 게임을 끝내고 대기실로 돌아갈까요?', onResetGame);
  const handleRemove = (pid) => askConfirm(`${getName(pid)}님을 게임에서 제외할까요? (접속 끊김)`, () => runAction(() => actions.removePlayer?.(roomId, pid)));

  const selectedScore = selected ? (previews[selected] ?? 0) : null;

  // 주사위 한 개의 위치/회전 계산
  const dieLayout = (i) => {
    const value = dice?.[i] ?? 0;
    if (!hasRolled) {
      return { x: (i + 0.5) * 20, y: TRAY_TOP + TRAY_H * 0.55, rz: 0, rot: cubeRot(1, 0, i), place: 'idle', value: 0 };
    }
    // 세 번째 굴림이 끝나면(연출 후) 모든 주사위를 고정 칸으로 모음
    const allDone = rollsLeft === 0 && !flight;
    if (allDone || (shownHeld[i] && !flight?.rolled?.[i])) {
      return { x: (i + 0.5) * 20, y: RACK_H / 2, rz: 0, rot: cubeRot(value, rolledSeq[i], i), place: 'rack', value };
    }
    if (flight?.stage === 'start' && flight.rolled[i]) {
      return { x: 108 + i * 3, y: ARENA_H + 24, rz: -90, rot: cubeRot(value, rolledSeq[i], i), place: 'launch', value };
    }
    const p = trayPos(i, rolledSeq[i]);
    return { ...p, rot: cubeRot(value, rolledSeq[i], i), place: 'tray', value };
  };

  const renderCell = (pid, key) => {
    const val = scores[pid]?.[key];
    if (val != null) return <td key={pid} className="yd-cell yd-cell-filled">{val}</td>;
    if (pid === turnPid && previews[key] != null) {
      const mine = pid === myId;
      const isSel = mine && selected === key;
      const p = previews[key];
      return (
        <td key={pid} className={`yd-cell yd-cell-preview${p === 0 ? ' is-zero' : ''}${isSel ? ' is-selected' : ''}${p > 0 ? ' is-good' : ''}`}>
          {mine ? (
            <button
              className="yd-cell-btn"
              onClick={() => handleSelect(key)}
              disabled={locked}
              aria-pressed={isSel}
              aria-label={`${CATEGORY_NAME[key]} ${p}점 선택`}
            >
              {isSel ? `✔ ${p}` : p}
            </button>
          ) : p}
        </td>
      );
    }
    return <td key={pid} className="yd-cell yd-cell-empty">·</td>;
  };

  const renderRow = (cat) => (
    <tr key={cat.key} className={selected === cat.key ? 'is-selected-row' : ''}>
      <th scope="row" className="yd-cat" title={cat.desc}>{cat.name}</th>
      {order.map((pid) => renderCell(pid, cat.key))}
    </tr>
  );

  let status;
  if (!isMyTurn) status = `${getName(turnPid)}님 차례`;
  else if (!hasRolled) status = '내 차례! 주사위를 굴리세요';
  else if (rollsLeft > 0) status = '남길 주사위를 눌러 고정하거나, 점수 칸을 고르세요';
  else status = '👇 아래 점수판에서 기록할 칸을 누르세요';

  // 더 굴릴 수 없어 점수 칸을 골라야 하는 상태 → 점수판 강조
  const mustPick = isMyTurn && hasRolled && rollsLeft === 0 && !rolling && !selected;

  return (
    <div className={`yd-wrap${mustPick ? ' yd-must-pick' : ''}`}>
      {rulesModal}
      {confirmModal}

      {/* 상단 바 */}
      <div className="yd-topbar">
        <span className="yd-round"><span className="yd-round-label">ROUND</span> <b>{round}</b><small>/{TOTAL_ROUNDS}</small></span>
        <div className="yd-topbar-btns">
          <button className="yd-icon-btn" onClick={toggleSound} aria-label={soundOn ? '효과음 끄기' : '효과음 켜기'}>{soundOn ? '🔊' : '🔇'}</button>
          <button className="yd-icon-btn" onClick={() => setShowRules(true)} aria-label="규칙 보기">❓</button>
          {isHost && onResetGame && <button className="yd-text-btn" onClick={handleNewGame}>새 게임</button>}
          <button className="yd-text-btn" onClick={handleLeave}>나가기</button>
        </div>
      </div>

      {/* 플레이어 칩 */}
      <div className="yd-players">
        {order.map((pid) => {
          const online = isOnline(pid);
          return (
            <div key={pid} className={`yd-chip${pid === turnPid ? ' is-turn' : ''}${pid === myId ? ' is-me' : ''}${online ? '' : ' is-offline'}`}>
              <span className="yd-chip-name">{pid === turnPid ? '▶ ' : ''}{getName(pid)}{pid === myId ? ' (나)' : ''}</span>
              <span className="yd-chip-score">{totalScore(scores[pid])}</span>
              {!online && <span className="yd-chip-off">연결 끊김</span>}
              {!online && isHost && pid !== myId && (
                <button className="yd-chip-kick" onClick={() => handleRemove(pid)} disabled={busy}>제외</button>
              )}
            </div>
          );
        })}
      </div>

      {/* 고정 칸 + 주사위 판 */}
      <div className="yd-arena" style={{ height: ARENA_H, '--rack-h': `${RACK_H}px`, '--tray-top': `${TRAY_TOP}px`, '--tray-h': `${TRAY_H}px` }}>
        <div className="yd-rack">
          <span className="yd-rack-label">🔒 고정</span>
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className="yd-rack-slot" style={{ left: `${(i + 0.5) * 20}%` }} />)}
        </div>
        <div className="yd-tray">
          <div className="yd-tray-felt">
            {!hasRolled && !rolling && (
              <span className="yd-tray-hint">{isMyTurn ? '🎲 굴려서 시작' : `${getName(turnPid)}님이 굴릴 차례`}</span>
            )}
            {hasRolled && rollsLeft === 0 && !rolling && (
              <span className="yd-tray-hint yd-tray-hint-center">
                {isMyTurn ? '굴리기 끝!\n⬇ 점수판에서 칸을 고르세요' : `${getName(turnPid)}님이 칸을 고르는 중`}
              </span>
            )}
            <span className="yd-rolls-badge" aria-label={`남은 굴림 ${rollsLeft}회`}>
              {Array.from({ length: MAX_ROLLS }, (_, k) => (
                <span key={k} className={`yd-roll-dot${k < rollsLeft ? ' is-on' : ''}`} />
              ))}
            </span>
          </div>
        </div>

        {[0, 1, 2, 3, 4].map((i) => {
          const L = dieLayout(i);
          const flying = flight?.rolled?.[i];
          const delay = flight?.stage === 'go' && flying ? `${i * STAGGER_MS}ms` : '0ms';
          const style = { left: `${L.x}%`, top: `${L.y}px`, transitionDelay: delay, animationDelay: delay };
          return (
            <button
              key={i}
              className={`yd-die yd-at-${L.place}${flight?.stage === 'start' && flying ? ' no-anim' : ''}${flight?.stage === 'go' && flying ? ' is-flying' : ''}`}
              style={style}
              onClick={() => handleToggleHold(i)}
              disabled={!canHold}
              aria-pressed={L.place === 'rack'}
              aria-label={`주사위 ${i + 1}: ${L.value || '아직 안 굴림'}${L.place === 'rack' ? ', 고정됨' : ''}`}
            >
              <span className="yd-die-shadow" />
              <span className="yd-die-body" style={{ transform: `rotate(${L.rz}deg)`, transitionDelay: delay }}>
                <Cube value={L.value} rot={L.rot} delay={delay} />
              </span>
              {L.place === 'rack' && <span className="yd-die-lock" aria-hidden="true">🔒</span>}
            </button>
          );
        })}
      </div>

      {/* 상태 + 버튼 */}
      <div className="yd-controls">
        <p className="yd-status" aria-live="polite">
          {status}
          {lastAction && !hasRolled && (
            <span className="yd-last"> · 직전: {getName(lastAction.player_id)} {CATEGORY_NAME[lastAction.category]} {lastAction.score}점</span>
          )}
        </p>
        {error && <p className="yd-error">{error}</p>}

        {isMyTurn && selected ? (
          <div className="yd-confirm-bar">
            {selectedScore === 0 && <p className="yd-zero-warn">⚠ {CATEGORY_NAME[selected]}에 0점으로 기록됩니다</p>}
            <div className="yd-action-row">
              <button className="yd-btn yd-btn-secondary" onClick={() => setSelected(null)} disabled={locked}>취소</button>
              <button className={`yd-btn ${selectedScore === 0 ? 'yd-btn-danger' : 'yd-btn-primary'}`} onClick={handleRecord} disabled={locked}>
                기록하기: {CATEGORY_NAME[selected]} {selectedScore}점
              </button>
            </div>
          </div>
        ) : (
          <div className="yd-action-row">
            <button className="yd-btn yd-btn-roll" onClick={handleRoll} disabled={!canRoll}>
              {rolling ? '데굴데굴…' : `🎲 굴리기 (${rollsLeft}/${MAX_ROLLS})`}
            </button>
          </div>
        )}
      </div>

      {/* 점수판 (아래, 내부 스크롤) */}
      <div className="yd-board-wrap">
        <table className="yd-board">
          <thead>
            <tr>
              <th scope="col" className="yd-cat">점수판</th>
              {order.map((pid) => (
                <th key={pid} scope="col" className={`yd-col-head${pid === turnPid ? ' is-turn' : ''}`}>
                  {getName(pid)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {UPPER_CATEGORIES.map(renderRow)}
            <tr className="yd-sub-row">
              <th scope="row" className="yd-cat">보너스 <small>63↑ +{BONUS_SCORE}</small></th>
              {order.map((pid) => {
                const up = upperSum(scores[pid]);
                const pct = Math.min(100, Math.round((up / BONUS_THRESHOLD) * 100));
                const got = up >= BONUS_THRESHOLD;
                return (
                  <td key={pid} className="yd-cell yd-bonus-cell">
                    <span className="yd-bonus-text">{got ? `✔ +${BONUS_SCORE}` : `${up}/${BONUS_THRESHOLD}`}</span>
                    <span className="yd-bonus-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} className={got ? 'is-done' : ''} /></span>
                  </td>
                );
              })}
            </tr>
            {LOWER_CATEGORIES.map(renderRow)}
            <tr className="yd-total-row">
              <th scope="row" className="yd-cat">총점</th>
              {order.map((pid) => <td key={pid} className="yd-cell">{totalScore(scores[pid])}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
