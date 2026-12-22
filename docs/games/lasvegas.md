# 라스베가스 기획서

## 개요

2~5인이 주사위를 굴려 6개의 카지노에 배팅하는 보드게임. 2012년 오리지널(뤼디거 돈) 룰을 기준으로 한다 (2026 신판의 3라운드 2배 주사위 룰은 제외).

- 플레이어: 2~5인, 4라운드, 카지노 6개(1~6번), 1인당 주사위 8개
- 모드
  - **한 기기 모드**: `/mini-arcade/lasvegas` (로비의 '🎰 폰 하나로 라스베가스 하기' 버튼으로 진입). 로그인 불필요, `localStorage['lasvegas-local']`에 저장 (지폐 더미 순서와 굴린 결과까지 복원)
  - **온라인 모드**: 기존 방 기반(Supabase Realtime). 같은 룰 로직을 사용하며 UI 개편은 2차 범위
- 이름은 '라스베가스'를 유지하되 원작 이미지와 실제 카지노 상호는 쓰지 않는다

---

## 규칙

### 준비
- 지폐 54장: 1만×6, 2만×8, 3만×8, 4만×6, 5만×6, 6만·7만·8만·9만 각 5장. 게임 시작 때 한 번 섞고 게임 내내 같은 더미를 쓴다.
- 매 라운드 1→6번 카지노 순서로 더미 위에서 한 장씩, **합계 5만 이상이 될 때까지** 깐다 (장수 제한 없음, 공식 룰대로 인원과 상관없이 5만 고정). 더미가 바닥나면 있는 만큼만.

### 진행
- 선 플레이어부터 시계 방향. 선 플레이어는 라운드마다 다음 사람으로 넘어간다.
- 자기 차례에 손에 남은 주사위를 모두 굴리고, 숫자 하나를 골라 그 숫자의 주사위를 **전부** 같은 번호 카지노에 놓는다.
- 손에 주사위가 없는 사람은 건너뛴다. 모두 소진하면 정산.

### 정산 (카지노마다)
1. 주사위 개수가 같은 참가자들은 **모두 제외**한다.
2. 남은 참가자가 주사위 많은 순서대로 큰 지폐부터 한 장씩 가져간다.
3. 남은 지폐는 **더미 맨 아래**로 보낸다 (1→6번 카지노 순서).

### 종료
- 4라운드 후 금액이 많은 사람이 우승. 동점이면 지폐 장수, 그것도 같으면 공동 우승.

### 중립(흰) 주사위 — 2~4인 선택 룰
- 2인 4개씩, 3·4인 2개씩 추가로 받는다. 5인은 사용 불가.
- 3인이면 남는 2개를 라운드 시작 때 선 플레이어가 굴려 바로 놓는다.
- 흰 주사위는 자기 주사위와 함께 굴리고, 고른 숫자의 흰 주사위도 같은 카지노에 놓는다. 흰 주사위에만 나온 숫자도 고를 수 있고, 흰 주사위가 남아 있으면 계속 차례를 받는다.
- 정산에서 중립은 한 명의 참가자로 취급한다. 중립이 딴 지폐는 더미 아래로.

### 테스트 케이스 (`npm run test:unit`)

| 상황 | 기대 결과 |
|---|---|
| A3, B3, C1 | C가 최고액 획득 |
| A2, B2, C1, D1 | 모두 제외, 획득 없음 |
| A5, B3, C3, D1 | A 1순위, D 2순위 |
| 지폐 1장, 유효 2명 | 1순위만 획득 |
| 중립이 1순위 | 최고액은 더미 아래, 다음 사람은 차순위 지폐 |
| 첫 지폐가 2만 | 합계 5만 이상까지 추가 |

이 밖에 2~5인 4라운드 완주 시 지폐 54장 보존, 선 플레이어 순환, 3인 중립 선배치, 우승 타이브레이크를 검증한다.

---

## 한 기기 모드 화면

- 설정: 인원 2~5, 이름, 중립 주사위 토글. 저장된 게임이 있으면 '이어하기'.
- 플레이어는 색과 기호(● ▲ ■ ◆ ★, 중립 ○)로 함께 구분한다.
- 보드는 모바일 한 화면에 3×2 카지노 카드: 지폐, 색별 주사위 수, 현재 순위, 동점 제외(줄무늬·취소선·'동점 제외' 배지).
- 굴린 숫자를 탭하면 해당 카지노가 강조되고 놓은 뒤의 예상 순위와 지폐가 보인다. 같은 숫자를 한 번 더 탭하거나 '놓기'로 확정.
- 보유 금액은 숨긴다. 플레이어 칩을 누르면 "○○ 님만 보세요" 가림막 → 탭해서 확인 → 탭하면 닫힘. 최종 결과에서 모두 공개.
- 라운드 정산 화면은 카지노별 획득자와 동점 제외, 더미로 돌아가는 지폐를 보여준다.

