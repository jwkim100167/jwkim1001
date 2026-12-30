import React from 'react';
import './YearTabs.css';

// 만다라트 연도 선택 칩 (내 만다라트, 남의 만다라트, 그룹, 소셜 공용)
const YearTabs = ({ years, value, onChange }) => (
  <div className="year-tabs" role="tablist" aria-label="만다라트 연도">
    {years.map(y => (
      <button
        key={y}
        role="tab"
        aria-selected={y === value}
        className={`year-tab${y === value ? ' active' : ''}`}
        onClick={() => y !== value && onChange(y)}
      >{y}</button>
    ))}
  </div>
);

export default YearTabs;
