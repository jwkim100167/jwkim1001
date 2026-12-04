# 라스베가스 기획서

## 개요

2~5인이 주사위를 굴려 6개의 카지노에 배팅하는 운과 전략의 보드게임이다. 각 라운드가 끝나면 카지노별로 가장 많은 주사위를 올려놓은 플레이어에게 지폐를 지급한다. 4라운드가 끝난 후 가장 많은 돈을 가진 플레이어가 승리한다.

- 플레이어: 2~5인
- 라운드: 4라운드
- 카지노: 6개 (1번~6번)
- 주사위: 플레이어당 8개 (흰색 주사위)
- 멀티플레이어: Supabase Realtime 기반 실시간 대전

---

## 규칙

### 준비

- 각 플레이어는 흰색 주사위 8개를 받는다.
- 카지노 1~6번에는 각각 지폐 묶음이 무작위로 배치된다. 각 카지노의 지폐 합계는 최소 50,000원 이상이 되도록 구성한다.
- 선 플레이어를 무작위로 결정하고, 이후 시계 방향으로 진행한다.

### 턴 구조

한 라운드는 모든 플레이어의 주사위가 소진될 때까지 반복된다.

**자신의 턴에 하는 행동:**

1. 자신이 보유한 주사위 전부를 굴린다.
2. 굴린 결과를 확인하고, 결과에 포함된 눈 중 하나의 숫자를 선택한다.
3. 해당 눈이 나온 주사위 전부를 그 번호의 카지노에 올려놓는다.
   - 예: 주사위 8개를 굴려 `{1:2, 3:1, 5:2, 6:3}`이 나왔을 때 `6`을 선택하면, 6번 카지노에 주사위 3개를 배치하고 나머지 5개를 손에 쥔다.
4. 남은 주사위가 있으면 다음 라운드 자신의 턴에 다시 굴린다.
5. 주사위가 0개가 되면 해당 플레이어는 그 라운드에서 더 이상 행동하지 않는다.

모든 플레이어의 주사위가 0개가 되면 라운드가 종료된다.

### 라운드 정산

각 카지노에 대해 다음을 수행한다.

1. 카지노에 주사위를 올려놓은 플레이어들의 수를 확인한다.
2. 주사위 수가 가장 많은 플레이어에게 가장 큰 지폐를 지급한다.
3. 두 번째로 많은 플레이어에게 두 번째 큰 지폐를 지급한다.
4. 지폐가 남아있지 않거나 지급할 플레이어가 없을 때 정산을 멈춘다.
5. 아무도 주사위를 올려놓지 않은 카지노의 지폐는 소멸한다 (다음 라운드 불이월).

### 동점 처리

한 카지노에서 두 플레이어 이상이 동일한 주사위 수를 가질 때:

- 동점인 플레이어들은 해당 순위의 지폐를 모두 받지 못한다.
- 동점 플레이어들을 건너뛰고, 다음 순위(더 적은 주사위 수)의 플레이어가 해당 지폐를 받는다.
  - 예: 1위 동점 → 1등 지폐 소멸, 2위 단독 → 2등 지폐 획득, 3등 지폐 획득 순으로 진행.

### 게임 종료 및 최종 승자

4라운드가 끝난 후 가장 많은 돈(합산 금액)을 가진 플레이어가 승리한다. 동점일 경우 공동 우승으로 처리한다.

---

## game_state 구조

```json
{
  "selected_game": "lasvegas",
  "phase": "playing",
  "round": 1,
  "player_order": ["pid-A", "pid-B", "pid-C"],
  "current_player": "pid-A",
  "finished_players": [],
  "dice": { "pid-A": 8, "pid-B": 8, "pid-C": 8 },
  "current_roll": {
    "player_id": "pid-A",
    "results": { "1": 2, "3": 1, "5": 2, "6": 3 }
  },
  "casinos": {
    "1": { "bills": [60000, 30000], "placements": { "pid-A": 3, "pid-C": 1 } },
    "2": { "bills": [50000], "placements": {} },
    "3": { "bills": [40000, 20000], "placements": {} },
    "4": { "bills": [80000], "placements": {} },
    "5": { "bills": [70000, 10000], "placements": {} },
    "6": { "bills": [90000, 20000], "placements": {} }
  },
  "scores": { "pid-A": 0, "pid-B": 0, "pid-C": 0 },
  "round_results": null,
  "options": { "useNeutralDice": false }
}
```

**필드 설명**

| 필드 | 타입 | 설명 |
|---|---|---|
| selected_game | string | 게임 식별자. `"lasvegas"` 고정 |
| phase | string | 현재 게임 단계. 아래 phase 값 정의 참조 |
| round | number | 현재 라운드 번호 (1~4) |
| player_order | array | 플레이어 ID 목록 (턴 순서 기준) |
| current_player | string | 현재 턴의 플레이어 ID |
| finished_players | array | 이번 라운드에서 주사위를 모두 소진한 플레이어 ID 목록 |
| dice | object | 플레이어별 남은 주사위 수 |
| current_roll | object \| null | 현재 턴 플레이어의 굴리기 결과. `player_id`와 눈별 개수(`results`) 포함. 배치 완료 후 null |
| casinos | object | 카지노 1~6번의 지폐 목록(`bills`)과 플레이어별 배치 주사위 수(`placements`) |
| scores | object | 플레이어별 누적 획득 금액 |
| round_results | array \| null | 라운드 정산 결과. `settleRound` 완료 후 채워짐 |
| options.useNeutralDice | boolean | 중립 주사위 사용 여부. MVP에서 `false` 고정 |

**round_results 필드 구조**

`settleRound` 완료 후 `round_results`는 카지노별 정산 결과 배열로 채워진다.

