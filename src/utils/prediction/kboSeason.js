// KBO 순위 예측 시즌 (순수 함수)

export const FIRST_SEASON = 2026;

// 지금 예측을 받는 시즌: 올해, 12월부터는 다음 시즌
export function latestSeason(now = new Date()) {
  return now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
}

// ?season= 값 → 시즌 (없거나 범위 밖이면 최신 시즌)
export function parseSeason(raw, now = new Date()) {
  const s = Number(raw);
  return Number.isInteger(s) && s >= FIRST_SEASON && s <= latestSeason(now) ? s : latestSeason(now);
}

// 시즌 탭: FIRST_SEASON ~ 최신 시즌
export function seasonOptions(now = new Date()) {
  const list = [];
  for (let s = FIRST_SEASON; s <= latestSeason(now); s++) list.push(s);
  return list;
}

// 지난 시즌은 예측·수정 마감
export function isSeasonClosed(season, now = new Date()) {
  return season < latestSeason(now);
}

// 다른 KBO 화면으로 갈 때 붙이는 주소 꼬리 (최신 시즌이면 생략)
export function seasonQuery(season, now = new Date()) {
  return season === latestSeason(now) ? '' : `?season=${season}`;
}
