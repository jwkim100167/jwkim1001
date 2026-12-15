import React, { useEffect, useMemo, useState } from 'react';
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
  { color: '#ef4444', symbol: '●' },
  { color: '#3b82f6', symbol: '▲' },
  { color: '#22c55e', symbol: '■' },
  { color: '#f59e0b', symbol: '◆' },
  { color: '#a855f7', symbol: '★' },
];
const NEUTRAL_STYLE = { color: '#f8fafc', symbol: '○', name: '중립' };
const FACES = ['1', '2', '3', '4', '5', '6'];

const won = (n) => `${n / 10000}만`;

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

function Die({ face, color, light }) {
  return (
    <span className={`lvl-die${light ? ' lvl-die-light' : ''}`} style={{ '--pc': color }}>
      {face}
    </span>
  );
}

export default function LasVegasLocal() {
  const navigate = useNavigate();
  const [saved] = useState(loadSaved);
  const [session, setSession] = useState(null); // { players: [{id,name}], game }
  const [selectedFace, setSelectedFace] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [peek, setPeek] = useState(null); // { pid, revealed }

  // 설정 화면 입력
  const [count, setCount] = useState(3);
  const [names, setNames] = useState(['', '', '', '', '']);
  const [useNeutral, setUseNeutral] = useState(false);

  useEffect(() => {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }, [session]);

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
    return (
      <div className="lvl-wrap">
        <div className="lvl-setup">
          <button className="lvl-back" onClick={() => navigate('/mini-arcade')}>← 미니게임</button>
          <h1 className="lvl-title">🎲 라스베가스</h1>
          <p className="lvl-sub">한 기기로 2~5명이 돌아가며 플레이합니다</p>

          {saved && saved.game.phase !== 'finished' && (
            <div className="lvl-resume">
              <span>진행 중인 게임 ({saved.game.round}/{TOTAL_ROUNDS} 라운드)</span>
              <button className="lvl-btn" onClick={() => setSession(saved)}>이어하기</button>
            </div>
          )}

          <label className="lvl-label">인원</label>
          <div className="lvl-count">
            {[2, 3, 4, 5].map((n) => (
              <button
                key={n}
                className={`lvl-count-btn${count === n ? ' lvl-count-btn-on' : ''}`}
                onClick={() => setCount(n)}
              >{n}명</button>
            ))}
          </div>

          <label className="lvl-label">이름</label>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="lvl-name-row" style={{ '--pc': PLAYER_STYLES[i].color }}>
              <span className="lvl-sym lvl-sym-lg">{PLAYER_STYLES[i].symbol}</span>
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
            중립(흰) 주사위 사용
            <small>{count === 5 ? '5인은 사용 불가' : count === 2 ? '1인당 4개' : count === 3 ? '1인당 2개 + 선 플레이어가 2개 미리 배치' : '1인당 2개'}</small>
          </label>

          <button className="lvl-btn lvl-btn-big" onClick={handleStart}>
            {saved && saved.game.phase !== 'finished' ? '새 게임 시작' : '게임 시작'}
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
    setRolling(true);
    setSelectedFace(null);
    setGame(rollForCurrent(game));
    setTimeout(() => setRolling(false), 450);
  };

  const handlePlace = () => {
    const next = placeDice(game, selectedFace);
    if (next.error) return;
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
      <div className="lvl-modal" style={{ '--pc': styleOf[peek.pid].color }}>
        {!peek.revealed ? (
          <>
            <p className="lvl-peek-who">{tag(peek.pid)} 님만 보세요</p>
            <p className="lvl-muted">탭하면 금액이 보입니다</p>
          </>
        ) : (
          <>
            <p className="lvl-peek-amount">{won(game.scores[peek.pid] ?? 0)}</p>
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
      <div className="lvl-wrap">
        <div className="lvl-panel">
          <h2 className="lvl-title">게임 종료</h2>
          <p className="lvl-sub">{winners.size > 1 ? '공동 우승!' : `${styleOf[game.winners[0]].name} 우승!`}</p>
          <div className="lvl-rank-list">
            {ranked.map((pid, i) => (
              <div key={pid} className={`lvl-rank-row${winners.has(pid) ? ' lvl-rank-win' : ''}`}>
                <span className="lvl-rank-no">{i + 1}</span>
                {tag(pid)}
                <span className="lvl-rank-bills">{(game.won[pid] ?? []).map(won).join(' ') || '-'}</span>
                <span className="lvl-rank-amt">{won(game.scores[pid] ?? 0)}</span>
              </div>
            ))}
          </div>
          <div className="lvl-actions">
            <button className="lvl-btn" onClick={() => startGame(session.players, game.useNeutralDice)}>다시 하기</button>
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
      <div className="lvl-wrap">
        <div className="lvl-panel">
          <h2 className="lvl-title">{game.round}라운드 정산</h2>
          <div className="lvl-settle-list">
            {FACES.map((c) => {
              const r = game.round_results[c];
              return (
                <div key={c} className="lvl-settle-row">
                  <Die face={c} color="#f59e0b" />
                  <div className="lvl-settle-body">
                    {r.awards.map((a) => (
                      <div key={a.rank} className="lvl-award">
                        {tag(a.player_id)} <b>{won(a.amount)}</b>
                        {a.player_id === NEUTRAL && <span className="lvl-muted"> → 더미 아래</span>}
                      </div>
                    ))}
                    {r.tiedOut.length > 0 && (
                      <div className="lvl-tied-line">
                        동점 제외: {r.tiedOut.map((pid) => <React.Fragment key={pid}>{tag(pid)} </React.Fragment>)}
                      </div>
                    )}
                    {r.awards.length === 0 && r.tiedOut.length === 0 && <div className="lvl-muted">주사위 없음</div>}
                    {r.bills.length > r.awards.length && (
                      <div className="lvl-muted">
                        남은 지폐 {r.bills.slice(r.awards.length).map(won).join(' ')} → 더미 아래
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="lvl-actions">
            <button className="lvl-btn lvl-btn-big" onClick={() => setGame(nextRound(game))}>
              {game.round >= TOTAL_ROUNDS ? '최종 결과 보기' : `${game.round + 1}라운드 시작`}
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

  return (
    <div className="lvl-wrap">
      <header className="lvl-header">
        <button className="lvl-back" onClick={leave}>←</button>
        <span className="lvl-round">라운드 {game.round}/{TOTAL_ROUNDS}</span>
        <span className="lvl-turn" style={{ '--pc': curStyle.color }}>
          <span className="lvl-sym">{curStyle.symbol}</span>{curStyle.name} 차례
        </span>
        <span className="lvl-deck">더미 {game.deck.length}장</span>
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
              <span className="lvl-chip-name">
                <span className="lvl-sym">{st.symbol}</span>{st.name}
                {i === game.start_idx && <span className="lvl-start" title="선 플레이어">선</span>}
              </span>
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
          const isTarget = preview?.casino === c;
          const placements = isTarget ? preview.placements : casino.placements;
          const result = isTarget ? preview : settleCasino(casino.bills, placements);
          const tied = new Set(result.tiedOut);
          const rankOf = Object.fromEntries(result.awards.map((a) => [a.player_id, a]));
          const rows = Object.entries(placements).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
          return (
            <div
              key={c}
              className={`lvl-casino${isTarget ? ' lvl-casino-target' : ''}`}
              onClick={() => roll && (roll.results?.[c] || roll.neutral?.[c]) && setSelectedFace(c)}
            >
              <div className="lvl-casino-head">
                <Die face={c} color="#f59e0b" />
                <span className="lvl-casino-total">{won(casino.bills.reduce((s, b) => s + b, 0))}</span>
              </div>
              <div className="lvl-bills">
                {casino.bills.map((b, i) => {
                  const winner = result.awards[i]?.player_id;
                  return (
                    <span
                      key={i}
                      className={`lvl-bill${winner ? ' lvl-bill-taken' : ''}`}
                      style={winner ? { '--pc': styleOf[winner]?.color } : undefined}
                    >
                      {won(b)}{winner && <span className="lvl-sym">{styleOf[winner]?.symbol}</span>}
                    </span>
                  );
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
                {tied.size > 0 && <span className="lvl-tied-badge">동점 제외</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="lvl-action" style={{ '--pc': curStyle.color }}>
        {!roll ? (
          <button className="lvl-btn lvl-btn-big lvl-btn-player" onClick={handleRoll}>
            {curStyle.symbol} {curStyle.name} 주사위 굴리기 ({game.dice[current]}
            {(game.neutral_hand?.[current] ?? 0) > 0 && ` + 흰색 ${game.neutral_hand[current]}`}개)
          </button>
        ) : (
          <>
            <div className={`lvl-roll${rolling ? ' lvl-rolling' : ''}`}>
              {FACES.filter((f) => roll.results?.[f] || roll.neutral?.[f]).map((f) => (
                <button
                  key={f}
                  className={`lvl-face${selectedFace === f ? ' lvl-face-on' : ''}`}
                  onClick={() => (selectedFace === f ? handlePlace() : setSelectedFace(f))}
                >
                  <span className="lvl-face-dice">
                    {Array.from({ length: roll.results?.[f] ?? 0 }, (_, i) => <Die key={`o${i}`} face={f} color={curStyle.color} />)}
                    {Array.from({ length: roll.neutral?.[f] ?? 0 }, (_, i) => <Die key={`n${i}`} face={f} light />)}
                  </span>
                </button>
              ))}
            </div>
            <div className="lvl-preview">
              {!preview && <span className="lvl-muted">숫자를 고르면 놓일 카지노와 예상 순위를 보여줍니다</span>}
              {preview && (
                <>
                  <span>
                    <b>{preview.casino}번</b> 카지노에 {preview.own}개
                    {preview.neutral > 0 && ` + 흰색 ${preview.neutral}개`} →{' '}
                    {preview.myTied
                      ? <b className="lvl-warn">동점으로 제외</b>
                      : preview.myAward
                        ? <b>예상 {preview.myAward.rank}순위 · {won(preview.myAward.amount)}</b>
                        : preview.own > 0
                          ? <b className="lvl-warn">순위 밖 (지폐 없음)</b>
                          : <span>흰 주사위만 놓음</span>}
                  </span>
                  <button className="lvl-btn lvl-btn-player" onClick={handlePlace}>놓기</button>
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
