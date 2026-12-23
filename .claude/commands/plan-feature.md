# 새 클럽하우스 기능 기획

**기능명:** $ARGUMENTS

기능 요건을 분석하고 구현 스펙을 설계한 뒤 `docs/features/{feature}.md`를 생성한다.
이 커맨드가 완료된 후 `/new-feature $ARGUMENTS`으로 구현을 시작한다.

---

## 프로젝트 맥락

- React 19 + Vite SPA (`src/`), Supabase 백엔드, GitHub Pages 배포
- 클럽하우스 비게임 기능 패턴 참조:
  - 퀴즈·테스트형: `src/components/lifestyle/tasteMatch/TasteMatch.jsx`
  - 개인 기록형: `src/components/lifestyle/mandalart/Mandalart.jsx`
  - 추천형: `src/components/lifestyle/food/WhatToEat.jsx`
  - 서비스 레이어: `src/services/lifestyle/mandalartService.js`
  - 허브: `src/components/lifestyle/BonusHub.jsx`, `TasteHub.jsx`, `GatsaengHub.jsx`
  - 라우트: `src/App.jsx`
  - 서비스 토글: `src/services/core/supabaseAdmin.js` → `getServiceConfig()`
- 허브 계층: BonusHub (운세·로또·식당·KBO), TasteHub (취향·영화·음악), GatsaengHub (만다라트·먼슬리뷰), BrainHub (게임)
- UI 텍스트는 한국어, 모바일 친화적

---

## 에이전트 1 — 정보 수집 (가장 먼저 실행)

**역할:** "$ARGUMENTS"에 대한 요건과 기존 유사 기능을 파악한다.

다음을 수행한다:

1. $ARGUMENTS에서 사용자가 직접 명시한 내용(기능 목적, 입력/출력, 대상 허브, 특수 요건 등)을 정리한다.

2. 기능 유형을 분류한다:
   - **개인 기록형**: 사용자가 데이터를 저장하고 나중에 조회 (만다라트, 먼슬리뷰 패턴)
   - **퀴즈·테스트형**: 질문 → 선택 → 결과 도출 (취향 매칭, 영화/음악 추천 패턴)
   - **추천형**: 조건 필터링 → 추천 결과 (식당 추천 패턴)
   - **허브·메뉴형**: 하위 서비스들을 모아두는 진입 허브 (BonusHub, TasteHub 패턴)

3. 비슷한 기존 기능 파일을 탐색해서 재사용 가능한 패턴을 파악한다:
   - 유사 컴포넌트 파일 경로
   - 유사 서비스 파일 경로
   - 재사용 가능한 로직 (있으면 파일명 + 함수명 명시)

4. 필요 시 웹 검색으로 외부 사례·규칙을 수집한다 (사용자 명시 내용 우선).

5. 다음을 출력한다:
   - 기능 유형 및 요건 목록
   - 유사 기존 패턴 파일 경로 목록
   - 재사용 가능한 로직 목록

---

## 에이전트 2 — 스펙 설계 (에이전트 1 완료 후)

**역할:** 에이전트 1의 결과를 받아 기술 스펙을 설계한다.

다음을 수행한다:

1. 에이전트 1이 찾은 유사 기존 파일들을 읽어 패턴을 파악한다.

2. 아래 항목을 설계한다:
   - **허브 위치**: BonusHub / TasteHub / GatsaengHub / 신규 허브 / 없음(독립)
   - **라우트 경로** (예: `/taste-quiz`, `/goal-tracker`)
   - **serviceConfigTable 행 필요 여부** (토글 가능하게 할지)
   - **Supabase 테이블 DDL** (필요 없으면 "DB 불필요" 명시)
   - **서비스 함수 목록** (함수명 + 파라미터 + 역할 한 줄)
   - **컴포넌트 파일 목록** (파일명 + 역할)
   - **주요 state 구조** (예시 JS 객체 포함)

3. **재실행 시 (에이전트 3에서 문제점을 받은 경우):** 문제점 목록을 반영해 스펙을 수정한다.

---

## 에이전트 3 — 스펙 검토 (에이전트 2 완료 후)

**역할:** 에이전트 2의 설계 스펙을 검토해 갭·리스크·모순을 발견하고, 통과 여부를 판정한다.

다음 항목을 검토한다:

- **완전성**: state에 누락된 필드 없는지 (로딩, 에러, 결과, 현재 단계 등)
- **일관성**: 서비스 함수 ↔ 컴포넌트 호출 흐름이 맞는지
- **구현 가능성**: 기존 패턴으로 처리하기 어려운 로직 있는지, 모바일 UX 가능한지
- **엣지 케이스**: 비로그인 접근, 빈 데이터, 첫 방문, 중간 이탈 처리 누락
- **허브 연동**: serviceConfigTable 경로가 라우트와 일치하는지

출력:
- 문제 없음 → `PASS` 선언 후 에이전트 4로 진행
- 문제 있음 → 문제 목록을 우선순위(높음/중간/낮음)와 함께 출력하고 에이전트 2 재실행 요청

---

## 에이전트 4 — 문서화 (에이전트 3 PASS 후)

**역할:** 에이전트 1+2+3의 결과를 종합해 `docs/features/{feature}.md`를 생성한다.

다음 형식으로 파일을 작성한다 (기능명을 소문자 영문으로 변환):

```
# {FeatureName} 기획서

## 개요
기능 목적, 대상 사용자, 한 줄 설명

## 기능 유형
(개인 기록형 / 퀴즈·테스트형 / 추천형 / 허브·메뉴형)

## 기능 흐름
(사용자 행동 순서를 단계별로 설명, 비개발자도 이해 가능하게)

## 주요 state 구조
(예시 JS 객체 코드블록)

## 서비스 함수 목록
| 함수명 | 파라미터 | 역할 |
|--------|----------|------|

## DB 스키마
(테이블 DDL 코드블록, 또는 "DB 불필요")

## 컴포넌트 구조
- `src/components/lifestyle/{feature}/{FeatureName}.jsx` — 역할
- `src/components/lifestyle/{feature}/{FeatureName}.css`
- `src/utils/lifestyle/{feature}Logic.js` (필요 시)

## 허브 연동
- 허브: (BonusHub / TasteHub / GatsaengHub / 신규 / 없음)
- serviceConfigTable id: `{feature}`
- parent: `{hub-id}`

## 라우트
경로: `/{feature}`

## 주의 사항
(에이전트 3이 발견한 엣지 케이스 및 구현 시 주의할 점)

## 화면 흐름도

```mermaid
flowchart TD
  A[진입] --> B[...]
  B --> C[결과]
```
(실제 화면 전환 흐름을 반영해서 작성)
```

최종적으로 다음을 출력한다:
- 생성된 `docs/features/{feature}.md` 경로
- 스펙 요약 (기능 유형, 핵심 흐름 2~3줄)
- 다음 실행 커맨드: `/new-feature $ARGUMENTS`