---

## game_state 구조

```json
{
  "selected_game": "lasvegas",
  "phase": "playing",
  "round": 1,
  "player_order": ["p1", "p2", "p3"],
  "start_idx": 0,
  "current_player": "p1",
  "finished_players": [],
  "dice": { "p1": 8, "p2": 8, "p3": 8 },
  "neutral_hand": { "p1": 2, "p2": 2, "p3": 2 },
  "current_roll": { "player_id": "p1", "results": { "1": 2, "6": 3 }, "neutral": { "6": 1 } },
  "pre_placed": { "player_id": "p1", "results": { "3": 1, "5": 1 } },
  "casinos": {
    "1": { "bills": [60000, 30000], "placements": { "p1": 3, "neutral": 1 } }
  },
  "deck": [20000, 90000],
  "scores": { "p1": 0, "p2": 0, "p3": 0 },
  "won": { "p1": [], "p2": [], "p3": [] },
  "round_results": null,
  "useNeutralDice": true
}
```

| 필드 | 설명 |
|---|---|
| start_idx | 이번 라운드 선 플레이어의 `player_order` 인덱스 |
| neutral_hand | 플레이어별 손에 남은 흰 주사위 수 |
| current_roll.neutral | 흰 주사위 굴림 결과 |
| pre_placed | 3인 중립: 라운드 시작 때 선 플레이어가 놓은 흰 주사위 |
| casinos.n.placements.neutral | 카지노에 놓인 흰 주사위 수 |
| deck | 지폐 더미 (앞이 맨 위). 정산 때 남은 지폐가 뒤에 붙는다 |
| won | 플레이어별 획득 지폐 목록 (장수 타이브레이크용). `scores`는 합계 |
| round_results.n | `{ bills, placements, awards: [{player_id, amount, rank}], tiedOut, toDeckBottom }` |

phase: `playing` → `round_end`(정산 완료) → (온라인만) `round_result_shown` → 다음 라운드 `playing` 또는 `finished`(`winners` 포함).

로직은 모두 `src/utils/games/lasVegasLogic.js`의 순수 함수: `initLasVegasState`, `rollForCurrent`, `placeDice`, `previewPlacement`, `settleCasino`, `settleRound`, `nextRound`, `determineWinners`.

---

## 아키텍처 결정

- **기존 테이블 재사용**: `typing_rooms` / `typing_players` 테이블을 그대로 활용한다. 신규 테이블 없음.
- **라우트**: 별도 라우트 없음. `/mini-arcade`(ArcadeHub) 내부에서 `selected_game === 'lasvegas'` 분기로 처리한다.
- **서비스 확장**: `src/services/games/supabaseTyping.js`에 라스베가스 전용 함수를 추가한다. 기존 `startUnifiedGame`에 `'lasvegas'` 분기를 추가하는 방식으로 초기화 로직을 통합한다.
- **ArcadeHub 렌더링**: `ArcadeHub.jsx`에서 `isActive` 조건 및 `selected_game === 'lasvegas'` 분기를 추가하여 `LasVegasPlay` 컴포넌트를 렌더링한다.

---

## 서비스 함수 목록

파일 위치: `src/services/games/supabaseTyping.js`

| 함수명 | 파라미터 | 역할 |
|---|---|---|
| startUnifiedGame (분기) | roomId, `'lasvegas'`, players, options | 게임 초기화. 기존 함수에 lasvegas 분기 추가 |
| lasVegasRollDice | roomId, playerId | 현재 플레이어 주사위 전체를 굴려 `current_roll` 세팅 |
| lasVegasPlaceDice | roomId, playerId, diceValue | 선택한 눈의 주사위를 해당 카지노에 배치 + 주사위 소진 여부 판정 + 라운드 종료 판정 |
| lasVegasShowRoundResult | roomId | phase를 `round_end` → `round_result_shown`으로 전환 (호스트만 호출) |
| lasVegasInitNextRound | roomId | 다음 라운드 초기화 또는 4라운드 완료 시 `finished`로 전환 (호스트만 호출) |
| (내부) fetchLatestState | roomId | 기존 함수 재사용. 최신 game_state 조회 |
| (내부) updateGameState | roomId, state | 기존 함수 재사용. game_state DB 업데이트 |
| (로직) rollForCurrent / placeDice / nextRound | state | `lasVegasLogic.js`의 순수 함수. 서비스는 상태를 읽고 이 함수 결과를 저장만 한다 |

---

## 파일 구조

