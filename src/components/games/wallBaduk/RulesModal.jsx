/**
 * WallBaduk - 규칙 안내 모달
 * props: { onClose }
 */
export default function RulesModal({ onClose }) {
  const sections = [
    {
      title: '준비',
      items: [
        ['🧱', '보드', '7×7 격자판, 흑/백 각 4개의 말'],
        ['⚫', '흑 선공', '흑이 먼저 말을 배치하고, 번갈아가며 각 4개씩 배치'],
      ],
    },
    {
      title: '배치 단계',
      items: [
        ['📍', '배치', '흑 → 백 순으로 번갈아가며 빈 칸에 말을 놓음 (각 4개)'],
        ['✅', '완료', '양쪽 모두 4개 배치 완료 시 게임 단계로 전환'],
      ],
    },
    {
      title: '게임 단계 — 이동',
      items: [
        ['🎯', '선택', '자신의 말을 클릭하여 선택'],
        ['👟', '이동', '0~2칸 이동 가능, 꺾기(L자)도 허용'],
        ['🚫', '제한', '벽 또는 다른 말이 있는 경로/목적지는 이동 불가'],
        ['⏸', '제자리', '이동 없이 그 자리에 머무를 수 있음'],
      ],
    },
    {
      title: '게임 단계 — 벽 액션',
      items: [
        ['🧱', '벽 설치', '셀 경계(오른쪽/아래쪽 선)를 클릭하여 벽 설치'],
        ['💥', '벽 부수기', '이미 있는 벽을 제거 (게임당 각 1회)'],
        ['⏭', '패스', '벽 액션을 하지 않고 턴 종료'],
      ],
    },
    {
      title: '종료 조건',
      items: [
        ['🏁', '분리 완료', '흑/백 말이 완전히 다른 구역으로 분리되면 게임 종료'],
        ['📊', '점수', '자신의 말이 속한 구역의 총 칸 수'],
        ['🏆', '승리', '더 넓은 구역을 차지한 플레이어 승리. 동점 시 최대 단일 구역 비교'],
      ],
    },
  ];

  return (
    <div className="wb-modal-overlay" onClick={onClose}>
      <div className="wb-rules-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wb-rules-header">
          <span>📖 게임 방법</span>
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
