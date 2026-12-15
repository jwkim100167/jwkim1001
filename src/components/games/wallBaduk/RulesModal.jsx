/**
 * WallBaduk - 규칙 안내 모달
 * props: { mode, onClose } — mode: 2 | 3
 */
import { SECTIONS } from './rulesData';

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
