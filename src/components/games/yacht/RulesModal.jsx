/**
 * 요트다이스 - 규칙 안내 모달
 * props: { onClose }
 */
const SECTIONS = [
  {
    title: '진행',
    items: [
      ['🎲', '굴리기', '내 차례에 주사위 5개를 최대 3번까지 굴림'],
      ['🔒', '고정', '굴린 뒤 남길 주사위를 눌러 고정. 고정한 주사위는 다시 굴리지 않음'],
      ['✍️', '기록', '매 차례 점수판의 빈칸 하나에 반드시 기록 (0점도 가능)'],
      ['🔁', '라운드', '12칸을 모두 채우면(12라운드) 게임 종료'],
    ],
  },
  {
    title: '상단 (1~6)',
    items: [
      ['1️⃣', '1 ~ 6', '해당 눈이 나온 주사위의 합'],
      ['🎁', '보너스', '1~6 합계가 63점 이상이면 +35점'],
    ],
  },
  {
    title: '하단 (족보)',
    items: [
      ['➕', '초이스', '주사위 5개의 합'],
      ['4️⃣', '포카드', '같은 눈 4개 이상이면 5개 합'],
      ['🏠', '풀하우스', '같은 눈 3개 + 2개이면 5개 합 (5개 모두 같으면 0점)'],
      ['📏', '스몰 스트레이트', '연속된 숫자 4개 (예: 1-2-3-4) → 15점'],
      ['📐', '라지 스트레이트', '연속된 숫자 5개 (예: 2-3-4-5-6) → 30점'],
      ['⛵', '요트', '5개 모두 같은 눈 → 50점'],
    ],
  },
  {
    title: '승패',
    items: [
      ['🏆', '승리', '총점(보너스 포함)이 가장 높은 사람'],
      ['🤝', '동점', '최고 점수가 같으면 공동 우승'],
    ],
  },
];

export default function RulesModal({ onClose }) {
  return (
    <div className="yd-modal-overlay" onClick={onClose}>
      <div className="yd-modal yd-rules" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="요트다이스 규칙">
        <div className="yd-rules-header">
          <span>📖 게임 방법 — 요트다이스</span>
          <button className="yd-icon-btn" onClick={onClose} aria-label="닫기">✕</button>
        </div>
        <div className="yd-rules-body">
          {SECTIONS.map((sec) => (
            <div key={sec.title} className="yd-rules-section">
              <div className="yd-rules-section-title">{sec.title}</div>
              {sec.items.map(([icon, title, desc]) => (
                <div key={title} className="yd-rule-item">
                  <span className="yd-rule-icon">{icon}</span>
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