```
src/
  utils/games/
    lasVegasLogic.js           # 순수 게임 로직 (지폐 더미, 정산, 라운드, 중립 주사위)
  services/games/
    supabaseTyping.js          # 기존 파일에 lasvegas 분기 및 전용 함수 추가
  components/games/lasvegas/
    LasVegasPlay.jsx           # 온라인 모드 화면
    LasVegasPlay.css
    LasVegasLocal.jsx          # 한 기기 모드 화면 (/mini-arcade/lasvegas)
    LasVegasLocal.css
tests/
  lasVegasLogic.test.js        # node --test 단위 테스트 (npm run test:unit)
```

---

## ArcadeHub 항목

`src/components/games/arcade/ArcadeHub.jsx`의 서비스 목록에 아래 항목을 추가한다.

```js
{ id: 'lasvegas', icon: '🎰', title: '라스베가스', desc: '주사위로 카지노를 점령하라!', active: true, color: '#f59e0b' }
```

---

## 라우트

별도 라우트 없음. `/mini-arcade` 경로 내에서 `ArcadeHub.jsx`가 `selected_game === 'lasvegas'` 조건으로 `LasVegasPlay` 컴포넌트를 렌더링한다. `src/App.jsx`에 추가 라우트를 등록할 필요 없다.

---

## ArcadeHub 수정 필수 사항

`ArcadeHub.jsx`의 `isActive` 조건에 라스베가스 관련 phase를 추가해야 한다. 현재 `playing` 외의 phase에서 게임 화면이 렌더링되지 않는 문제가 발생할 수 있다.

```js
// 수정 전 (예시)
const isActive = gameState?.phase === 'playing';

// 수정 후
const isActive = ['playing', 'round_end', 'round_result_shown', 'finished'].includes(gameState?.phase);
```

`round_end`, `round_result_shown`, `finished` phase를 isActive 조건에 포함하지 않으면 정산 화면 및 최종 결과 화면이 렌더링되지 않는다.

---

## 주의 사항

1. **ArcadeHub isActive 조건 수정 필수** — `round_end`, `round_result_shown`, `finished`를 조건에 포함하지 않으면 게임 정산 및 종료 화면 렌더링 불가.
2. `lasVegasPlaceDice`에서 `current_roll.results`에 없는 `diceValue`를 선택할 경우 `{ error: '유효하지 않은 선택' }`을 반환하고 state를 변경하지 않는다.
3. 정산 후 남은 지폐(아무도 못 가져간 지폐, 중립이 딴 지폐)는 더미 맨 아래로 간다.
4. 턴 진행과 라운드 종료 판정은 `placeDice` 안에서 처리된다. 서비스나 화면에서 따로 호출하지 않는다.
5. 게임 중 플레이어가 이탈하면 `current_player`가 응답하지 않아 게임이 멈출 수 있다. MVP에서는 경고 메시지만 표시하며, 타임아웃 자동 처리는 구현하지 않는다.
6. 중립 주사위는 로직에 구현되어 있다. 온라인 모드에는 아직 켜는 UI가 없다.

---

## 게임 흐름도

```mermaid
stateDiagram-v2
    [*] --> 로비: 앱 진입

    로비 --> 방생성대기: createRoom (호스트)
    로비 --> 방입장대기: joinRoom (게스트)
    방생성대기 --> 방생성대기: 참가자 입장 대기 중
    방입장대기 --> 방생성대기: 입장 완료
    방생성대기 --> 라운드진행: startUnifiedGame ('lasvegas') — 호스트가 시작

    state 라운드진행 {
        [*] --> 주사위굴리기
        주사위굴리기 --> 카지노선택: lasVegasRollDice → current_roll 세팅
        카지노선택 --> 주사위굴리기: lasVegasPlaceDice → 주사위 배치 + 턴 교체
        카지노선택 --> 라운드종료판정: 모든 플레이어 주사위 소진
    }

    라운드진행 --> 라운드정산: phase = round_end (settleRound 완료)

    state 라운드정산 {
        [*] --> 결과표시대기
        결과표시대기 --> 결과확인완료: lasVegasShowRoundResult (호스트)
        결과확인완료 --> [*]
    }

    라운드정산 --> 다음라운드: lasVegasInitNextRound — round < 4
    라운드정산 --> 게임종료: lasVegasInitNextRound — round = 4

    다음라운드 --> 라운드진행: phase = playing, 주사위 8개 재지급, 선 플레이어 교대

    state 게임종료 {
        [*] --> 최종점수집계
        최종점수집계 --> 승자결정: 금액 → 지폐 장수 → 공동 우승
        승자결정 --> [*]
    }

    게임종료 --> 로비: 방 초기화 / 재시작
```
