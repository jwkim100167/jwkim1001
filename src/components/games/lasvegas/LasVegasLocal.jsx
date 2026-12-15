import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  NEUTRAL,
  TOTAL_ROUNDS,
  initLasVegasState,
  rollForCurrent,
  placeDice,
  previewPlacement,
  settleCasino,
  nextRound,
  rankPlayers,
} from '../../../utils/games/lasVegasLogic';
import './LasVegasLocal.css';

// 한 기기 2~5인 라스베가스 (온라인 없음, localStorage 저장)

const STORAGE_KEY = 'lasvegas-local';
const PLAYER_STYLES = [
  { color: '#ff3b5c', symbol: '●' },
  { color: '#3b9dff', symbol: '▲' },
  { color: '#2ee68a', symbol: '■' },
  { color: '#ffb020', symbol: '◆' },
  { color: '#b76bff', symbol: '★' },
];
const NEUTRAL_STYLE = { color: '#f1f5f9', symbol: '○', name: '중립' };
const FACES = ['1', '2', '3', '4', '5', '6'];
// 실제 상호 대신 슬롯머신 기호로 카지노 이름을 붙인다
const CASINOS = {
  1: { name: '체리', icon: '🍒', neon: '#ff4d8d' },
  2: { name: '클로버', icon: '☘️', neon: '#39ff88' },
  3: { name: '스타', icon: '⭐', neon: '#ffe14d' },
  4: { name: '다이아', icon: '💎', neon: '#4dd8ff' },
  5: { name: '크라운', icon: '👑', neon: '#ff9f2e' },
  6: { name: '럭키7', icon: '7️⃣', neon: '#c76bff' },
};
// 주사위 눈 위치 (3×3 격자 칸 번호)
const PIPS = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

const man = (n) => `${n / 10000}만`;

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.game && data?.players ? data : null;
  } catch {
    return null;
  }
}

function Die({ face, color, light, size = 'md', delay }) {
  return (
    <span
      className={`lvl-die lvl-die-${size}${light ? ' lvl-die-light' : ''}`}
      style={{ '--pc': color, '--d': delay }}
      role="img"
      aria-label={`주사위 ${face}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[face].includes(i) ? 'on' : ''} />
      ))}
    </span>
  );
}

function Note({ amount, owner }) {
  return (
    <span className={`lvl-note${amount >= 80000 ? ' lvl-note-gold' : ''}`}>
      <b>{amount / 10000}</b><small>만</small>
      {owner && (
        <span
          className={`lvl-note-owner${owner === NEUTRAL_STYLE ? ' lvl-note-owner-light' : ''}`}
          style={{ '--pc': owner.color }}
        >{owner.symbol}</span>
      )}
    </span>
  );
}

function Chip({ st, size = 'md' }) {
  return (
    <span className={`lvl-pchip lvl-pchip-${size}`} style={{ '--pc': st.color }}>
      <span>{st.symbol}</span>
    </span>
  );
}

function useCountUp(target, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Money({ amount }) {
  const v = useCountUp(amount);
  return <>{man(Math.round(v / 10000) * 10000)}</>;
}

const CONFETTI = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 10) * 0.18}s`,
  color: ['#ff4d8d', '#ffe14d', '#39ff88', '#4dd8ff', '#c76bff'][i % 5],
  dur: `${2.4 + (i % 4) * 0.4}s`,
}));

