import React, { useEffect, useMemo, useState } from 'react';
import './LasVegasDice.css';

// 라스베가스 주사위 공용 컴포넌트 (한 기기 모드 · 온라인 모드)

const FACES = ['1', '2', '3', '4', '5', '6'];
// 주사위 눈 위치 (3×3 격자 칸 번호)
const PIPS = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

export function Die({ face, color, light, size = 'md', delay, className = '' }) {
  return (
    <span
      className={`lvl-die lvl-die-${size}${light ? ' lvl-die-light' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--pc': color, '--d': delay }}
      role="img"
      aria-label={`주사위 ${face}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[face]?.includes(i) ? 'on' : ''} />
      ))}
    </span>
  );
}

const ROLL_MS = 1000; // 데굴데굴 구르는 시간
const LAND_MS = 900; // 멈춘 눈을 낱개로 보여 주는 시간
const TICK_MS = 85; // 구르는 동안 눈이 바뀌는 간격

// 굴린 결과를 낱개 주사위 목록으로 펼친다 (rollKey 기준으로 섞어 매번 같은 순서)
function spreadDice(results = {}, neutral = {}, seedText = '') {
  const list = [];
  FACES.forEach((f) => {
    for (let i = 0; i < (results[f] ?? 0); i++) list.push({ face: f, light: false });
    for (let i = 0; i < (neutral[f] ?? 0); i++) list.push({ face: f, light: true });
  });
  let seed = 7;
  for (const ch of String(seedText)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * 굴리는 연출을 보여 주고, 끝나면 children(결과 선택 화면)을 보여 준다.
 * animateOnMount: 처음 나타날 때 연출할지 (방금 굴렸으면 true, 새로고침·재입장으로 복원된 결과면 false)
 * 이후 rollKey가 바뀌면 다시 연출한다.
 * 판(트레이)을 누르면 연출을 건너뛴다.
 */
const UNSEEN = Symbol('unseen');

// 동작 줄이기 설정이면 연출 없이 바로 결과
const prefersReducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function RollReveal({ rollKey, results, neutral, color, animateOnMount = false, children }) {
  const [seenKey, setSeenKey] = useState(animateOnMount ? UNSEEN : rollKey);
  const [stage, setStage] = useState('done'); // rolling → landed → done
  const [, setTick] = useState(0);

  const dice = useMemo(() => spreadDice(results, neutral, rollKey), [results, neutral, rollKey]);

  // 새 결과가 오면 연출 시작 (렌더 중 상태 조정 — StrictMode에서 effect가 두 번 돌아도 안전)
  if (rollKey !== seenKey) {
    setSeenKey(rollKey);
    setStage(rollKey == null || dice.length === 0 || prefersReducedMotion() ? 'done' : 'rolling');
  }

  // 단계별 타이머: 구르기 → 멈춤 → 눈별 묶음
  useEffect(() => {
    if (stage === 'rolling') {
      const tick = setInterval(() => setTick((n) => n + 1), TICK_MS); // 구르는 동안 눈을 계속 바꿔 그림
      const t = setTimeout(() => setStage('landed'), ROLL_MS);
      return () => { clearInterval(tick); clearTimeout(t); };
    }
    if (stage === 'landed') {
      const t = setTimeout(() => setStage('done'), LAND_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [stage]);

  if (stage === 'done') return children;

  const skip = () => setStage('done');

  return (
    <div
      className={`lvd-tray lvd-${stage}`}
      onClick={skip}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && skip()}
      aria-label="주사위를 굴리는 중 (누르면 건너뛰기)"
    >
      <div className="lvd-dice">
        {dice.map((d, i) => (
          <Die
            key={i}
            face={stage === 'rolling' ? FACES[Math.floor(Math.random() * 6)] : d.face}
            color={color}
            light={d.light}
            className="lvd-die"
            delay={`${(i % 8) * 45}ms`}
          />
        ))}
      </div>
      <div className="lvd-caption">
        {stage === 'rolling' ? '데굴데굴…' : `${dice.length}개 굴림 — 눈별로 모으는 중`}
        <small>누르면 건너뛰기</small>
      </div>
    </div>
  );
}

// 같은 눈끼리 모은 주사위 묶음 (눈 · 개수 표시)
export function DiceGroup({ face, own = 0, white = 0, color, size = 'sm', baseDelay = 0 }) {
  return (
    <>
      <span className="lvd-group-dice">
        {Array.from({ length: own }, (_, i) => (
          <Die key={`o${i}`} face={face} color={color} size={size} className="lvd-settle" delay={`${baseDelay + i * 50}ms`} />
        ))}
        {Array.from({ length: white }, (_, i) => (
          <Die key={`n${i}`} face={face} light size={size} className="lvd-settle" delay={`${baseDelay + (own + i) * 50}ms`} />
        ))}
      </span>
      <span className="lvd-group-count">
        <b>{face}</b>
        <span>
          × {own + white}개{white > 0 && <em> (흰 {white})</em>}
        </span>
      </span>
    </>
  );
}
