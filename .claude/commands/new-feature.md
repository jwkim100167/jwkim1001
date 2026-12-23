# 새 클럽하우스 기능 구현

**기능명:** $ARGUMENTS

`/plan-feature $ARGUMENTS`로 기획서가 완료된 후 실행한다.
`docs/features/{feature}.md`를 읽어 스펙을 확인하고 아래 순서대로 4개의 에이전트를 순차 실행해서 구현을 완성한다.

---

## 프로젝트 맥락 (모든 에이전트 공통)

- React 19 + Vite SPA (`src/`), Supabase 백엔드, GitHub Pages 배포
- 클럽하우스 비게임 기능 패턴 참조:
  - 퀴즈·테스트형: `src/components/lifestyle/tasteMatch/TasteMatch.jsx`
  - 개인 기록형: `src/components/lifestyle/mandalart/Mandalart.jsx`
  - 추천형: `src/components/lifestyle/food/WhatToEat.jsx`
  - 서비스 레이어: `src/services/lifestyle/mandalartService.js`, `src/services/lifestyle/supabaseRestaurant.js`
  - 허브: `src/components/lifestyle/BonusHub.jsx`, `TasteHub.jsx`, `GatsaengHub.jsx`
  - 라우트: `src/App.jsx`
  - 서비스 토글: `src/services/core/supabaseAdmin.js` → `getServiceConfig()`
  - Admin 서비스 맵: `src/components/common/Admin.jsx` → `MASTER_SERVICE_MAP`
- UI 텍스트는 한국어, 모바일 친화적

---

## 에이전트 1 — 탐색 (가장 먼저 실행)

**역할:** `docs/features/{feature}.md` 기획서와 기존 유사 코드를 읽어 작업 범위를 파악한다.

다음을 수행한다:

1. `docs/features/{feature}.md` 파일을 읽어 스펙을 확인한다.

2. 기획서에 명시된 유사 기존 패턴 파일들을 읽는다:
   - 연동 대상 허브 파일 (BonusHub / TasteHub / GatsaengHub 중 해당)
   - 비슷한 서비스 파일 (로직·구조 패턴 참고)
   - `src/App.jsx` 라우트 목록 (기존 경로 충돌 여부 확인)
   - `src/components/common/Admin.jsx` → `MASTER_SERVICE_MAP` 현재 항목 확인

3. 다음을 출력한다:
   - 기획서 스펙 요약 (기능 유형, 허브 위치, 라우트, DB 필요 여부)
   - 재사용할 코드 경로와 함수명
   - 전체 작업 목록 (파일 단위)

---

## 에이전트 2 — DB & 서비스 (에이전트 1 완료 후)

**역할:** `docs/features/{feature}.md` 스펙을 바탕으로 Supabase SQL과 서비스 파일을 작성한다.

다음을 수행한다:

### DB가 필요한 경우 (기획서에 "DB 불필요"가 아닌 경우)
다음 내용을 포함한 SQL을 코드 블록으로 출력한다 (사용자가 Supabase 대시보드에서 직접 실행):
- `CREATE TABLE ...` (기획서 DDL 기반)
- `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`
- `serviceConfigTable` INSERT (기획서의 허브 위치와 라우트 경로 기반)

### 서비스 파일 작성
`src/services/lifestyle/{feature}Service.js` 작성:
- 기획서의 서비스 함수 목록을 모두 구현
- Supabase 쿼리 패턴은 기존 파일(`mandalartService.js` 등)을 참고
- 복잡한 순수 로직(계산, 필터링 등)은 `src/utils/lifestyle/{feature}Logic.js`로 분리

기존 파일을 반드시 먼저 읽고 패턴을 확인한 후 작성한다.

---

## 에이전트 3 — UI + 통합 (에이전트 2 완료 후)

**역할:** `docs/features/{feature}.md` 스펙을 바탕으로 컴포넌트, 라우트, 허브 연동을 구현한다.

다음 파일을 작성/수정한다:

1. `src/components/lifestyle/{feature}/{FeatureName}.jsx` — 메인 컴포넌트
   - 기획서의 화면 흐름도와 state 구조 그대로 구현
   - 비로그인 접근 처리 (필요 시 `useContext(AuthContext)` 활용)
   - 로딩·에러 상태 처리
2. `src/components/lifestyle/{feature}/{FeatureName}.css` — 스타일
3. `src/App.jsx` — 라우트 추가
4. 연동 허브 파일 — `HUB_SERVICES` 배열에 항목 추가 (기획서의 허브 연동 항목 참조)
5. `src/components/common/Admin.jsx` — `MASTER_SERVICE_MAP`에 항목 추가 (serviceConfigTable 사용 시)

기존 파일들을 반드시 먼저 읽고 패턴을 확인한 후 수정한다.

---

## 에이전트 4 — QA (에이전트 3 완료 후)

**역할:** 구현된 코드를 검토하고 수동 테스트 체크리스트를 출력한다.

다음을 수행한다:

### 코드 리뷰
- 에러 핸들링 누락 여부 (서비스 함수 try/catch, null 체크)
- 로딩 상태 처리 누락 여부 (Supabase 호출 중 UI)
- useEffect cleanup 누락 여부 (구독, 타이머 등)
- import 경로 누락 또는 오타
- 미사용 state·변수
- CSS 클래스명 불일치 (jsx ↔ css 파일)
- 모바일 CSS 대응 (최소 320px 너비 기준)
- 허브 연동 양방향 확인 (허브→기능 링크, 기능→뒤로가기)
- serviceConfigTable row의 id/parent가 App.jsx 라우트·허브 HUB_SERVICES id와 일치하는지

### 최종 체크리스트 출력
구현 완료 후 개발자가 직접 확인해야 할 항목:
- Supabase 대시보드에서 실행할 SQL (해당 시)
- `npm run dev` 후 수동으로 확인해야 할 화면 흐름 단계
- 비로그인 상태에서 접근 시 동작 확인
- 모바일 뷰(320px)에서 레이아웃 확인
