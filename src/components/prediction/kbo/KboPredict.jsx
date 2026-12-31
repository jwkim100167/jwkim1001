import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getActualRank, getPredictions, findMyPrediction, getNextSchedule } from '../../../services/prediction/supabaseKbo';
import { FIRST_SEASON, isSeasonClosed, seasonQuery } from '../../../utils/prediction/kboSeason';
import { useSeason } from './useSeason';
import SeasonTabs from './SeasonTabs';
import './KboPredict.css';
import './SeasonTabs.css';

const BASE = 'https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/KBOHome/resources/images/emblem/regular';
const TEAMS = {
  1:  { name: 'KIA',  color: '#e60012', logo: `${BASE}/2022/HT.png` },
  2:  { name: '삼성', color: '#074ca1', logo: `${BASE}/2022/SS.png` },
  3:  { name: 'LG',   color: '#c30452', logo: `${BASE}/2022/LG.png` },
  4:  { name: '두산', color: '#131230', logo: `${BASE}/2025/OB.png` },
  5:  { name: 'KT',   color: '#e60012', logo: `${BASE}/2022/KT.png` },
  6:  { name: '한화', color: '#f37021', logo: `${BASE}/2025/HH.png` },
  7:  { name: '롯데', color: '#e31837', logo: `${BASE}/2022/LT.png` },
  8:  { name: 'SSG',  color: '#ce0e2d', logo: `${BASE}/2024/SK.png` },
  9:  { name: 'NC',   color: '#065ead', logo: `${BASE}/2022/NC.png` },
  10: { name: '키움', color: '#820024', logo: `${BASE}/2022/WO.png` },
};

const MOCK_ACTUAL_RANK = [3, 1, 8, 5, 6, 2, 7, 9, 4, 10];
const MOCK_USERS = [
  { name: '김종웅1', data: '12345', myTeam: '1' },
  { name: '김종웅2', data: '54321', myTeam: '2' },
  { name: '이민준',  data: '31865', myTeam: '3' },
  { name: '박서연',  data: '38516', myTeam: '8' },
  { name: '최지훈',  data: '35186', myTeam: '5' },
  { name: '한유나',  data: '13856', myTeam: '6' },
];

const PODIUM_MEDALS = ['🥇', '🥈', '🥉'];

const BRACKET_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7'];
const SVG_W = 50;
const B_W = 7;  // 브래킷 팔 너비
const B_GAP = 1; // 브래킷 간 간격

// 승/무/패가 동일한 팀에 같은 순위 번호 부여 → [1, 1, 3, 3, 3, 6, ...]
// 직전 팀이 아닌 전체에서 같은 기록의 첫 번째 위치를 찾아 순위 결정
function computeRankNumbers(stats) {
  return stats.map((curr) => {
    const firstIdx = stats.findIndex(
      (s) => s.w === curr.w && s.d === curr.d && s.l === curr.l
    );
    return firstIdx + 1;
  });
}

// actualRank 가 없으면(개막 전) 모두 0점
function calcScore(userData, actualRank) {
  const predicted = userData.data.split('').map(Number);
  const top5Actual = actualRank ? actualRank.slice(0, 5) : [];
  const myTeam = parseInt(userData.myTeam, 10);

  let entryScore = 0;
  let exactScore = 0;
  const fanBonus = top5Actual[0] === myTeam ? 1 : 0;

  const detail = predicted.map((teamId, idx) => {
    const inTop5 = top5Actual.includes(teamId);
    const exactMatch = inTop5 && top5Actual[idx] === teamId;
    if (inTop5) entryScore += 1;
    if (exactMatch) exactScore += 1;
    return { teamId, predictedRank: idx + 1, inTop5, exactMatch };
  });

  return { name: userData.name, myTeam, entryScore, exactScore, fanBonus, total: entryScore + exactScore + fanBonus, detail, submittedAt: userData.submittedAt ?? null };
}

