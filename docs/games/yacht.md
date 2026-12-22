# 요트다이스 기획서

## 개요

- 플레이어: 1~6인. 미니게임천국 방 인원이 그대로 참여하고, 1명이면 혼자 연습한다.
- 목표: 주사위 5개를 최대 3번 굴려 12칸의 점수판을 채운다. 총점이 가장 높은 사람이 이긴다.
- 방식: 미니게임천국(ArcadeHub) 방 안에서 바로 시작한다. 상태는 `typing_rooms.game_state`에 저장하고 Supabase Realtime으로 동기화한다(라스베가스와 같은 구조). 별도 테이블은 없다.
- 기록 저장: 하지 않는다(결과 화면만).
- 명칭은 "요트다이스"를 쓴다. 다른 상용 게임의 명칭, 이미지, 사운드는 쓰지 않는다. 주사위는 CSS로 직접 그린다.

## 규칙

- 턴마다 주사위 5개를 최대 3번 굴린다. 첫 굴림 뒤부터 주사위를 눌러 고정하거나 해제할 수 있다.
- 턴마다 빈칸 하나에 반드시 기록한다. 0점도 가능하다. 기록은 칸 선택 → [기록하기] 2단계이며, 0점이면 경고 문구가 나온다.
- 12칸을 모두 채우면(12라운드) 종료한다. 총점(보너스 포함)이 가장 높은 사람이 이기고, 최고 점수가 같으면 공동 우승이다.

| 칸 | 조건 | 점수 |
|---|---|---|
| 1~6 | – | 해당 눈의 합 |
| 보너스 | 1~6 합계가 63 이상 | +35 |
| 초이스 | – | 5개 합 |
| 포카드 | 같은 눈 4개 이상 | 5개 합 |
| 풀하우스 | 정확히 3개 + 2개 | 5개 합 (요트는 0) |
| 스몰 스트레이트 | 연속 4개 포함 | 15 |
| 라지 스트레이트 | 연속 5개 | 30 |
| 요트 | 5개 모두 같음 | 50 |

### 판정 테스트 케이스
| 주사위 | 기대값 |
|---|---|
| 1,2,2,3,4 | 스몰 15 (중복이 있어도 인정) |
| 1,2,3,4,5 | 스몰 15, 라지 30 |
| 1,3,4,5,6 | 스몰 15, 라지 0 |
| 6,6,6,6,6 | 요트 50, 포카드 30, 풀하우스 0 |
| 상단 합 62 / 63 | 보너스 0 / 35 |

### 상태 처리
- 굴리기 전에는 고정과 기록을 할 수 없다. 3번 다 굴리면 굴리기 버튼이 비활성화된다.
- 굴림 애니메이션(500ms)과 요청 처리 중에는 입력을 막는다. 다른 사람 화면에서도 `roll_seq` 변화로 같은 애니메이션이 재생된다.
- 턴이 바뀌면 고정이 해제되고 굴림 횟수가 초기화된다.
- 고정 상태는 내 화면에만 있다가 굴릴 때 함께 저장된다. 탭할 때마다 저장하면 굴리기와 쓰기가 경쟁해 주사위 값이 덮일 수 있기 때문이다.
- 진행 중에 새로고침하면 `localStorage['mini_arcade_session']`으로 방에 재입장한다. 요트다이스 진행 중에는 `beforeunload`에서 플레이어 row를 지우지 않는다.
- 게임 중 나가기와 새 게임(방장)은 확인창을 띄운다. 나가면 순서에서 빠진다. 접속이 끊긴 플레이어는 방장이 [제외]할 수 있다.
- 효과음은 Web Audio 비프음이며 🔊 버튼으로 끌 수 있다(`localStorage['yacht_sound']`).
- 고정한 주사위는 색, 위로 이동, "🔒 고정" 라벨로 표시한다. 선택한 칸은 색과 ✔ 표시로 나타낸다. 색만으로 상태를 구분하지 않는다.

