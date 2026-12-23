// ─────────────────────────────────────────────────────────────────
// 취향 알기 (Taste Match) — 33문항
// 기준: 양쪽이 50:50으로 팽팽하게 갈릴 만한 질문들
// jw_answer: '1' = 왼쪽, '2' = 오른쪽
// ─────────────────────────────────────────────────────────────────

export const questions = [
  // ── 콘텐츠·미디어 (1~5) ───────────────────────────────────────
  {
    id: 1, category: 'content', is_active: true,
    emoji_a: '📺', text_a: '넷플릭스·드라마 정주행',
    emoji_b: '📱', text_b: '유튜브·릴스 랜덤 보기',
    jw_answer: '2',
  },
  {
    id: 2, category: 'content', is_active: true,
    emoji_a: '🏠', text_a: '영화: 혼자 집에서',
    emoji_b: '🎬', text_b: '누군가와 영화관에서',
    jw_answer: '1',
  },
  {
    id: 3, category: 'content', is_active: true,
    emoji_a: '❤️', text_a: '로맨스·멜로',
    emoji_b: '🔫', text_b: '액션·스릴러·범죄',
    jw_answer: '2',
  },
  {
    id: 4, category: 'content', is_active: true,
    emoji_a: '🔁', text_a: '봤던 거 또 보기',
    emoji_b: '🆕', text_b: '새로운 거 계속 찾기',
    jw_answer: '2',
  },
  {
    id: 5, category: 'content', is_active: true,
    emoji_a: '🇰🇷', text_a: '한국 콘텐츠',
    emoji_b: '🌍', text_b: '해외 콘텐츠 (미드·영드·일드)',
    jw_answer: '1',
  },

  // ── 감각·취향 (6~11) ───────────────────────────────────────────
  {
    id: 6, category: 'sensory', is_active: true,
    emoji_a: '🍰', text_a: '달달한 것',
    emoji_b: '🌶️', text_b: '매운 것',
    jw_answer: '1',
  },
  {
    id: 7, category: 'sensory', is_active: true,
    emoji_a: '🍜', text_a: '국물 요리',
    emoji_b: '🍳', text_b: '볶음·구이',
    jw_answer: '1',
  },
  {
    id: 8, category: 'sensory', is_active: true,
    emoji_a: '☕', text_a: '아메리카노',
    emoji_b: '🍫', text_b: '라떼·달달한 커피',
    jw_answer: '1',
  },
  {
    id: 9, category: 'sensory', is_active: true,
    emoji_a: '🥩', text_a: '고기',
    emoji_b: '🐟', text_b: '해산물',
    jw_answer: '1',
  },
  {
    id: 10, category: 'sensory', is_active: true,
    emoji_a: '🌸', text_a: '플로럴·달콤한 향 (향수·디퓨저)',
    emoji_b: '🌳', text_b: '우디·머스크 향 (향수·디퓨저)',
    jw_answer: '2',
  },
  {
    id: 11, category: 'sensory', is_active: true,
    emoji_a: '🍗', text_a: '치킨에 맥주',
    emoji_b: '🥩', text_b: '삼겹살에 소주',
    jw_answer: '2',
  },

  // ── 공간·사물 (12~16) ─────────────────────────────────────────
  {
    id: 12, category: 'space', is_active: true,
    emoji_a: '🖤', text_a: '미니멀·심플 패션',
    emoji_b: '🎨', text_b: '포인트·레이어드 스타일',
    jw_answer: '1',
  },
  {
    id: 13, category: 'space', is_active: true,
    emoji_a: '🪵', text_a: '깔끔한 모던 인테리어',
    emoji_b: '🕯️', text_b: '빈티지·감성 인테리어',
    jw_answer: '1',
  },
  {
    id: 14, category: 'space', is_active: true,
    emoji_a: '📱', text_a: '아이폰',
    emoji_b: '🤖', text_b: '갤럭시',
    jw_answer: '1',
  },
  {
    id: 15, category: 'space', is_active: true,
    emoji_a: '🏠', text_a: '집밥·직접 요리',
    emoji_b: '🛵', text_b: '배달·외식',
    jw_answer: '1',
  },
  {
    id: 16, category: 'space', is_active: true,
    emoji_a: '🛒', text_a: '직접 보고 사기',
    emoji_b: '📦', text_b: '온라인으로 편하게',
    jw_answer: '1',
  },

  // ── 활동·여행 (17~22) ─────────────────────────────────────────
  {
    id: 17, category: 'activity', is_active: true,
    emoji_a: '📸', text_a: '여행: 유명 관광지·인스타 스팟',
    emoji_b: '🗺️', text_b: '로컬 골목·숨겨진 곳 탐방',
    jw_answer: '1',
  },
  {
    id: 18, category: 'activity', is_active: true,
    emoji_a: '📋', text_a: '여행 일정 꽉 채우기',
    emoji_b: '🎲', text_b: '숙소만 잡고 즉흥으로',
    jw_answer: '2',
  },
  {
    id: 19, category: 'activity', is_active: true,
    emoji_a: '📲', text_a: 'SNS: 자주 올리는 편',
    emoji_b: '👁️', text_b: '보기만 하는 편',
    jw_answer: '2',
  },
  {
    id: 20, category: 'activity', is_active: true,
    emoji_a: '🏋️', text_a: '헬스·런닝 (혼자 하는 운동)',
    emoji_b: '🧘', text_b: '필라테스·클라이밍·클래스',
    jw_answer: '1',
  },
  {
    id: 21, category: 'activity', is_active: true,
    emoji_a: '🆕', text_a: '새로운 맛집 탐방',
    emoji_b: '🏠', text_b: '검증된 단골집만',
    jw_answer: '2',
  },
  {
    id: 22, category: 'activity', is_active: true,
    emoji_a: '✈️', text_a: '해외여행',
    emoji_b: '🇰🇷', text_b: '국내여행',
    jw_answer: '1',
  },

  // ── 사람·관계 (23~27) ─────────────────────────────────────────
  {
    id: 23, category: 'relation', is_active: true,
    emoji_a: '💬', text_a: '카카오톡 문자',
    emoji_b: '📞', text_b: '전화 통화',
    jw_answer: '1',
  },
  {
    id: 24, category: 'relation', is_active: true,
    emoji_a: '👥', text_a: '친구 많이 (넓게)',
    emoji_b: '💞', text_b: '소수 깊게',
    jw_answer: '1',
  },
  {
    id: 25, category: 'relation', is_active: true,
    emoji_a: '📅', text_a: '약속: 최소 일주일 전에 잡기',
    emoji_b: '🌀', text_b: '전날·당일에 즉흥으로',
    jw_answer: '2',
  },
  {
    id: 26, category: 'relation', is_active: true,
    emoji_a: '😂', text_a: '웃긴 밈·드립 공유',
    emoji_b: '💌', text_b: '진심 담은 긴 메시지',
    jw_answer: '1',
  },
  {
    id: 27, category: 'relation', is_active: true,
    emoji_a: '🎁', text_a: '선물: 원하는 거 딱 맞게',
    emoji_b: '🎉', text_b: '서프라이즈 깜짝 선물',
    jw_answer: '2',
  },

  // ── 가치·성향 (28~33) ─────────────────────────────────────────
  {
    id: 28, category: 'value', is_active: true,
    emoji_a: '🏠', text_a: '집순이·홈파티',
    emoji_b: '🌆', text_b: '밖순이·활동적',
    jw_answer: '1',
  },
  {
    id: 29, category: 'value', is_active: true,
    emoji_a: '🌙', text_a: '저녁형·야행성',
    emoji_b: '🌅', text_b: '아침형·조기 기상',
    jw_answer: '2',
  },
  {
    id: 30, category: 'value', is_active: true,
    emoji_a: '🍽️', text_a: '맛있는 거 먹기에 돈 쓰기',
    emoji_b: '🛍️', text_b: '갖고 싶은 거 사기에 돈 쓰기',
    jw_answer: '2',
  },
  {
    id: 31, category: 'value', is_active: true,
    emoji_a: '😤', text_a: '스트레스: 혼자 조용히',
    emoji_b: '🗣️', text_b: '친구와 수다·공유',
    jw_answer: '2',
  },
  {
    id: 32, category: 'value', is_active: true,
    emoji_a: '⏳', text_a: '결정할 때 오래 고민',
    emoji_b: '⚡', text_b: '빠르게 결정',
    jw_answer: '1',
  },
  {
    id: 33, category: 'value', is_active: true,
    emoji_a: '☕', text_a: '분위기 좋은 감성 카페',
    emoji_b: '🏪', text_b: '편의점·단골 동네 가게',
    jw_answer: '1',
  },
];

