/**
 * 콘콘콘 — 플레이 화면 (미니게임천국 방 안에서 실행)
 *
 * 화면은 DB 상태를 기다리지 않고 advanceTo(state, 지금)로 그린다. 판정이 시각만으로 결정되므로
 * 모든 클라이언트가 같은 장면을 본다. DB 반영은 tick(도착 시각마다)과 선택 시에만 일어난다.
 */
import { useEffect, useRef, useState } from 'react';
import { SECTIONS } from './rulesData';
import {
  WIN_CONES,
  MIN_PLAYERS,
  MAX_PLAYERS,
  advanceTo,
  applyChoose,
  canChoose,
  choiceTargets,
  countLeftMs,
  formatCount,
  hasDueEvent,
  nextEventAt,
  positionAt,
  tripDuration,
} from '../../../utils/games/conconconLogic';
import './ConconconPlay.css';

// 대기실(ArcadeHub)과 같은 색 — 입장 순서 = 좌석 순서
const PLAYER_COLORS = ['#00d2ff', '#f7971e', '#a18cd1', '#43e97b', '#f44369', '#f093fb'];
const R_PCT = 36;            // 보드 반지름 (보드 폭 대비 %)
const HOME_R = 0.58;         // 구역에 서 있는 말의 위치 (반지름 비율)
const CENTER_R = 0.34;       // 중앙에 간 말의 위치 (콘 더미를 가리지 않게 가장자리)
const GO_MS = 700;           // "GO!" 표시 시간
const TOAST_MS = 2600;
const FX_MS = 900;

// 중앙 콘 더미 배치 (최대 9개, px)
const PILE = [[-27, 10], [-9, 10], [9, 10], [27, 10], [-18, -5], [0, -5], [18, -5], [-9, -20], [9, -20]];

function Cone({ size = 28, className = '', style }) {
  return (
    <svg className={`cc-cone ${className}`} style={style} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="3" y="26" width="26" height="4" rx="1.5" fill="#c2410c" />
      <path d="M16 3 L25 26 H7 Z" fill="#f97316" />
      <path d="M12.5 12 H19.5 L20.9 15.6 H11.1 Z" fill="#fff" />
      <path d="M10.1 18.2 H21.9 L23.3 21.8 H8.7 Z" fill="#fff" />
      <path d="M16 3 L17.9 8 H14.1 Z" fill="#fdba74" />
    </svg>
  );
}

