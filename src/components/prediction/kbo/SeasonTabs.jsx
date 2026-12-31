import React from 'react';
import { seasonOptions } from '../../../utils/prediction/kboSeason';
import './SeasonTabs.css';

// KBO 순위 예측 시즌 선택 칩 (시즌이 하나뿐이면 숨김)
export default function SeasonTabs({ value, onChange }) {
  const seasons = seasonOptions();
  if (seasons.length < 2) return null;
  return (
    <div className="kbo-season-tabs" role="tablist" aria-label="시즌">
      {seasons.map((s) => (
        <button
          key={s}
          role="tab"
          aria-selected={s === value}
          className={`kbo-season-tab${s === value ? ' active' : ''}`}
          onClick={() => s !== value && onChange(s)}
        >{s}</button>
      ))}
    </div>
  );
}