// 카테고리별 메타 (라벨 + 질문 id 목록 + A/B 태그)
export const CATEGORY_META = {
  content:  {
    label: '콘텐츠',    ids: [1, 2, 3, 4, 5],
    A: '🎬 감성 드라마러',         B: '📱 콘텐츠 탐험가',
  },
  sensory:  {
    label: '감각·취향', ids: [6, 7, 8, 9, 10, 11],
    A: '🍰 달콤·깔끔 추구파',      B: '🌶️ 자극·개성 추구파',
  },
  space:    {
    label: '공간·사물', ids: [12, 13, 14, 15, 16],
    A: '🖤 미니멀 실용주의자',      B: '🎨 감성 큐레이터',
  },
  activity: {
    label: '활동·여행', ids: [17, 18, 19, 20, 21, 22],
    A: '📸 트렌드 세터',            B: '🗺️ 나만의 루틴파',
  },
  relation: {
    label: '사람·관계', ids: [23, 24, 25, 26, 27],
    A: '💬 적극적 연결형',          B: '💌 깊은 감성 연결형',
  },
  value:    {
    label: '가치·성향', ids: [28, 29, 30, 31, 32, 33],
    A: '🏠 감성 집순이',            B: '🌆 실용적 액티브파',
  },
};

// 페르소나: Q28(집/밖) × Q12(미니멀/감성) × Q32(신중/즉흥)
export const PERSONA_MAP = {
  '집+미니멀+신중': { name: '📚 나만의 세계',          desc: '심플한 공간에서 자신만의 루틴을 고집하는 사람' },
  '집+미니멀+즉흥': { name: '🔭 은둔 탐험가',          desc: '조용히 새로운 것을 찾아다니는 독자적인 사람' },
  '집+감성+신중':   { name: '🕯️ 감성 수집가',         desc: '세심하게 아름다운 것들을 모으며 사는 사람' },
  '집+감성+즉흥':   { name: '🌿 자유로운 감성러',       desc: '즉흥적으로 감성을 따르는 낭만적인 집순이' },
  '밖+미니멀+신중': { name: '⚡ 실용적 소셜라이저',    desc: '계획적이고 효율적으로 세상과 어울리는 사람' },
  '밖+미니멀+즉흥': { name: '🚀 도시 개척자',          desc: '심플하게 무장하고 즉흥적으로 세상을 누비는 사람' },
  '밖+감성+신중':   { name: '🎉 소셜 감성러',          desc: '세심하게 감성적인 관계와 순간들을 만드는 사람' },
  '밖+감성+즉흥':   { name: '🌟 에너지 넘치는 탐험가', desc: '어디서든 에너지를 발산하며 새로움을 만드는 사람' },
};
