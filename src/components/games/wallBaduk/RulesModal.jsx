/**
 * WallBaduk - 규칙 안내 모달
 * props: { mode, onClose } — mode: 2 | 3
 */
const MOVE_ITEMS = [
  ['⬛', '사각 말', '상하좌우 한 방향으로 1~2칸 직진'],
  ['⚪', '원형 말', '상하좌우 1칸, 원하면 좌/우로 꺾어 1칸 더 (ㄱ자)'],
  ['🚫', '제한', '벽은 통과 불가, 다른 말이 있는 칸은 지나가거나 멈출 수 없음'],
  ['⏸', '제자리', '내 말이 모두 움직일 수 없을 때만 허용'],
];

const WALL_ITEMS = [
  ['🧱', '필수', '방금 움직인 말의 상하좌우 면 중 한 곳에 반드시 벽을 세움'],
  ['🚫', '제한', '이미 벽이 있는 면이나 판 가장자리에는 세울 수 없음'],
  ['⏰', '시간 초과', '90초를 넘기면 임의의 면에 벽이 자동으로 세워짐'],
];

const SECTIONS = {
  2: [
    {
      title: '준비',
      items: [
        ['🧱', '보드', '7×7 격자판, 흑/백 각각 사각 말 2개 + 원형 말 2개'],
        ['⚪', '원형 말', '시작 위치가 정해져 있음 (게임 시작 시 자동 배치)'],
      ],
    },
    {
      title: '배치 단계',
      items: [
        ['📍', '사각 말', '흑 → 백 → 백 → 흑 순서로 빈 칸에 사각 말을 하나씩 놓음'],
        ['✅', '완료', '사각 말 4개가 모두 놓이면 흑부터 게임 시작'],
      ],
    },
    { title: '내 차례 (90초) — ① 이동', items: MOVE_ITEMS },
    { title: '내 차례 (90초) — ② 벽 설치', items: WALL_ITEMS },
    {
      title: '종료 조건',
      items: [
        ['🏁', '분리 완료', '흑/백 말이 벽으로 완전히 다른 영역으로 나뉘면 즉시 종료'],
        ['📊', '점수', '내 말들이 속한 영역의 칸 수 합계'],
        ['🏆', '승리', '점수가 높은 쪽 승리. 동점이면 가장 넓은 영역끼리 비교'],
        ['🚪', '이탈', '게임 중 누군가 나가면 그 즉시 게임 종료 (승패 없음)'],
      ],
    },
  ],
  3: [
    {
      title: '준비',
      items: [
        ['🧱', '보드', '7×7 격자판, 빨/초/파 각각 사각 말 1개 + 원형 말 1개'],
        ['👑', '선 플레이어', '방장이 대기실에서 지정. 이후 빨 → 초 → 파 순서로 돌아감'],
      ],
    },
    {
      title: '배치 단계',
      items: [
        ['📍', '순서', '선부터 한 바퀴, 두 번째 말은 역순 (예: 빨 → 초 → 파 → 파 → 초 → 빨)'],
        ['🔀', '선택', '놓을 때마다 사각/원형 중 원하는 말을 골라 빈 칸에 놓음'],
      ],
    },
    {
      title: '내 차례 (90초) — ① 이동',
      items: [
        ...MOVE_ITEMS,
        ['💥', '벽 부수기', '게임 중 1회, 이동 경로의 벽 하나를 부수고 지나갈 수 있음 (빨간 칸)'],
      ],
    },
    { title: '내 차례 (90초) — ② 벽 설치', items: WALL_ITEMS },
    {
      title: '종료 조건',
      items: [
        ['🏁', '분리 완료', '세 명의 말이 서로 모두 다른 영역으로 나뉘면 즉시 종료 (벽 부수기를 안 썼어도)'],
        ['📊', '점수', '내 말들이 속한 영역의 칸 수 합계'],
        ['🏆', '순위', '점수 순으로 순위 결정. 동점이면 가장 넓은 영역끼리 비교'],
        ['🚪', '이탈', '게임 중 누군가 나가면 그 즉시 게임 종료 (순위 없음)'],
      ],
    },
  ],
};

export default function RulesModal({ mode = 2, onClose }) {
  const sections = SECTIONS[mode] ?? SECTIONS[2];

  return (
    <div className="wb-modal-overlay" onClick={onClose}>
      <div className="wb-rules-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wb-rules-header">
          <span>📖 게임 방법 — 벽바둑({mode}인)</span>
          <button className="wb-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="wb-rules-body">
          {sections.map((sec) => (
            <div key={sec.title} className="wb-rules-section">
              <div className="wb-rules-section-title">{sec.title}</div>
              {sec.items.map(([icon, title, desc]) => (
                <div key={title} className="wb-rule-item">
                  <span className="wb-rule-icon">{icon}</span>
                  <span><b>{title}</b> — {desc}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
