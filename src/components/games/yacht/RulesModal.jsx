/**
 * 요트다이스 - 규칙 안내 모달
 * props: { onClose }
 */
import { SECTIONS } from './rulesData';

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