function Confetti() {
  return (
    <div className="cc-confetti" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => (
        <span
          key={i}
          className={`cc-confetti-bit ${i % 3 === 0 ? 'is-cone' : ''}`}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i * 113) % 1400}ms`,
            animationDuration: `${2200 + ((i * 271) % 1400)}ms`,
            '--bit': ['#f97316', '#facc15', '#fff', '#22d3ee', '#f43f5e'][i % 5],
            '--spin': `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 360))}deg`,
          }}
        >
          {i % 3 === 0 && <Cone size={18} />}
        </span>
      ))}
    </div>
  );
}

const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default function ConconconPlay({
  gameState,
  currentPlayer,
  players,
  roomId,
  onRematch = null,
  onResetGame = null,
  onLeaveToRoom,
  actions = {},
}) {
  const myId = String(currentPlayer?.id);
  const isHost = Boolean(currentPlayer?.is_host);
  const getNow = actions.now ?? Date.now;

  const [now, setNow] = useState(() => getNow());
  const [pending, setPending] = useState(null); // { target, t, doneVersion } — 내 선택을 DB 반영 전에 미리 보여 줌
  const [toasts, setToasts] = useState([]);     // { id, text, kind, until }
  const [fx, setFx] = useState([]);             // { id, kind, pid, until }
  const [showRules, setShowRules] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const gameRef = useRef(gameState);
  useEffect(() => { gameRef.current = gameState; }, [gameState]);

  // 나간 사람 이름도 결과 화면에 보이도록 기억
  const namesRef = useRef({});
  players.forEach((p) => { namesRef.current[String(p.id)] = p.player_name; });
  const nameOf = (pid) => namesRef.current[pid] ?? '???';

  // ── 서버 시계 맞추기 + 매 프레임 시각 갱신 ──
  useEffect(() => { actions.syncClock?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let raf = 0;
    const loop = () => { setNow(getNow()); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 도착·귀환·종료 시각마다 DB 반영 (여러 명이 불러도 version 검사로 한 번만 저장) ──
  useEffect(() => {
    if (gameState?.phase !== 'playing') return undefined;
    const next = nextEventAt(gameState);
    if (next == null) return undefined;
    const jitter = 40 + Math.random() * 160; // 동시에 몰리지 않게
    const id = setTimeout(() => actions.tick?.(roomId), Math.max(0, next - getNow()) + jitter);
    // 저장이 실패했을 때를 위한 안전망
    const iv = setInterval(() => {
      const g = gameRef.current;
      if (g?.phase === 'playing' && hasDueEvent(g, getNow() - 400)) actions.tick?.(roomId);
    }, 1000);
    return () => { clearTimeout(id); clearInterval(iv); };
  }, [gameState, roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 이탈 감지: 방 플레이어 목록에서 빠진 사람의 콘을 중앙으로 ──
  const removedRef = useRef(new Set());
  useEffect(() => {
    if (gameState?.phase !== 'playing' || players.length === 0) return;
    if (!players.some((p) => String(p.id) === myId)) return;
    const present = new Set(players.map((p) => String(p.id)));
    Object.keys(gameState.players ?? {}).forEach((pid) => {
      if (present.has(pid) || removedRef.current.has(pid)) return;
      removedRef.current.add(pid);
      actions.removePlayer?.(roomId, pid);
    });
  }, [players, gameState, myId, roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 내 선택 미리 보기 정리: DB에 반영된 버전이 도착하면 지움 ──
  useEffect(() => {
    if (pending?.doneVersion != null && (gameState?.version ?? 0) >= pending.doneVersion) setPending(null);
  }, [gameState?.version, pending]);

  // ── 지금 보여 줄 상태 ──
  let base = gameState;
  if (pending && base?.phase === 'playing' && !base.players?.[myId]?.trip) {
    const r = applyChoose(advanceTo(base, pending.t), myId, pending.target, pending.t);
    if (r.state) base = r.state;
  }
  const view = base?.phase === 'playing' ? advanceTo(base, now) : base;

  // ── 로그 → 알림/연출 ──
  const seenRef = useRef(null);
  const logKey = (view?.log ?? []).map((l) => `${l.t}:${l.type}:${l.pid}`).join('|');
  useEffect(() => {
    const entries = view?.log ?? [];
    const keyOf = (l) => `${l.t}:${l.type}:${l.pid}`;
    if (!seenRef.current) { seenRef.current = new Set(entries.map(keyOf)); return; }
    const fresh = entries.filter((l) => !seenRef.current.has(keyOf(l)));
    if (fresh.length === 0) return;
    fresh.forEach((l) => seenRef.current.add(keyOf(l)));
    const t = getNow();
    const newToasts = [];
    const newFx = [];
    fresh.forEach((l) => {
      const id = `${keyOf(l)}-${Math.random()}`;
      if (l.type === 'pick') {
        if (l.from === 'center') newFx.push({ id, kind: 'center-pop', pid: l.pid, until: t + FX_MS });
        else {
          newFx.push({ id, kind: 'stolen', pid: l.from, until: t + FX_MS });
          const victim = l.from === myId ? '내' : `${nameOf(l.from)}님의`;
          const thief = l.pid === myId ? '내가' : `${nameOf(l.pid)}님이`;
          newToasts.push({ id, kind: l.from === myId ? 'bad' : 'steal', text: `😈 ${thief} ${victim} 콘을 뺏었다!`, until: t + TOAST_MS });
        }
      } else if (l.type === 'drop') {
        newFx.push({ id, kind: 'drop', pid: l.pid, until: t + FX_MS });
        if (l.count === WIN_CONES - 1) {
          newToasts.push({
            id: `${id}-r`, kind: 'reach',
            text: l.pid === myId ? '🔥 리치! 하나만 더!' : `🚨 ${nameOf(l.pid)}님 리치! 막아라!`,
            until: t + TOAST_MS,
          });
        }
      } else if (l.type === 'miss') {
        newFx.push({ id, kind: 'miss', pid: l.pid, until: t + 1300 });
      } else if (l.type === 'leave') {
        newToasts.push({ id, kind: 'info', text: `🚪 ${nameOf(l.pid)}님이 나갔습니다. 콘은 중앙으로!`, until: t + TOAST_MS });
      }
    });
    setFx((prev) => [...prev.filter((f) => f.until > t), ...newFx]);
    if (newToasts.length) setToasts((prev) => [...prev.filter((x) => x.until > t), ...newToasts].slice(-3));
  }, [logKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view) return <div className="cc-wrap"><p className="cc-loading">게임 데이터를 불러오는 중...</p></div>;

  const seats = view.seats ?? [];
  const n = seats.length;
  const myIdx = Math.max(0, seats.indexOf(myId));
  const finished = view.phase === 'finished';
  const shownT = finished ? (view.result?.at ?? now) : now;
  const me = view.players?.[myId];
  const beforeStart = now < view.start_at;
  const selectable = !finished && !busy && canChoose(view, myId, now);
  const targets = selectable ? choiceTargets(view, myId) : [];
  const leftMs = countLeftMs(view, myId, now);

  // ── 좌표: 내 구역이 항상 아래쪽에 오도록 회전 ──
  const angleOf = (pid) => Math.PI / 2 + (2 * Math.PI * (seats.indexOf(pid) - myIdx)) / n;
  const polar = (r, a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });
  const pct = (p) => ({ left: `${50 + p.x * R_PCT}%`, top: `${50 + p.y * R_PCT}%` });
  const anchorFor = (pid) => (place) => {
    if (place === 'center') return polar(CENTER_R, angleOf(pid));
    // 다른 사람 구역에 간 말은 주인 말과 겹치지 않게 살짝 옆으로
    return polar(HOME_R, angleOf(place) + (place === pid ? 0 : 0.2));
  };
  const colorOf = (pid) => PLAYER_COLORS[seats.indexOf(pid) % PLAYER_COLORS.length];
  const hasFx = (kind, pid) => fx.some((f) => f.kind === kind && f.pid === pid && f.until > now);
  const costTo = (target) => (me && me.at ? tripDuration(seats, myId, me.at, target) : 0);

  const runAction = async (fn) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  const handleChoose = async (target) => {
    if (!selectable || !targets.includes(target) || pending) return;
    const t = Math.max(getNow(), gameState.resolved_at ?? 0);
    setPending({ target, t, doneVersion: null });
    const res = await actions.choose?.(roomId, myId, target, t);
    if (res?.error || !res?.state) {
      setPending(null);
      if (res?.error) setToasts((prev) => [...prev, { id: `e${t}`, kind: 'bad', text: res.error, until: getNow() + TOAST_MS }].slice(-3));
      return;
    }
    if ((gameRef.current?.version ?? 0) >= res.state.version) setPending(null);
    else setPending((p) => (p ? { ...p, doneVersion: res.state.version } : p));
  };

  const handleLeave = () => setConfirm({
    message: finished ? '방에서 나갈까요?' : '게임 중에 나가면 내 콘은 모두 중앙으로 돌아갑니다. 나갈까요?',
    onYes: async () => {
      if (!finished) { try { await actions.removePlayer?.(roomId, myId); } catch { /* ignore */ } }
      onLeaveToRoom?.();
    },
  });

  // ── 상단 카운트다운 ──
  let big;
  if (beforeStart) {
    // 1.5초 동안 3-2-1 (한 숫자당 0.5초)
    const sec = Math.ceil((view.start_at - now) / 500);
    big = <span key={`pre${sec}`} className="cc-big cc-big-pre">{sec}</span>;
  } else if (!finished && now - view.start_at < GO_MS) {
    big = <span key="go" className="cc-big cc-big-go">GO!</span>;
  } else if (selectable) {
    big = <span key="pick" className="cc-big cc-big-pick">고르세요!</span>;
  } else {
    big = <span key="num" className="cc-big cc-big-num">{formatCount(finished ? 0 : leftMs)}</span>;
  }

  const placeName = (place) => (place === 'center' ? '중앙' : place === myId ? '내 구역' : `${nameOf(place)}님 구역`);
  let status;
  if (finished) status = '게임 종료';
  else if (!me) status = '관전 중';
  else if (beforeStart) status = `콘 ${WIN_CONES}개를 먼저 모으세요! 곧 출발합니다`;
  else if (!me.trip && me.at !== myId) status = '텅! 콘이 없어요. 여기서 다시 고르세요 (내 구역 = 빈손 복귀)';
  else if (!me.trip) status = '중앙이나 다른 사람 구역을 누르세요';
  else if (me.trip.phase === 'out') status = `${placeName(me.trip.target)}으로 가는 중…`;
  else status = me.carrying ? <><Cone size={18} className="cc-status-cone" /> 콘 들고 귀환 중!</> : '빈손으로 귀환 중…';

  const remain = view.end_at - Math.max(now, view.start_at);
  const urgent = !finished && !beforeStart && remain <= 5000;

  // ── 결과 ──
  let result = null;
  if (finished) {
    const r = view.result ?? { type: 'draw', winners: [] };
    const winner = r.winners?.[0];
    const iWon = r.winners?.includes(myId);
    const title = r.type === 'draw' ? '무승부' : iWon ? '승리!' : `${nameOf(winner)}님 승리!`;
    const sub = {
      win: `콘 ${WIN_CONES}개 완성!`,
      timeout: '1분 종료 — 콘이 가장 많은 사람이 승리',
      draw: '1분 종료 — 최다 콘 동수',
      last_one: '다른 플레이어가 모두 나갔습니다',
    }[r.type];
    const rows = [...seats].sort((a, b) => (view.zones[b] ?? 0) - (view.zones[a] ?? 0));
    const roomCount = players.length;
    const canRematch = roomCount >= MIN_PLAYERS && roomCount <= MAX_PLAYERS;
    result = (
      <div className="cc-result-overlay">
        {r.winners?.length > 0 && <Confetti />}
        <div className={`cc-result-card ${iWon ? 'is-win' : ''}`}>
          <div className="cc-result-icon" aria-hidden="true">{r.type === 'draw' ? '🤝' : iWon ? '🏆' : <Cone size={56} />}</div>
          <h2 className="cc-result-title">{title}</h2>
          <p className="cc-result-sub">{sub}</p>
          <ol className="cc-result-list">
            {rows.map((pid, i) => {
              const gone = !view.players[pid];
              return (
                <li
                  key={pid}
                  className={`cc-result-row ${r.winners?.includes(pid) ? 'is-winner' : ''} ${pid === myId ? 'is-me' : ''}`}
                  style={{ '--pc': colorOf(pid), animationDelay: `${200 + i * 90}ms` }}
                >
                  <span className="cc-result-dot" />
                  <span className="cc-result-name">{nameOf(pid)}{pid === myId ? ' (나)' : ''}{gone ? ' · 나감' : ''}</span>
                  <span className="cc-result-cones">
                    {Array.from({ length: WIN_CONES }, (_, k) => (
                      <Cone key={k} size={18} className={k < (view.zones[pid] ?? 0) ? '' : 'is-ghost'} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="cc-result-actions">
            {isHost && onRematch && (
              <button className="cc-btn cc-btn-primary" disabled={!canRematch || busy} onClick={() => runAction(onRematch)}>
                🔁 재경기
              </button>
            )}
            {isHost && onResetGame && (
              <button className="cc-btn cc-btn-secondary" disabled={busy} onClick={() => runAction(onResetGame)}>대기실로</button>
            )}
            <button className="cc-btn cc-btn-ghost" onClick={handleLeave}>나가기</button>
          </div>
          {isHost && !canRematch && <p className="cc-hint">재경기는 방에 {MIN_PLAYERS}~{MAX_PLAYERS}명이 있어야 합니다 (현재 {roomCount}명)</p>}
          {!isHost && <p className="cc-hint">방장이 재경기를 누르면 바로 다음 판이 시작됩니다</p>}
        </div>
      </div>
    );
  }

  return (
    <div className={`cc-wrap ${urgent ? 'is-urgent' : ''}`}>
      {showRules && (
        <div className="cc-modal-overlay" onClick={() => setShowRules(false)}>
          <div className="cc-modal cc-rules" role="dialog" aria-label="콘콘콘 규칙" onClick={(e) => e.stopPropagation()}>
            <div className="cc-rules-header">
              <span>📖 게임 방법 — 콘콘콘</span>
              <button className="cc-icon-btn" onClick={() => setShowRules(false)} aria-label="닫기">✕</button>
            </div>
            <div className="cc-rules-body">
              {SECTIONS.map((sec) => (
                <div key={sec.title} className="cc-rules-section">
                  <div className="cc-rules-section-title">{sec.title}</div>
                  {sec.items.map(([icon, title, desc]) => (
                    <div key={title} className="cc-rule-item">
                      <span className="cc-rule-icon">{icon}</span>
                      <span><b>{title}</b> — {desc}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {confirm && (
        <div className="cc-modal-overlay">
          <div className="cc-modal cc-confirm" role="alertdialog">
            <p>{confirm.message}</p>
            <div className="cc-result-actions">
              <button className="cc-btn cc-btn-secondary" onClick={() => setConfirm(null)}>취소</button>
              <button className="cc-btn cc-btn-danger" onClick={() => { const f = confirm.onYes; setConfirm(null); f(); }}>확인</button>
            </div>
          </div>
        </div>
      )}

      {/* ── 맨 위: 내 카운트다운 ── */}
      <header className="cc-hud">
        <div className="cc-hud-row">
          <button className="cc-icon-btn" onClick={() => setShowRules(true)} aria-label="규칙 보기">❓</button>
          <span className={`cc-timer ${urgent ? 'is-urgent' : ''}`} aria-label="남은 시간">⏱ {clock(finished ? 0 : remain)}</span>
          <button className="cc-text-btn" onClick={handleLeave}>나가기</button>
        </div>
        <div className={`cc-count ${selectable ? 'is-ready' : ''} ${beforeStart ? 'is-pre' : ''}`} aria-live="polite">
          <span className="cc-count-label">{beforeStart ? '출발까지' : '내 카운트'}</span>
          {big}
        </div>
        <p className={`cc-status ${me && !me.trip && me.at !== myId && !finished ? 'is-miss' : ''}`}>{status}</p>
      </header>

      {/* ── 알림 ── */}
      <div className="cc-toasts" aria-live="polite">
        {toasts.filter((x) => x.until > now).map((x) => (
          <div key={x.id} className={`cc-toast cc-toast-${x.kind}`}>{x.text}</div>
        ))}
      </div>

      {/* ── 보드 ── */}
      <div className={`cc-board ${selectable ? 'is-selectable' : ''} ${!selectable && !finished && !beforeStart ? 'is-locked' : ''}`}>
        <svg className="cc-lanes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <circle cx="50" cy="50" r={R_PCT} className="cc-ring" />
          {seats.map((pid) => {
            const p = polar(1, angleOf(pid));
            return <line key={pid} x1="50" y1="50" x2={50 + p.x * R_PCT} y2={50 + p.y * R_PCT} className="cc-lane" />;
          })}
          {/* 이동 중인 말 → 목적지 점선 */}
          {!finished && seats.map((pid) => {
            const pos = positionAt(view, pid, shownT, anchorFor(pid));
            if (!pos?.moving) return null;
            const goal = anchorFor(pid)(pos.toward);
            return (
              <line
                key={`path-${pid}`}
                x1={50 + pos.x * R_PCT} y1={50 + pos.y * R_PCT}
                x2={50 + goal.x * R_PCT} y2={50 + goal.y * R_PCT}
                className={`cc-path ${pid === myId ? 'is-me' : ''}`}
                style={{ stroke: colorOf(pid) }}
              />
            );
          })}
        </svg>

        {/* 중앙 콘 더미 */}
        <button
          className={`cc-center ${targets.includes('center') ? 'is-target' : ''} ${fx.some((f) => f.kind === 'center-pop' && f.until > now) ? 'is-pop' : ''}`}
          style={{ left: '50%', top: '50%' }}
          disabled={!targets.includes('center')}
          onClick={() => handleChoose('center')}
          aria-label={`중앙 콘 ${view.center}개${targets.includes('center') ? `, 고르면 카운트 ${formatCount(costTo('center'))}` : ''}`}
        >
          <span className="cc-pile">
            {PILE.slice(0, Math.min(view.center, PILE.length)).map(([x, y], i) => (
              <Cone key={i} size={24} style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }} className="cc-pile-cone" />
            ))}
            {view.center === 0 && <span className="cc-pile-empty">텅</span>}
          </span>
          <span className="cc-center-count">×{view.center}</span>
          {targets.includes('center') && <span className="cc-cost">{formatCount(costTo('center'))}</span>}
        </button>

        {/* 플레이어 구역 */}
        {seats.map((pid) => {
          const gone = !view.players[pid];
          const count = view.zones[pid] ?? 0;
          const isMe = pid === myId;
          const target = targets.includes(pid);
          const cls = [
            'cc-seat',
            isMe && 'is-me',
            gone && 'is-gone',
            !gone && count === WIN_CONES - 1 && !finished && 'is-reach',
            target && 'is-target',
            hasFx('stolen', pid) && 'is-stolen',
            hasFx('drop', pid) && 'is-drop',
            finished && view.result?.winners?.includes(pid) && 'is-winner',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={pid}
              className={cls}
              style={{ ...pct(polar(1, angleOf(pid))), '--pc': colorOf(pid) }}
              disabled={!target}
              onClick={() => handleChoose(pid)}
              aria-label={`${nameOf(pid)} 구역 콘 ${count}개${target ? `, 고르면 카운트 ${formatCount(costTo(pid))}` : ''}`}
            >
              <span className="cc-seat-name">{isMe ? '내 구역' : nameOf(pid)}</span>
              <span className="cc-slots">
                {Array.from({ length: WIN_CONES }, (_, k) => (
                  <span key={k} className={`cc-slot ${k < count ? 'is-filled' : ''}`}>
                    {k < count && <Cone size={20} />}
                  </span>
                ))}
              </span>
              {gone && <span className="cc-seat-tag">나감</span>}
              {!gone && count === WIN_CONES - 1 && !finished && <span className="cc-reach">리치!</span>}
              {target && <span className="cc-cost">{isMe ? `복귀 ${formatCount(costTo(pid))}` : formatCount(costTo(pid))}</span>}
            </button>
          );
        })}

        {/* 말 */}
        {seats.map((pid) => {
          const p = view.players[pid];
          if (!p) return null;
          const pos = positionAt(view, pid, shownT, anchorFor(pid));
          const isMe = pid === myId;
          return (
            <div
              key={`tok-${pid}`}
              className={`cc-token ${pos.moving && !finished ? 'is-moving' : ''} ${isMe ? 'is-me' : ''}`}
              style={{ ...pct(pos), '--pc': colorOf(pid), zIndex: isMe ? 6 : 5 }}
            >
              <div className="cc-token-hop">
                {p.carrying && <Cone size={22} className="cc-carry" />}
                <span className="cc-token-body">{nameOf(pid).slice(0, 1).toUpperCase()}</span>
              </div>
              {hasFx('miss', pid) && <span className="cc-bubble">텅…</span>}
            </div>
          );
        })}
      </div>

      {result}
    </div>
  );
}