// 한 시즌의 점수판. 시즌을 바꾸면 key 로 새로 마운트되어 상태가 모두 초기화된다
function KboPredictBoard({ season, onSeasonChange }) {
  const navigate = useNavigate();
  const closed = isSeasonClosed(season); // 지난 시즌은 수정 마감
  const q = seasonQuery(season);
  const [actualRank, setActualRank] = useState(null);
  const [rankStats, setRankStats] = useState(null);
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isMock, setIsMock] = useState(false);
  const [openIdx, setOpenIdx] = useState(null); // 열린 카드 인덱스
  const [showMore, setShowMore] = useState(false); // 4~5위 더보기
  const [nextGames, setNextGames] = useState(null);   // 다음 경기 대진 [[homeId, awayId], ...]
  const [nextGameDate, setNextGameDate] = useState(null); // 다음 경기 날짜 (YYYY-MM-DD)
  const [svgBrackets, setSvgBrackets] = useState([]); // SVG 브래킷 위치
  const rowRefs = useRef([]);
  const rankWrapperRef = useRef(null);

  // 내 점수판
  const [myScoreOpen, setMyScoreOpen] = useState(false);
  const [myName, setMyName] = useState('');
  const [myPhone, setMyPhone] = useState('010');
  const [myResult, setMyResult] = useState(null); // 조회 결과
  const [myError, setMyError] = useState('');
  const [mySearching, setMySearching] = useState(false);

  useEffect(() => {
    async function loadData() {
      const [rankData, predData, schedule] = await Promise.all([
        getActualRank(season),
        getPredictions(season),
        getNextSchedule(),
      ]);
      // MOCK 은 첫 시즌의 개발용. 새 시즌은 순위가 없으면 개막 전(actualRank = null)
      const useMock = season === FIRST_SEASON;
      setActualRank(rankData?.rankOrder ?? (useMock ? MOCK_ACTUAL_RANK : null));
      setRankStats(rankData?.rankStats ?? null);
      setUsers(predData ?? (useMock ? MOCK_USERS : []));
      setIsMock(useMock && (!rankData || !predData));
      setNextGames(schedule?.games ?? null);
      setNextGameDate(schedule?.date ?? null);
      setLoading(false);
    }
    loadData();
  }, [season]);

  const results = useMemo(() => {
    if (!actualRank || !users) return [];
    return users.map((u) => calcScore(u, actualRank)).sort((a, b) => {
      // 1순위: 총점
      if (b.total !== a.total) return b.total - a.total;
      // 동률 시: 1위 순서 > 1위 진입 > 2위 순서 > 2위 진입 > ...
      for (let i = 0; i < 5; i++) {
        const da = a.detail[i];
        const db = b.detail[i];
        if (db.exactMatch !== da.exactMatch) return (db.exactMatch ? 1 : 0) - (da.exactMatch ? 1 : 0);
        if (db.inTop5 !== da.inTop5)         return (db.inTop5 ? 1 : 0) - (da.inTop5 ? 1 : 0);
      }
      // 최종: 제출/수정 시간이 이른 순 (updated_at 우선, 없으면 created_at)
      const tA = a.submittedAt ? new Date(a.submittedAt).getTime() : Infinity;
      const tB = b.submittedAt ? new Date(b.submittedAt).getTime() : Infinity;
      return tA - tB;
    });
  }, [actualRank, users]);

  const top3 = results.slice(0, 3);
  const rest = results.slice(3, 10);

  // 현황판: 팀별 가을야구 예측 선택률
  const teamPickCount = useMemo(() => {
    if (!users) return {};
    const count = {};
    for (let i = 1; i <= 10; i++) count[i] = 0;
    users.forEach((u) => {
      u.data.split('').map(Number).forEach((tid) => { count[tid] = (count[tid] || 0) + 1; });
    });
    return count;
  }, [users]);

  // 오늘 대진 브래킷 위치 계산
  useLayoutEffect(() => {
    if (!nextGames?.length || !actualRank || !rankWrapperRef.current) {
      setSvgBrackets([]);
      return;
    }
    const wrapperRect = rankWrapperRef.current.getBoundingClientRect();
    const brackets = nextGames.slice(0, 5).map((game, idx) => {
      const teamA = game[0];
      const teamB = game[1];
      const rankA = actualRank.indexOf(teamA);
      const rankB = actualRank.indexOf(teamB);
      if (rankA === -1 || rankB === -1) return null;
      const rowA = rowRefs.current[rankA];
      const rowB = rowRefs.current[rankB];
      if (!rowA || !rowB) return null;
      const rectA = rowA.getBoundingClientRect();
      const rectB = rowB.getBoundingClientRect();
      const yA = rectA.top - wrapperRect.top + rectA.height / 2;
      const yB = rectB.top - wrapperRect.top + rectB.height / 2;
      return { yA, yB, idx };
    }).filter(Boolean);
    setSvgBrackets(brackets);
  }, [nextGames, actualRank]);

  const handleToggle = (idx) => setOpenIdx(openIdx === idx ? null : idx);

  const handleMyPhoneChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
    if (!digits.startsWith('010')) { setMyPhone('010'); return; }
    let formatted = digits.slice(0, 3);
    if (digits.length > 3) formatted += '-' + digits.slice(3, 7);
    if (digits.length > 7) formatted += '-' + digits.slice(7, 11);
    setMyPhone(formatted);
  };

  const handleMySearch = async () => {
    if (!myName.trim()) { setMyError('이름을 입력해주세요.'); return; }
    const rawPhone = myPhone.replace(/-/g, '');
    if (!/^010\d{8}$/.test(rawPhone)) { setMyError('전화번호를 올바르게 입력해주세요.'); return; }
    setMySearching(true);
    setMyError('');
    setMyResult(null);
    const found = await findMyPrediction({ name: myName.trim(), phone: rawPhone, season });
    setMySearching(false);
    if (!found) {
      setMyError('일치하는 정보가 없습니다. 이름과 전화번호를 확인해주세요.');
    } else {
      setMyResult(calcScore(found, actualRank));
    }
  };

  const preseason = !actualRank; // 새 시즌 개막 전: 점수판·순위표 대신 안내

  if (loading) {
    return (
      <div className="kbo-page">
        <div className="kbo-container">
          <div className="kbo-loading">⚾ 데이터 불러오는 중...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="kbo-page">
      <div className="kbo-container">

        {/* 헤더 */}
        <div className="kbo-header">
          <button className="back-btn" onClick={() => navigate('/')}>← 홈</button>
          <h1>⚾ {season} KBO 순위 예측</h1>
          <p className="kbo-subtitle">순위와 예측을 비교해 점수를 확인하세요.</p>
          <SeasonTabs value={season} onChange={onSeasonChange} />
          {isMock && <div className="mock-badge">📋 MOCK DATA</div>}
        </div>

        {preseason && (
          <div className="kbo-season-notice">
            {season} 시즌 개막 전이에요. 개막하면 실제 순위와 점수가 매일 갱신돼요.
            <br />지금까지 <b>{users?.length ?? 0}명</b>이 예측했어요.
            {!closed && (
              <>
                {' '}
                <button className="my-score-edit-btn" onClick={() => navigate(`/kbo-predict/form${q}`)}>
                  ✏️ 예측하러 가기
                </button>
              </>
            )}
          </div>
        )}

        {/* 내 점수판 */}
        <section className="section-card my-score-section">
          <button className="my-score-toggle" onClick={() => { setMyScoreOpen(!myScoreOpen); setMyResult(null); setMyError(''); }}>
            <span>🙋 내 점수판</span>
            <span className={`chevron ${myScoreOpen ? 'up' : ''}`}>›</span>
          </button>

          {myScoreOpen && (
            <div className="my-score-body">
              <div className="my-score-inputs">
                <input
                  className="my-score-input"
                  type="text"
                  placeholder="이름"
                  value={myName}
                  onChange={(e) => { setMyName(e.target.value); setMyResult(null); setMyError(''); }}
                  maxLength={10}
                />
                <input
                  className="my-score-input"
                  type="tel"
                  placeholder="010-0000-0000"
                  value={myPhone}
                  onChange={handleMyPhoneChange}
                  maxLength={13}
                />
                <button className="my-score-btn" onClick={handleMySearch} disabled={mySearching}>
                  {mySearching ? '조회 중...' : '조회'}
                </button>
              </div>

              {myError && <p className="my-score-error">{myError}</p>}

              {myResult && (
                <div className="my-score-result">
                  <div className="my-score-result-header">
                    <span className="my-score-name">{myResult.name}</span>
                    <span className="my-score-total">
                      {preseason ? '개막 전' : <><b>{myResult.total}</b>점</>}
                    </span>
                  </div>
                  <div className="prediction-list">
                    {myResult.detail.map((d) => (
                      <div key={d.teamId} className={`prediction-item ${preseason ? '' : d.exactMatch ? 'exact' : d.inTop5 ? 'entry' : 'miss'}`}>
                        <span className="pred-rank">{d.predictedRank}위 예측</span>
                        <span className="pred-team">
                          <img src={TEAMS[d.teamId].logo} alt={TEAMS[d.teamId].name} className="team-logo-xs" /> {TEAMS[d.teamId].name}
                        </span>
                        <span className="pred-result">
                          {preseason ? '' : d.exactMatch ? '✅ +2' : d.inTop5 ? '🟡 +1' : '❌ 0'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {!preseason && (
                    <div className="score-breakdown">
                      <span>가을야구 진입 <b>{myResult.entryScore}</b>점</span>
                      <span>순위적중 <b>{myResult.exactScore}</b>점</span>
                      <span>팬심보너스 <b>{myResult.fanBonus}</b>점</span>
                      <span className="total-label">합계 <b>{myResult.total}</b>점</span>
                    </div>
                  )}
                  {!closed && (
                  <button
                    className="my-score-edit-btn"
                    onClick={() => navigate(`/kbo-predict/form${q}`, {
                      state: {
                        editMode: true,
                        name: myResult.name,
                        phone: myPhone.replace(/-/g, ''),
                        data: myResult.detail.map((d) => d.teamId).join(''),
                        myTeam: String(myResult.myTeam),
                      },
                    })}
                  >
                    ✏️ 예측 수정하기
                  </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 예측 점수판 — TOP 3 (개막 전에는 숨김) */}
        {!preseason && (
        <section className="section-card">
          <h2 className="section-title">🎯 예측 점수판</h2>
          <div className="score-legend">
            <span className="legend-item exact">■ 순위 완벽 적중</span>
            <span className="legend-item entry">■ 가을야구 진입 적중</span>
            <span className="legend-item miss">■ 미적중</span>
          </div>
          <div className="podium-cards">
            {top3.map((r, rank) => (
              <div key={r.name} className={`podium-card rank-${rank + 1} ${openIdx === rank ? 'open' : ''}`}>
                {/* 클릭 가능한 헤더 */}
                <button className="podium-header" onClick={() => handleToggle(rank)}>
                  <span className="podium-medal">{PODIUM_MEDALS[rank]}</span>
                  <div className="podium-info">
                    <span className="user-name">{r.name}</span>
                    <span className="user-myteam">
                      <img src={TEAMS[r.myTeam].logo} alt={TEAMS[r.myTeam].name} className="team-logo-xs" /> {TEAMS[r.myTeam].name} 팬
                    </span>
                  </div>
                  <div className="podium-score">
                    <span className="score-num">{r.total}</span>
                    <span className="score-label">점</span>
                  </div>
                  <span className={`chevron ${openIdx === rank ? 'up' : ''}`}>›</span>
                </button>

                {/* 펼쳐지는 예측 내용 */}
                {openIdx === rank && (
                  <div className="podium-detail">
                    <div className="prediction-list">
                      {r.detail.map((d) => (
                        <div
                          key={d.teamId}
                          className={`prediction-item ${d.exactMatch ? 'exact' : d.inTop5 ? 'entry' : 'miss'}`}
                        >
                          <span className="pred-rank">{d.predictedRank}위 예측</span>
                          <span className="pred-team"><img src={TEAMS[d.teamId].logo} alt={TEAMS[d.teamId].name} className="team-logo-xs" /> {TEAMS[d.teamId].name}</span>
                          <span className="pred-result">
                            {d.exactMatch ? '✅ +2' : d.inTop5 ? '🟡 +1' : '❌ 0'}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="score-breakdown">
                      <span>가을야구 진입 <b>{r.entryScore}</b>점</span>
                      <span>순위적중 <b>{r.exactScore}</b>점</span>
                      <span>팬심보너스 <b>{r.fanBonus}</b>점</span>
                      <span className="total-label">합계 <b>{r.total}</b>점</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* 더보기 (4~5위) */}
          {rest.length > 0 && (
            <>
              {showMore && rest.map((r, i) => {
                const rank = 3 + i;
                return (
                  <div key={r.name} className={`podium-card rank-rest ${openIdx === rank ? 'open' : ''}`}>
                    <button className="podium-header" onClick={() => handleToggle(rank)}>
                      <span className="podium-medal" style={{ fontSize: '1.1rem', opacity: 0.7 }}>#{rank + 1}</span>
                      <div className="podium-info">
                        <span className="user-name">{r.name}</span>
                        <span className="user-myteam">
                          <img src={TEAMS[r.myTeam].logo} alt={TEAMS[r.myTeam].name} className="team-logo-xs" /> {TEAMS[r.myTeam].name} 팬
                        </span>
                      </div>
                      <div className="podium-score">
                        <span className="score-num" style={{ fontSize: '1.4rem' }}>{r.total}</span>
                        <span className="score-label">점</span>
                      </div>
                      <span className={`chevron ${openIdx === rank ? 'up' : ''}`}>›</span>
                    </button>
                    {openIdx === rank && (
                      <div className="podium-detail">
                        <div className="prediction-list">
                          {r.detail.map((d) => (
                            <div key={d.teamId} className={`prediction-item ${d.exactMatch ? 'exact' : d.inTop5 ? 'entry' : 'miss'}`}>
                              <span className="pred-rank">{d.predictedRank}위 예측</span>
                              <span className="pred-team"><img src={TEAMS[d.teamId].logo} alt={TEAMS[d.teamId].name} className="team-logo-xs" /> {TEAMS[d.teamId].name}</span>
                              <span className="pred-result">{d.exactMatch ? '✅ +2' : d.inTop5 ? '🟡 +1' : '❌ 0'}</span>
                            </div>
                          ))}
                        </div>
                        <div className="score-breakdown">
                          <span>가을야구 진입 <b>{r.entryScore}</b>점</span>
                          <span>순위적중 <b>{r.exactScore}</b>점</span>
                          <span>팬심보너스 <b>{r.fanBonus}</b>점</span>
                          <span className="total-label">합계 <b>{r.total}</b>점</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <button className="show-more-btn" onClick={() => setShowMore(!showMore)}>
                {showMore ? '접기 ▲' : '더보기 ▼'}
              </button>
            </>
          )}
        </section>

        )}

        {/* 현황판 */}
        <section className="section-card">
          <h2 className="section-title">📊 가을야구 예측 현황판</h2>
          <div className="pick-grid">
            {Object.entries(teamPickCount)
              .sort((a, b) => b[1] - a[1])
              .map(([teamId, count]) => {
                const pct = users?.length ? Math.round((count / users.length) * 100) : 0;
                const tid = parseInt(teamId, 10);
                return (
                  <div key={teamId} className={`pick-cell ${pct >= 50 ? 'top5' : ''}`}>
                    <img src={TEAMS[tid].logo} alt={TEAMS[tid].name} className="team-logo-sm" />
                    <span className="pick-cell-name">{TEAMS[tid].name}</span>
                    <span className="pick-pct">{pct}%</span>
                  </div>
                );
              })}
          </div>
        </section>

        {/* 실제 순위표 (개막 전에는 숨김) */}
        {!preseason && (
        <section className="section-card">
          <h2 className="section-title">🏆 실제 순위표</h2>

          {/* 다음 경기 대진 legend */}
          {nextGames?.length > 0 && (
            <div className="today-games-legend">
              <div className="today-games-label-group">
                <span className="today-games-label">{(() => {
                  const today = new Date().toLocaleDateString('sv-SE');
                  if (!nextGameDate || nextGameDate === today) return '오늘 경기';
                  const d = new Date(nextGameDate);
                  return `${d.getMonth() + 1}/${d.getDate()} 경기`;
                })()}</span>
                <span className="today-games-sublabel">상대전적</span>
              </div>
              {nextGames.slice(0, 5).map((game, idx) => {
                const teamA = game[0];
                const teamB = game[1];
                const h2h   = game[2] ?? null;
                const color = BRACKET_COLORS[idx % BRACKET_COLORS.length];
                const parts = h2h ? h2h.split(':') : null;
                const formatted = parts
                  ? (parts.length === 3 ? `${parts[0]}:${parts[1]}(${parts[2]})` : h2h)
                  : null;
                return (
                  <div key={idx} className="today-game-item">
                    <span className="today-game-badge" style={{ borderColor: color, color }}>
                      {TEAMS[teamA]?.name} vs {TEAMS[teamB]?.name}
                    </span>
                    {formatted && <span className="today-game-h2h">{formatted}</span>}
                  </div>
                );
              })}
            </div>
          )}

          <div className={`rank-table-wrapper${nextGames?.length > 0 ? ' has-brackets' : ''}`} ref={rankWrapperRef}>
            {/* 브래킷 SVG overlay */}
            {svgBrackets.length > 0 && (
              <svg
                className="bracket-svg"
                width={SVG_W}
                height={1}
                style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
              >
                {svgBrackets.map(({ yA, yB, idx }) => {
                  const color = BRACKET_COLORS[idx % BRACKET_COLORS.length];
                  const xR = SVG_W; // 모든 가로선이 표 왼쪽 경계까지 동일하게
                  const xL = xR - 4 - (idx + 1) * (B_W + B_GAP);
                  return (
                    <path
                      key={idx}
                      d={`M${xR},${yA} L${xL},${yA} L${xL},${yB} L${xR},${yB}`}
                      fill="none"
                      stroke={color}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </svg>
            )}

            <div className="rank-table">
              {(() => {
                const rankNumbers = rankStats ? computeRankNumbers(rankStats) : null;
                const leaderStats = rankStats?.[0] ?? null;
                return actualRank.map((teamId, idx) => {
                  const stats = rankStats?.[idx] ?? null;
                  const rankNum = rankNumbers ? rankNumbers[idx] : idx + 1;
                  const isTied = rankNumbers ? rankNumbers.filter(n => n === rankNum).length > 1 : false;
                  const gb = (idx === 0 || !stats || !leaderStats)
                    ? null
                    : ((leaderStats.w - stats.w) + (stats.l - leaderStats.l)) / 2;
                  return (
                    <div
                      key={teamId}
                      ref={(el) => { rowRefs.current[idx] = el; }}
                      className={`rank-row ${idx < 5 ? 'top5' : ''} ${idx === 0 ? 'first-place' : ''}`}
                    >
                      <span className="rank-num">{isTied ? `공동${rankNum}위` : `${rankNum}위`}</span>
                      <img src={TEAMS[teamId].logo} alt={TEAMS[teamId].name} className="team-logo-sm" />
                      <div className="rank-name-gb">
                        <span className="rank-name">{TEAMS[teamId].name}</span>
                        {leaderStats && (
                          <span className="rank-gb">
                            {idx === 0 ? '-' : gb % 1 === 0 ? `${gb}.0` : `${gb}`}
                          </span>
                        )}
                      </div>
                      {stats && (
                        <span className="rank-stats">
                          <span className="stat-w">{stats.w}승</span>
                          {stats.d > 0 && <span className="stat-d">{stats.d}무</span>}
                          <span className="stat-l">{stats.l}패</span>
                        </span>
                      )}
                      {idx < 5 && <span className="top5-badge">가을야구</span>}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </section>

        )}

        {/* 채점 기준 */}
        <section className="section-card rules-card">
          <h2 className="section-title">📌 채점 기준</h2>
          <ul className="rules-list">
            <li>예측한 팀이 실제 가을야구(1~5위) 안에 있으면 <b>+1점</b> (최대 5점)</li>
            <li>가을야구 팀의 순위까지 정확히 일치하면 <b>추가 +1점</b> (최대 5점)</li>
            <li>응원팀이 실제 1위라면 <b>팬심 보너스 +1점</b></li>
            <li style={{ marginTop: '8px', opacity: 0.7 }}>
              <b>동률 타이브레이커</b>:<br/>
              1위 순위 적중 → 1위 가을야구 진입<br/>
              → 2위 순위 적중 → 2위 진입 → …<br/>
              모두 동률이면 <b>제출/수정 시간이 이른 순</b>
            </li>
          </ul>
        </section>

      </div>
    </div>
  );
}

// /kbo-predict/result?season=2026 (season 없으면 최신 시즌)
export default function KboPredict() {
  const [season, setSeason] = useSeason();
  return <KboPredictBoard key={season} season={season} onSeasonChange={setSeason} />;
}
