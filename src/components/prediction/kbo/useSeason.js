import { useSearchParams } from 'react-router-dom';
import { latestSeason, parseSeason } from '../../../utils/prediction/kboSeason';

// 주소의 ?season= 을 읽고 바꾼다. 최신 시즌이면 주소에서 뺀다
export function useSeason() {
  const [searchParams, setSearchParams] = useSearchParams();
  const season = parseSeason(searchParams.get('season'));
  const setSeason = (next) => {
    setSearchParams(next === latestSeason() ? {} : { season: String(next) }, { replace: true });
  };
  return [season, setSeason];
}