## game_state 구조

```json
{
  "selected_game": "yacht",
  "phase": "playing",
  "player_order": ["pidA", "pidB"],
  "turn_index": 0,
  "round": 1,
  "dice": [3, 3, 5, 1, 6],
  "held": [true, true, false, false, false],
  "rolls_left": 1,
  "roll_seq": 7,
  "scores": {
    "pidA": { "ones": 2, "twos": null, "threes": 9, "fours": null, "fives": null, "sixes": null,
              "choice": 22, "fourKind": null, "fullHouse": null, "smallStraight": null,
              "largeStraight": null, "yacht": null },
    "pidB": { "ones": null, "twos": 4, "threes": null, "fours": null, "fives": null, "sixes": null,
              "choice": null, "fourKind": 0, "fullHouse": null, "smallStraight": 15,
              "largeStraight": null, "yacht": null }
  },
  "last_action": { "player_id": "pidB", "category": "smallStraight", "score": 15, "dice": [1, 2, 3, 4, 6] },
  "winners": []
}
```

- `dice`의 0은 이번 턴에 아직 굴리지 않았다는 뜻이다. `rolls_left`는 3 → 0으로 줄어든다.
- `round`는 현재 차례 플레이어가 채운 칸 수 + 1이다.
- `phase`는 `playing` → `finished`이고, 종료되면 `winners`가 채워진다.

## 서비스 함수 목록

`src/services/games/supabaseTyping.js`

| 함수명 | 파라미터 | 역할 |
|--------|----------|------|
| `startUnifiedGame` (yacht 분기) | roomId, 'yacht', players | `initYachtState`로 상태 생성 후 시작 |
| `yachtRoll` | roomId, playerId, held | 차례와 남은 횟수를 확인하고 고정 외 주사위를 굴림. `roll_seq`를 1 올림 |
| `yachtScore` | roomId, playerId, category | 저장된 주사위로 점수를 다시 계산해 기록하고 턴을 넘김. 마지막이면 종료 |
| `yachtRemovePlayer` | roomId, targetId | 순서에서 제외(본인 나가기 또는 방장의 끊긴 플레이어 제외) |

`src/utils/games/yachtLogic.js`의 순수 로직: `scoreCategory`, `previewScores`, `upperSum`, `bonusScore`, `totalScore`, `rollFive`, `initYachtState`, `advanceTurn`, `currentPlayerId`, `determineWinners`.

## 파일 구조
- `src/utils/games/yachtLogic.js`
- `src/components/games/yacht/YachtPlay.jsx` + `YachtPlay.css`
- `src/components/games/yacht/RulesModal.jsx`
- `src/services/games/supabaseTyping.js` (액션 추가)
- `src/components/games/arcade/ArcadeHub.jsx` (목록 항목, 렌더 분기, 새로고침 복원)
- 테이블 SQL 없음 (`typing_rooms` 재사용)

## ArcadeHub 항목
```js
{ id: 'yacht', icon: '🎲', title: '요트다이스', desc: '주사위 5개로 족보를 완성하라!', active: true, color: '#0ea5e9' }
```

## 라우트
별도 라우트는 없다. `/mini-arcade` 방 안에서 게임을 선택해 시작한다.

## 게임 흐름도

```mermaid
stateDiagram-v2
  [*] --> waiting : 방 생성/입장
  waiting --> rolling : 방장이 요트다이스 시작
  state playing {
    rolling --> rolling : 굴리기 (남은 횟수 > 0), 고정/해제
    rolling --> selecting : 점수 칸 선택
    selecting --> rolling : 취소
    selecting --> rolling : 기록하기 → 다음 차례
  }
  playing --> finished : 모든 점수판 완성
  playing --> waiting : 방장 새 게임
  finished --> waiting : 다시 하기 (방장)
  finished --> [*] : 나가기
```