export default function LasVegasLocal() {
  const navigate = useNavigate();
  const [saved] = useState(loadSaved);
  const [session, setSession] = useState(null); // { players: [{id,name}], game }
  const [selectedFace, setSelectedFace] = useState(null);
  const [rollId, setRollId] = useState(0);
  const [flash, setFlash] = useState(null); // 방금 놓은 카지노 번호
  const [peek, setPeek] = useState(null); // { pid, revealed }
  const flashTimer = useRef(null);

  // 설정 화면 입력
  const [count, setCount] = useState(3);
  const [names, setNames] = useState(['', '', '', '', '']);
  const [useNeutral, setUseNeutral] = useState(false);

  useEffect(() => {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }, [session]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const game = session?.game ?? null;

  const styleOf = useMemo(() => {
    const map = { [NEUTRAL]: NEUTRAL_STYLE };
    session?.players.forEach((p, i) => { map[p.id] = { ...PLAYER_STYLES[i], name: p.name }; });
    return map;
  }, [session]);

  const tag = (pid) => {
    const st = styleOf[pid] ?? NEUTRAL_STYLE;
    return (
      <span className="lvl-tag" style={{ '--pc': st.color }}>
        <span className="lvl-sym">{st.symbol}</span>{st.name}
      </span>
    );
  };

  const setGame = (next) => setSession((prev) => ({ ...prev, game: next }));

  const startGame = (players, neutral) => {
    setSelectedFace(null);
    setSession({ players, game: initLasVegasState(players, { useNeutralDice: neutral }) });
  };

  // ── 설정 화면 ──
  if (!session) {
    const handleStart = () => {
      const players = Array.from({ length: count }, (_, i) => ({
        id: `p${i + 1}`,
        name: names[i].trim() || `플레이어${i + 1}`,
      }));
      startGame(players, useNeutral && count <= 4);
    };
    const hasSaved = saved && saved.game.phase !== 'finished';
    return (
      <div className="lvl-wrap lvl-night">
        <div className="lvl-setup">
          <button className="lvl-back" onClick={() => navigate('/mini-arcade')}>← 미니게임</button>
          <div className="lvl-marquee">
            <div className="lvl-marquee-sub">WELCOME TO</div>
            <h1 className="lvl-logo">라스베가스</h1>
            <div className="lvl-marquee-dice">
              <Die face="5" color="#ff3b5c" size="sm" />
              <Die face="3" light size="sm" />
              <Die face="6" color="#3b9dff" size="sm" />
            </div>
          </div>
          <p className="lvl-sub">주사위를 던져 카지노 6곳의 돈을 쓸어 담아라!<br />한 기기로 2~5명이 돌아가며 플레이</p>

          {hasSaved && (
            <div className="lvl-resume">
              <span>🎰 진행 중인 게임<br /><small>{saved.game.round}/{TOTAL_ROUNDS} 라운드</small></span>
              <button className="lvl-btn lvl-btn-gold" onClick={() => setSession(saved)}>이어하기</button>
            </div>
          )}

          <div className="lvl-card">
            <label className="lvl-label">몇 명이서?</label>
            <div className="lvl-count">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  className={`lvl-count-btn${count === n ? ' lvl-count-btn-on' : ''}`}
                  onClick={() => setCount(n)}
                >{n}명</button>
              ))}
            </div>

            <label className="lvl-label">플레이어</label>
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className="lvl-name-row" style={{ '--pc': PLAYER_STYLES[i].color }}>
                <Chip st={PLAYER_STYLES[i]} />
                <input
                  className="lvl-input"
                  maxLength={8}
                  placeholder={`플레이어${i + 1}`}
                  value={names[i]}
                  onChange={(e) => setNames((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                />
              </div>
            ))}

            <label className={`lvl-toggle${count === 5 ? ' lvl-toggle-off' : ''}`}>
              <input
                type="checkbox"
                checked={useNeutral && count <= 4}
                disabled={count === 5}
                onChange={(e) => setUseNeutral(e.target.checked)}
              />
              <span className="lvl-switch" />
              <span>
                중립(흰) 주사위
                <small>{count === 5 ? '5인은 사용 불가' : count === 2 ? '1인당 4개 — 판이 훨씬 치열해져요' : count === 3 ? '1인당 2개 + 선 플레이어가 2개 미리 배치' : '1인당 2개 — 판이 훨씬 치열해져요'}</small>
              </span>
            </label>
          </div>

          <button className="lvl-btn lvl-btn-big lvl-btn-gold lvl-btn-shine" onClick={handleStart}>
            {hasSaved ? '새 게임 시작' : '게임 시작'}
          </button>
        </div>
      </div>
    );
  }

  const order = game.player_order;
  const current = game.current_player;
  const roll = game.current_roll;
  const preview = selectedFace ? previewPlacement(game, selectedFace) : null;

  const handleRoll = () => {
    setSelectedFace(null);
    setRollId((n) => n + 1);
    setGame(rollForCurrent(game));
  };

  const handlePlace = () => {
    const next = placeDice(game, selectedFace);
    if (next.error) return;
    setFlash(selectedFace);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 900);
    setSelectedFace(null);
    setGame(next);
  };

  const leave = () => navigate('/mini-arcade');
  const toSetup = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  // ── 금액 확인 가림막 ──
  const peekModal = peek && (
    <div className="lvl-modal-bg" onClick={() => (peek.revealed ? setPeek(null) : setPeek({ ...peek, revealed: true }))}>
      <div className={`lvl-vault${peek.revealed ? ' lvl-vault-open' : ''}`} style={{ '--pc': styleOf[peek.pid].color }}>
        <Chip st={styleOf[peek.pid]} size="lg" />
        {!peek.revealed ? (
          <>
            <p className="lvl-peek-who"><b>{styleOf[peek.pid].name}</b> 님만 보세요</p>
            <p className="lvl-muted">🔒 탭하면 금고가 열립니다</p>
          </>
        ) : (
          <>
            <p className="lvl-peek-amount">{man(game.scores[peek.pid] ?? 0)}</p>
            <div className="lvl-peek-notes">
              {(game.won?.[peek.pid] ?? []).map((b, i) => <Note key={i} amount={b} />)}
            </div>
            <p className="lvl-muted">지폐 {game.won?.[peek.pid]?.length ?? 0}장 · 탭하면 닫힙니다</p>
          </>
        )}
      </div>
    </div>
  );

  // ── 최종 결과 ──
  if (game.phase === 'finished') {
    const ranked = rankPlayers(game.scores, order, game.won);
    const winners = new Set(game.winners);
    return (
      <div className="lvl-wrap lvl-night">
        <div className="lvl-confetti" aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <i key={i} style={{ left: c.left, animationDelay: c.delay, animationDuration: c.dur, background: c.color }} />
          ))}
        </div>
        <div className="lvl-panel">
          <div className="lvl-marquee lvl-marquee-sm">
            <div className="lvl-marquee-sub">JACKPOT</div>
            <h2 className="lvl-title">게임 종료</h2>
          </div>
          <div className="lvl-winner">
            <div className="lvl-trophy">🏆</div>
            <p className="lvl-winner-name">
              {winners.size > 1
                ? '공동 우승!'
                : <><span style={{ color: styleOf[game.winners[0]].color }}>{styleOf[game.winners[0]].name}</span> 우승!</>}
            </p>
          </div>
          <div className="lvl-rank-list">
            {ranked.map((pid, i) => (
              <div
                key={pid}
                className={`lvl-rank-row${winners.has(pid) ? ' lvl-rank-win' : ''}`}
                style={{ '--pc': styleOf[pid].color, animationDelay: `${0.3 + (ranked.length - i) * 0.25}s` }}
              >
                <span className="lvl-rank-no">{i + 1}</span>
                <Chip st={styleOf[pid]} size="sm" />
                <div className="lvl-rank-mid">
                  <b>{styleOf[pid].name}</b>
                  <span className="lvl-rank-bills">지폐 {(game.won[pid] ?? []).length}장</span>
                </div>
                <span className="lvl-rank-amt"><Money amount={game.scores[pid] ?? 0} /></span>
              </div>
            ))}
          </div>
          <div className="lvl-actions">
            <button className="lvl-btn lvl-btn-big lvl-btn-gold" onClick={() => startGame(session.players, game.useNeutralDice)}>한 판 더!</button>
            <button className="lvl-btn lvl-btn-ghost" onClick={toSetup}>인원 바꾸기</button>
            <button className="lvl-btn lvl-btn-ghost" onClick={leave}>나가기</button>
          </div>
        </div>
      </div>
    );
  }

  // ── 라운드 정산 ──
  if (game.phase === 'round_end') {
    return (
      <div className="lvl-wrap lvl-night">
        <div className="lvl-panel">
          <div className="lvl-marquee lvl-marquee-sm">
            <div className="lvl-marquee-sub">ROUND {game.round} / {TOTAL_ROUNDS}</div>
            <h2 className="lvl-title">{game.round}라운드 정산</h2>
          </div>
          <div className="lvl-settle-list">
            {FACES.map((c, idx) => {
              const r = game.round_results[c];
              const meta = CASINOS[c];
              const leftover = r.bills.slice(r.awards.length);
              return (
                <div key={c} className="lvl-settle-row" style={{ '--cc': meta.neon, animationDelay: `${idx * 0.18}s` }}>
                  <div className="lvl-settle-sign">
                    <Die face={c} color={meta.neon} size="sm" />
                    <span>{meta.name}</span>
                  </div>
                  <div className="lvl-settle-body">
                    {r.awards.map((a) => (
                      <div key={a.rank} className="lvl-award" style={{ animationDelay: `${idx * 0.18 + 0.2 + a.rank * 0.12}s` }}>
                        <Note amount={a.amount} />
                        {tag(a.player_id)}
                        {a.player_id === NEUTRAL && <span className="lvl-muted">더미로</span>}
                      </div>
                    ))}
                    {r.tiedOut.length > 0 && (
                      <div className="lvl-tied-line">
                        💥 동점 탈락 {r.tiedOut.map((pid) => <React.Fragment key={pid}>{tag(pid)} </React.Fragment>)}
                      </div>
                    )}
                    {r.awards.length === 0 && r.tiedOut.length === 0 && <div className="lvl-muted">아무도 오지 않았다…</div>}
                    {leftover.length > 0 && (
                      <div className="lvl-muted">남은 {leftover.map(man).join(' · ')} → 더미 아래로</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="lvl-actions">
            <button className="lvl-btn lvl-btn-big lvl-btn-gold lvl-btn-shine" onClick={() => setGame(nextRound(game))}>
              {game.round >= TOTAL_ROUNDS ? '🏆 최종 결과 보기' : `${game.round + 1}라운드 시작`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 플레이 화면 ──
  const curStyle = styleOf[current];
  // 플레이어가 아직 아무도 놓지 않았으면 (중립 선배치 안내용)
  const nothingPlacedYet = FACES.every((c) =>
    Object.keys(game.casinos[c].placements).every((pid) => pid === NEUTRAL)) && !roll;
  const handOwn = game.dice[current] ?? 0;
  const handWhite = game.neutral_hand?.[current] ?? 0;

  let verdict = null;
  if (preview) {
    if (preview.myTied) verdict = { cls: 'bad', icon: '💥', text: '동점 — 둘 다 탈락' };
    else if (preview.myAward) verdict = { cls: preview.myAward.rank === 1 ? 'top' : 'good', icon: preview.myAward.rank === 1 ? '🏆' : '💵', text: `${preview.myAward.rank}위 · ${man(preview.myAward.amount)}` };
    else if (preview.own > 0) verdict = { cls: 'bad', icon: '😶', text: '순위 밖 — 지폐 없음' };
    else verdict = { cls: 'neutral', icon: '○', text: '흰 주사위만 놓음' };
  }

  return (
    <div className="lvl-wrap lvl-night" style={{ '--turn': curStyle.color }}>
      <header className="lvl-header">
        <button className="lvl-back" onClick={leave} aria-label="나가기">←</button>
        <div className="lvl-round">
          {Array.from({ length: TOTAL_ROUNDS }, (_, i) => (
            <span key={i} className={`lvl-lamp${i < game.round ? ' lvl-lamp-on' : ''}`} />
          ))}
          <span>라운드 {game.round}/{TOTAL_ROUNDS}</span>
        </div>
        <span className="lvl-deck">💵 더미 {game.deck.length}장</span>
      </header>

      <div className="lvl-players">
        {order.map((pid, i) => {
          const st = styleOf[pid];
          const own = game.dice[pid] ?? 0;
          const white = game.neutral_hand?.[pid] ?? 0;
          return (
            <button
              key={pid}
              className={`lvl-chip${pid === current ? ' lvl-chip-on' : ''}${own + white === 0 ? ' lvl-chip-done' : ''}`}
              style={{ '--pc': st.color }}
              onClick={() => setPeek({ pid, revealed: false })}
              title="금액 확인"
            >
              <Chip st={st} size="sm" />
              {i === game.start_idx && <span className="lvl-start" title="선 플레이어">선</span>}
              <span className="lvl-chip-name">{st.name}</span>
              <span className="lvl-chip-dice">🎲{own}{white > 0 && <span className="lvl-white"> ○{white}</span>}</span>
              <span className="lvl-chip-money">💰 ••••</span>
            </button>
          );
        })}
      </div>

      {game.pre_placed && nothingPlacedYet && (
        <div className="lvl-notice">
          {tag(game.pre_placed.player_id)}이(가) 흰 주사위 2개를 굴려{' '}
          {Object.entries(game.pre_placed.results).map(([f, n]) => `${f}번(${n})`).join(', ')} 카지노에 놓았습니다
        </div>
      )}

      <div className="lvl-board">
        {FACES.map((c) => {
          const casino = game.casinos[c];
          const meta = CASINOS[c];
          const isTarget = preview?.casino === c;
          const canPick = roll && (roll.results?.[c] || roll.neutral?.[c]);
          const placements = isTarget ? preview.placements : casino.placements;
          const result = isTarget ? preview : settleCasino(casino.bills, placements);
          const tied = new Set(result.tiedOut);
          const rankOf = Object.fromEntries(result.awards.map((a) => [a.player_id, a]));
          const rows = Object.entries(placements).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
          return (
            <div
              key={c}
              className={`lvl-casino${isTarget ? ' lvl-casino-target' : ''}${canPick && !isTarget ? ' lvl-casino-pickable' : ''}${roll && !canPick ? ' lvl-casino-dim' : ''}${flash === c ? ' lvl-casino-flash' : ''}`}
              style={{ '--cc': meta.neon }}
              onClick={() => canPick && setSelectedFace(c)}
            >
              <div className="lvl-sign">
                <Die face={c} color={meta.neon} size="xs" />
                <span className="lvl-sign-name">{meta.icon} {meta.name}</span>
              </div>
              <div className="lvl-casino-total">{man(casino.bills.reduce((s, b) => s + b, 0))}</div>
              <div className="lvl-bills">
                {casino.bills.map((b, i) => {
                  const winner = result.awards[i]?.player_id;
                  return <Note key={i} amount={b} owner={winner ? styleOf[winner] : null} />;
                })}
              </div>
              <div className="lvl-placements">
                {rows.map(([pid, n]) => {
                  const st = styleOf[pid] ?? NEUTRAL_STYLE;
                  const isNew = isTarget
                    && ((pid === current && preview.own > 0) || (pid === NEUTRAL && preview.neutral > 0));
                  return (
                    <span
                      key={pid}
                      className={`lvl-place${tied.has(pid) ? ' lvl-place-tied' : ''}${isNew ? ' lvl-place-new' : ''}${pid === NEUTRAL ? ' lvl-place-neutral' : ''}`}
                      style={{ '--pc': st.color }}
                    >
                      <span className="lvl-sym">{st.symbol}</span>{n}
                      {rankOf[pid] && <sup>{rankOf[pid].rank}위</sup>}
                    </span>
                  );
                })}
                {tied.size > 0 && <span className="lvl-tied-badge">💥 동점 제외</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="lvl-action lvl-felt" style={{ '--pc': curStyle.color }}>
        <div className="lvl-turn-banner" key={`${current}-${game.round}`}>
          <Chip st={curStyle} size="sm" />
          <b>{curStyle.name}</b>님의 차례
        </div>
        {!roll ? (
          <button className="lvl-btn lvl-btn-big lvl-btn-roll" onClick={handleRoll}>
            <span className="lvl-roll-dice">
              <Die face="5" color={curStyle.color} size="sm" />
              <Die face="2" color={curStyle.color} size="sm" />
            </span>
            <span>
              주사위 굴리기
              <small>{handOwn}개{handWhite > 0 && ` + 흰색 ${handWhite}개`}</small>
            </span>
          </button>
        ) : (
          <>
            <div className="lvl-roll" key={rollId}>
              {FACES.filter((f) => roll.results?.[f] || roll.neutral?.[f]).map((f, gi) => (
                <button
                  key={f}
                  className={`lvl-face${selectedFace === f ? ' lvl-face-on' : ''}`}
                  style={{ '--cc': CASINOS[f].neon }}
                  onClick={() => (selectedFace === f ? handlePlace() : setSelectedFace(f))}
                >
                  <span className="lvl-face-dice">
                    {Array.from({ length: roll.results?.[f] ?? 0 }, (_, i) => (
                      <Die key={`o${i}`} face={f} color={curStyle.color} size="sm" delay={`${(gi * 2 + i) * 40}ms`} />
                    ))}
                    {Array.from({ length: roll.neutral?.[f] ?? 0 }, (_, i) => (
                      <Die key={`n${i}`} face={f} light size="sm" delay={`${(gi * 2 + i + 3) * 40}ms`} />
                    ))}
                  </span>
                  <span className="lvl-face-count">×{(roll.results?.[f] ?? 0) + (roll.neutral?.[f] ?? 0)}</span>
                </button>
              ))}
            </div>
            <div className="lvl-preview">
              {!preview && <span className="lvl-hint">👆 놓을 숫자를 고르세요 — 결과를 미리 보여드려요</span>}
              {preview && (
                <>
                  <div className="lvl-preview-text">
                    <span className="lvl-preview-where">
                      {CASINOS[preview.casino].icon} {preview.casino}번 카지노에 {preview.own}개
                      {preview.neutral > 0 && ` + 흰색 ${preview.neutral}개`}
                    </span>
                    <span className={`lvl-verdict lvl-verdict-${verdict.cls}`}>{verdict.icon} 예상 {verdict.text}</span>
                  </div>
                  <button className="lvl-btn lvl-btn-gold lvl-btn-place" onClick={handlePlace}>여기에 놓기</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
      {peekModal}
    </div>
  );
}
