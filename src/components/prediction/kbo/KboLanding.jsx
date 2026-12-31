import React from 'react';
import { useNavigate } from 'react-router-dom';
import { isSeasonClosed, seasonQuery } from '../../../utils/prediction/kboSeason';
import { useSeason } from './useSeason';
import SeasonTabs from './SeasonTabs';
import './KboLanding.css';
import './SeasonTabs.css';

export default function KboLanding() {
  const navigate = useNavigate();
  const [season, setSeason] = useSeason();
  const closed = isSeasonClosed(season);
  const q = seasonQuery(season);

  return (
    <div className="kbo-landing-page">
      <div className="kbo-landing-container">
        <button className="landing-back-btn" onClick={() => navigate('/')}>← 홈</button>

        <div className="landing-header">
          <div className="landing-icon">⚾</div>
          <h1>{season} KBO 순위 예측</h1>
          <SeasonTabs value={season} onChange={setSeason} />
        </div>

        {closed ? (
          <>
            <p className="landing-question">{season} 시즌 예측은 마감됐어요.</p>
            <div className="landing-choices">
              <button className="choice-card choice-yes" onClick={() => navigate(`/kbo-predict/result${q}`)}>
                <span className="choice-emoji">🏆</span>
                <span className="choice-title">결과 보기</span>
                <span className="choice-desc">{season} 점수판 확인하기</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="landing-question">예측에 참여하셨나요?</p>

            <div className="landing-choices">
              <button className="choice-card choice-no" onClick={() => navigate(`/kbo-predict/form${q}`)}>
                <span className="choice-emoji">✏️</span>
                <span className="choice-title">아직 안 했어요</span>
                <span className="choice-desc">지금 예측하러 가기</span>
              </button>

              <button className="choice-card choice-yes" onClick={() => navigate(`/kbo-predict/result${q}`)}>
                <span className="choice-emoji">🏆</span>
                <span className="choice-title">예측했어요</span>
                <span className="choice-desc">내 점수 확인하기</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