```json
"round_results": [
  {
    "casino": "1",
    "bills": [60000, 30000],
    "placements": { "pid-A": 3, "pid-C": 1 },
    "awards": [
      { "player_id": "pid-A", "amount": 60000, "rank": 1 },
      { "player_id": "pid-C", "amount": 30000, "rank": 2 }
    ],
    "wasted_bills": []
  }
]
```

| 필드 | 타입 | 설명 |
|---|---|---|
| casino | string | 카지노 번호 ("1"~"6") |
| bills | array | 라운드 시작 시 카지노에 배치된 지폐 목록 (내림차순) |
| placements | object | 플레이어별 배치 주사위 수 |
| awards | array | 지급 결과 목록. 각 요소는 `player_id`, `amount`, `rank` 포함 |
| wasted_bills | array | 동점 처리 또는 주사위 없음으로 소멸된 지폐 목록 |

**phase 값 정의**

| phase | 설명 |
|---|---|
| `playing` | 정상 턴 진행 중 |
| `round_end` | 모든 플레이어 주사위 소진 완료. `settleRound` 실행되어 `round_results` 채워진 상태 |
| `round_result_shown` | 결과 화면 표시 대기 중. 호스트가 다음 라운드로 넘기기 전 상태 |
| `finished` | 4라운드 모두 완료. 최종 승자 결정 |

---

## 아키텍처 결정

- **기존 테이블 재사용**: `typing_rooms` / `typing_players` 테이블을 그대로 활용한다. 신규 테이블 없음.
- **라우트**: 별도 라우트 없음. `/mini-arcade`(BrainHub) 내부에서 `selected_game === 'lasvegas'` 분기로 처리한다.
- **서비스 확장**: `src/services/games/supabaseTyping.js`에 라스베가스 전용 함수를 추가한다. 기존 `startUnifiedGame`에 `'lasvegas'` 분기를 추가하는 방식으로 초기화 로직을 통합한다.
- **BrainHub 렌더링**: `BrainHub.jsx`에서 `isActive` 조건 및 `selected_game === 'lasvegas'` 분기를 추가하여 `LasVegasPlay` 컴포넌트를 렌더링한다.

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
| (내부) advanceTurnLV | state | `finished_players`를 제외한 다음 플레이어를 `current_player`에 세팅 |
| (내부) settleRound | state | 모든 카지노 정산 + `round_results` 세팅 + `scores` 누적 |
| (내부) settleSingleCasino | casinoNum, casino, scores | 단일 카지노 정산. 동점 처리 포함. `awards`와 `wasted_bills` 반환 |

---

## 파일 구조

```
src/
  utils/games/
    lasVegasLogic.js           # 순수 게임 로직 (주사위 생성, 정산 계산, 라운드 초기화)
  services/games/
    supabaseTyping.js          # 기존 파일에 lasvegas 분기 및 전용 함수 추가
  components/games/lasvegas/
    LasVegasPlay.jsx           # 게임 플레이 메인 컴포넌트
    LasVegasPlay.css
```

---

## BrainHub 항목

`src/components/lifestyle/BrainHub.jsx`의 서비스 목록에 아래 항목을 추가한다.

```js
{ id: 'lasvegas', icon: '🎰', title: '라스베가스', desc: '주사위로 카지노를 점령하라!', active: true, color: '#f59e0b' }
```

---

## 라우트

별도 라우트 없음. `/mini-arcade` 경로 내에서 `BrainHub.jsx`가 `selected_game === 'lasvegas'` 조건으로 `LasVegasPlay` 컴포넌트를 렌더링한다. `src/App.jsx`에 추가 라우트를 등록할 필요 없다.

---

## BrainHub 수정 필수 사항

`BrainHub.jsx`의 `isActive` 조건에 라스베가스 관련 phase를 추가해야 한다. 현재 `playing` 외의 phase에서 게임 화면이 렌더링되지 않는 문제가 발생할 수 있다.

```js
// 수정 전 (예시)
const isActive = gameState?.phase === 'playing';

// 수정 후
const isActive = ['playing', 'round_end', 'round_result_shown', 'finished'].includes(gameState?.phase);
```

`round_end`, `round_result_shown`, `finished` phase를 isActive 조건에 포함하지 않으면 정산 화면 및 최종 결과 화면이 렌더링되지 않는다.

---

## 주의 사항

1. **BrainHub isActive 조건 수정 필수** — `round_end`, `round_result_shown`, `finished`를 조건에 포함하지 않으면 게임 정산 및 종료 화면 렌더링 불가.
2. `lasVegasPlaceDice`에서 `current_roll.results`에 없는 `diceValue`를 선택할 경우 `{ error: '유효하지 않은 선택' }`을 반환하고 state를 변경하지 않는다.
3. 주사위가 아무도 없는 카지노의 지폐는 전부 소멸한다. 다음 라운드로 이월되지 않는다.
4. `advanceTurnLV`는 `isRoundOver` 판정 이후에만 호출한다. 라운드 종료 판정 전에 호출하면 무한 루프가 발생할 수 있다.
5. 게임 중 플레이어가 이탈하면 `current_player`가 응답하지 않아 게임이 멈출 수 있다. MVP에서는 경고 메시지만 표시하며, 타임아웃 자동 처리는 구현하지 않는다.
6. `useNeutralDice` 옵션은 MVP에서 `false` 고정. 중립 주사위 로직은 구현하지 않는다.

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

    다음라운드 --> 라운드진행: phase = playing, 주사위 8개 재지급

    state 게임종료 {
        [*] --> 최종점수집계
        최종점수집계 --> 승자결정: 최고 누적 금액 보유자 — 동점 시 공동 우승
        승자결정 --> [*]
    }

    게임종료 --> 로비: 방 초기화 / 재시작
```
