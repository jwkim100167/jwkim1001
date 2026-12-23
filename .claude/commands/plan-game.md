# 새 게임 기획

**게임명:** $ARGUMENTS

게임 규칙을 조사하고 구현 스펙을 설계한 뒤 `docs/games/{game}.md`를 생성한다.
이 커맨드가 완료된 후 `/new-game $ARGUMENTS`으로 구현을 시작한다.

---

## 프로젝트 맥락

- React 19 + Vite SPA (`src/`), Supabase 백엔드, GitHub Pages 배포
- 기존 멀티플레이어 게임 패턴 참조:
  - 서비스: `src/services/games/supabaseCobra.js`
  - 로비: `src/components/games/cobra/CobraGame.jsx`
  - 플레이: `src/components/games/cobra/CobraGamePlay.jsx`
  - 허브: `src/components/games/brain/BrainHub.jsx`
  - 라우트: `src/App.jsx`
- 테이블명 규칙: `{game}_rooms`, `{game}_players`
- 채널명 규칙: `{game}_room_{roomId}`
- RLS 비활성화, Realtime 활성화 필수
- UI 텍스트는 한국어, 모바일 친화적

---

## 에이전트 1 — 정보 수집 (가장 먼저 실행)

**역할:** "$ARGUMENTS"에 대한 외부 정보와 사용자 입력을 하나로 취합한다.

다음을 수행한다:

1. 웹 검색으로 "$ARGUMENTS" 게임 규칙 파악 (한국어/영어 모두 검색)

2. $ARGUMENTS에서 사용자가 직접 명시한 내용(변형 규칙, 플레이어 수 제한, 커스텀 규칙 등)을 웹 검색 결과와 함께 정리한다.
   - 사용자 명시 내용이 공식 규칙과 다를 경우 사용자 명시 내용을 우선한다.

3. 다음 항목을 구조화된 텍스트로 출력한다:
   - 플레이어 수 (최소/최대)
   - 보드/덱/말 등 구성 요소
   - 턴 구조 (누가, 무엇을, 어떤 순서로)
   - 가능한 행동 목록
   - 승리 조건
   - 특수 규칙 / 예외 상황

---

## 에이전트 2 — 구현 설계 (에이전트 1 완료 후)

**역할:** 에이전트 1의 결과를 받아 기술 스펙을 설계한다.

다음을 수행한다:

1. `src/services/games/supabaseCobra.js`와 `src/components/games/cobra/CobraGame.jsx`를 먼저 읽어 기존 패턴을 파악한다.

2. 아래 항목을 설계한다:
   - `game_state` JSONB 필드 정의 (전체 예시 JSON 포함)
   - Supabase 테이블 DDL (`{game}_rooms`, `{game}_players`)
   - 서비스 함수 목록 (함수명 + 파라미터 + 역할 한 줄 설명)
   - 컴포넌트 파일 목록 및 각 화면 구성 요소
   - BrainHub에 추가할 항목 (`id`, `icon`, `title`, `desc`, `color`)
   - 라우트 경로 (예: `/{game}`)

3. **재실행 시 (에이전트 3에서 문제점을 받은 경우):** 문제점 목록을 반영해 스펙을 수정한다.

---

## 에이전트 3 — 문제점 발견 (에이전트 2 완료 후)

**역할:** 에이전트 2의 설계 스펙을 검토해 갭·리스크·모순을 발견하고, 통과 여부를 판정한다.

다음 항목을 검토한다:

- **완전성:** `game_state`에 누락된 필드 없는지 (차례 순서, 점수, 단계, 타이머 등)
- **일관성:** 서비스 함수와 `game_state` 필드가 서로 맞는지
- **구현 가능성:** Supabase Realtime 패턴으로 처리하기 어려운 로직 있는지
- **규칙 누락:** 에이전트 1이 수집한 규칙 중 스펙에 반영되지 않은 항목
- **엣지 케이스:** 비정상 종료, 동점, 중간 이탈, 연결 끊김 처리 누락
- **UX 위험:** 모바일에서 구현하기 어려운 UI 구성

출력:
- 문제 없음 → `PASS` 선언 후 에이전트 4로 진행
- 문제 있음 → 문제 목록을 우선순위(높음/중간/낮음)와 함께 출력하고 에이전트 2 재실행 요청

---

## 에이전트 4 — 문서화 (에이전트 3 PASS 후)

**역할:** 에이전트 1+2+3의 결과를 종합해 `docs/games/{game}.md`를 생성한다.

다음 형식으로 파일을 작성한다 (게임명을 소문자 영문으로 변환):

```
# {GameName} 기획서

## 개요
플레이어 수, 목표, 한 줄 설명

## 규칙
- 턴 구조, 가능한 행동, 승리 조건 (비개발자도 이해 가능하게 풀어서 작성)

## game_state 구조
(전체 예시 JSON 코드블록)

## 서비스 함수 목록
| 함수명 | 파라미터 | 역할 |
|--------|----------|------|
| ...    | ...      | ...  |

## 파일 구조
- `src/services/games/supabase{GameName}.js`
- `src/components/games/{game}/{GameName}Game.jsx`
- `src/components/games/{game}/{GameName}Play.jsx`
- `src/utils/games/{game}Logic.js` (필요 시)
- `scripts/create_{game}_tables.sql`

## BrainHub 항목
(id, icon, title, desc, color 값)

## 라우트
경로: `/{game}`

## 주의 사항
(에이전트 3이 발견한 엣지 케이스 및 구현 시 주의할 점)

## 게임 흐름도

```mermaid
stateDiagram-v2
  [*] --> waiting : 방 생성
  waiting --> playing : 게임 시작
  playing --> ... : 행동
  playing --> finished : 승리 조건
  finished --> waiting : 다시 시작
  finished --> [*] : 나가기
```
(실제 게임 상태·전이를 반영해서 작성)
```

최종적으로 다음을 출력한다:
- 생성된 `docs/games/{game}.md` 경로
- 스펙 요약 (플레이어 수, 핵심 규칙 2~3줄)
- 다음 실행 커맨드: `/new-game $ARGUMENTS`
