# 벽바둑 기획서 — 벽바둑(2인) / 벽바둑(3인)

두 모드는 같은 코드와 테이블을 쓰고, 방의 `mode` 컬럼(2 | 3)과 `wallBadukLogic.js`의 `MODES` 설정으로 규칙을 나눈다.

| | 벽바둑(2인) `/wall-baduk` | 벽바둑(3인) `/wall-baduk-3` |
|---|---|---|
| 원작 기준 | 2라운드 (1:1) | 1라운드 (3인전) |
| 보드 | 7×7 | 7×7 |
| 색 | 흑 / 백 (방장 = 흑) | 빨 / 초 / 파 (방장 = 빨, 입장 순서대로 초 → 파) |
| 선 / 턴 순서 | 흑 → 백 (흑 고정) | 방장이 대기실에서 선 지정, 이후 빨 → 초 → 파 순환 |
| 말 | 사각 2 + 원형 2 (원형은 고정 위치) | 사각 1 + 원형 1 |
| 배치 순서 | 흑 → 백 → 백 → 흑 (사각 말만) | 선부터 한 바퀴 + 역순 한 바퀴, 예: 초 → 파 → 빨 → 빨 → 파 → 초 (매번 종류 선택) |
| 벽 부수기 | 없음 | 1인 1회, 이동 경로의 벽 하나를 부수고 통과 |
| 종료 | 흑/백 분리 | 세 색이 서로 모두 분리 |
| 결과 | 승/패/무 | 1~3위 순위 (동률은 공동 순위) |

3인 모드 참고:
- 벽 부수기는 이동의 일부다. 같은 목적지에 벽을 부수지 않는 경로가 있으면 부수지 않는다. 화면에서는 부숴야 갈 수 있는 칸을 빨간색으로 표시한다.
- 움직일 수 있는 말이 없는지 판단할 때는 벽 부수기로 가능한 이동도 포함한다.
- 원작의 2라운드 연결(생존 확정, 1:1 결승)은 구현하지 않는다.

아래 상세 규칙은 2인 모드 기준이며, 3인 모드는 위 표의 차이만 적용된다.

### 턴 조작 UI (TurnPad)

내 차례가 되면 보드 위에 반투명 조이스틱 패널이 뜬다. 👁 버튼으로 패널을 흐리게 해서 판을 볼 수 있다.

- 이동: 말 선택 → 방향 버튼으로 한 칸씩 미리보기 → "여기서 멈춤" / "이동 확정". 확정 전에는 "다시"나 다른 말 선택으로 되돌릴 수 있다.
  - 사각 말은 첫 방향 이후 같은 방향만, 원형 말은 수직 방향만 활성화된다.
  - 판 끝, 다른 말, 벽에 막힌 방향은 비활성. 벽 부수기가 남아 있으면 막힌 방향에 💥가 뜨고, 누르면 "벽 부수기를 사용하시겠습니까?" 확인 후 부수고 이동한다.
  - 움직일 수 있는 말이 없으면 "제자리" 버튼이 나온다.
- 벽 설치: 같은 패널에서 이동한 말 기준 위/아래/왼쪽/오른쪽 중 세울 면을 고른다. 판의 노란 면을 직접 눌러도 된다.
  - 면을 고르면 판에 강조만 되고, "벽 설치 확정"을 눌러야 실제로 설치된다.
- 흐리게(👁) 상태에서는 패널 버튼이 눌리지 않는다. 벽 부수기 확인창이 떠 있는 동안에는 보드 클릭도 막힌다.
- 배치 단계도 한 번에 90초 제한이 있다. 시간을 넘기면 남은 말 종류 중 하나가 무작위 빈 칸에 자동으로 놓인다.
- 게임 중(배치/진행) 플레이어가 나가면 게임이 즉시 종료된다. 승패와 순위는 없다.
  - 남은 클라이언트가 플레이어 목록에서 빠진 색을 감지해 `endGameByLeave`를 호출한다. 탭을 닫은 경우도 포함된다.
  - 상태에는 `phase: 'finished'`, `endReason: 'left'`, `leftColors`가 기록된다.
  - 게임 시작 후에는 방장이 나가도 방을 바로 지우지 않는다. 마지막 사람이 나갈 때 `deleteRoomIfEmpty`로 삭제한다. 대기실에서 방장이 나가면 기존처럼 즉시 삭제한다.
- 로비와 플레이 화면은 서로 다른 Realtime 채널(`-lobby` / `-play`)을 쓴다. realtime-js는 같은 topic이면 채널을 공유하기 때문에, 한쪽 언마운트가 다른 쪽 구독을 끊지 않도록 분리했다.

## 개요

7x7 격자판 위에서 2명이 대결하는 영역 점령 게임이다. 원작 벽바둑의 2라운드 1:1 규칙을 따른다. 매 턴 말을 움직이고 그 말 옆에 벽을 세워, 자신의 말이 더 넓은 영역을 차지하도록 만든다. 흑/백 말이 벽으로 완전히 분리되면 게임이 종료되고, 자신의 말이 속한 영역의 넓이 합계로 승패를 결정한다.

- 플레이어: 2인 (흑 / 백)
- 보드: 7 x 7 격자 (49칸)
- 말: 각 플레이어 사각 말 2개 + 원형 말 2개
- 턴 제한 시간: 90초
- 멀티플레이어: Supabase Realtime 기반 실시간 대전

---

## 규칙

### 1단계 — 배치 단계 (Placing)

- 원형 말 4개는 시작 위치가 고정되어 게임 시작 시 자동으로 놓인다.
  - 흑: (1,1), (5,5) / 백: (1,5), (5,1) — 점대칭 (원작의 정확한 위치는 미확인이라 임의 지정)
- 사각 말은 **흑 → 백 → 백 → 흑** 순서로 하나씩 빈 칸에 놓는다. (첫 번째 말은 선부터, 두 번째 말은 역순)

### 2단계 — 게임 단계 (Playing)

흑이 먼저 행동하고 이후 번갈아 진행한다. 매 턴 90초 안에 **이동 → 벽 설치**를 한다.

**① 말 이동** — 자기 말 하나를 골라 움직인다.

- 사각 말: 상하좌우 한 방향으로 1~2칸 직진
- 원형 말: 상하좌우 1칸 이동 후, 원하면 좌/우로 꺾어 1칸 더 (ㄱ자)
- 벽은 통과할 수 없고, 다른 말이 있는 칸은 지나가거나 멈출 수 없다.
- 제자리는 원칙적으로 불가. 내 말이 모두 움직일 수 없을 때만 제자리를 허용한다. (원작에 없는 예외 처리)

**② 벽 설치** — 방금 움직인 말의 상하좌우 면 중 한 곳에 **반드시** 벽을 세운다.

- 이미 벽이 있는 면, 판 가장자리에는 세울 수 없다.
- 세울 수 있는 면이 하나도 없으면 벽 없이 턴이 넘어간다. (원작에 없는 예외 처리)
- 벽 부수기와 패스는 없다. (원작 2라운드 규칙)

**시간 초과** — 90초를 넘기면 임의의 면에 벽이 자동으로 세워지고 턴이 넘어간다.

- 이동 전이었다면 말은 움직이지 않고, 내 말 하나를 무작위로 골라 그 주변 면에 벽을 세운다.
- 현재 플레이어의 클라이언트가 마감 즉시 처리하고, 응답이 없으면 상대 클라이언트가 5초 뒤 대신 처리한다. `turnNo` 조건부 업데이트로 중복 처리를 막는다.

### 종료 조건

벽을 세운 뒤 판을 검사하여, **흑 말과 백 말이 하나도 같은 영역에 없으면** 즉시 종료된다.

### 점수 계산

- 각 플레이어의 말이 위치한 영역의 칸 수를 합산한다.
- 같은 영역에 자신의 말이 여러 개 있을 경우 그 영역의 칸 수는 한 번만 계산한다.

**동점 처리 (3단계)**

1. 1단계: 자신이 차지한 칸 수 총합이 더 많은 쪽이 승리
2. 2단계: 단일 영역 중 가장 넓은 영역의 칸 수가 더 많은 쪽이 승리
3. 3단계: 위 두 조건도 동일하면 무승부(draw)

---

## game_state 구조

```json
{
  "boardSize": 7,
  "phase": "placing | playing | finished",
  "currentTurn": "black | white",
  "placeIndex": 0,
  "pieces": [
    { "id": "black-c0", "color": "black", "shape": "circle", "row": 1, "col": 1 },
    { "id": "black-s0", "color": "black", "shape": "square", "row": 3, "col": 3 }
  ],
  "walls": ["r2c3-right", "r3c2-down"],
  "scores": { "black": 0, "white": 0 },
  "winner": null,
  "turnSubPhase": "move | wall",
  "movedPieceId": null,
  "turnNo": 1,
  "turnDeadline": 1764900000000,
  "user_id_map": {}
}
```

**필드 설명**

| 필드 | 타입 | 설명 |
|---|---|---|
| boardSize | number | 보드 크기 (고정값 7) |
| phase | string | 현재 게임 단계: placing / playing / finished |
| currentTurn | string | 현재 턴을 가진 플레이어: black / white |
| mode | number | 2 또는 3 |
| turnOrder | array | 게임 단계 턴 순서, 선 플레이어부터 (예: `["green","blue","red"]`) |
| placeOrder | array | 배치 순서 (예: `["green","blue","red","red","blue","green"]`) |
| placeIndex | number | placeOrder 진행 위치 |
| wallBreakUsed | object | 색깔별 벽 부수기 사용 여부 (3인 모드에서만 의미 있음) |
| ranking | array | 종료 시 순위 `{ color, score, maxRegion, rank }` |
| pieces | array | 판 위 모든 말. `shape`: square(사각) / circle(원형) |
| walls | array | 설치된 벽 키 목록. 형식: `r{행}c{열}-right` 또는 `r{행}c{열}-down` |
| scores | object | 최종 점수 (finished 단계에서 채워짐) |
| winner | string \| null | 승자: "black", "white", "draw", 또는 null |
| turnSubPhase | string | 현재 턴의 세부 단계: move(이동) / wall(벽 설치) |
| movedPieceId | string \| null | 이번 턴에 이동한 말 id (벽 설치 위치 제한에 사용) |
| turnNo | number | 게임 단계 턴 번호 (시간 초과 중복 처리 방지) |
| turnDeadline | number \| null | 현재 턴 마감 시각 (epoch ms) |
| user_id_map | object | 플레이어 색상과 userId 매핑 |

---

## 서비스 함수 목록

파일 위치: `src/services/games/supabaseWallBaduk.js`

| 함수명 | 파라미터 | 역할 |
|---|---|---|
| createRoom | hostName, userId? | 방 생성 + 호스트를 black으로 등록 |
| joinRoom | code, playerName, userId? | 코드로 방 입장, white 등록 |
| getRoomData | roomId | 방 전체 row 조회 |
| getRoomPlayers | roomId | 플레이어 목록 조회 |
| leaveRoom | playerId | 플레이어 행 삭제 |
| deleteRoom | roomId | 방 삭제 |
| promoteToHost | playerId | 호스트 승계 |
| subscribeToRoom | roomId, onUpdate, onRoomDeleted | Realtime 구독 |
| unsubscribeFromRoom | channel | 구독 해제 |
| startGame | roomId, players | 초기 game_state 생성 + DB 업데이트 |
| resetGame | roomId | game_state null, status waiting으로 초기화 |
| placePiece | roomId, color, row, col | 배치 단계 사각 말 배치 |
| movePiece | roomId, color, pieceId, path | 말 이동. path = 방향 배열 (예: `['up','right']`, 빈 배열 = 제자리). 사각/원형 규칙과 벽 부수기를 경로 단위로 검증 |
| placeWall | roomId, color, wallKey | 이동한 말의 빈 면에 벽 설치 |
| timeoutTurn | roomId, turnNo | 시간 초과 시 임의의 면에 벽 자동 설치 |
| fetchLatestState | roomId | 내부 함수: 최신 state 조회 |
| updateGameState | roomId, gameState | 내부 함수: state 업데이트 |

---

## 파일 구조

```
src/
  services/games/
    supabaseWallBaduk.js          # Supabase 연동 서비스 함수 전체
  components/games/wallBaduk/
    WallBadukGame.jsx             # 방 생성/입장 로비 컴포넌트
    WallBadukGame.css
    WallBadukPlay.jsx             # 게임 플레이 메인 컴포넌트
    WallBadukPlay.css
    WallBadukBoard.jsx            # 보드 렌더링 (말, 벽, 격자)
    RulesModal.jsx                # 인게임 규칙 안내 모달
  utils/games/
    wallBadukLogic.js             # 순수 게임 로직 (이동 검증, 영역 계산, 종료 판정)
scripts/
  create_wallbaduk_tables.sql     # Supabase 테이블 생성 SQL
```

---

## ArcadeHub 항목

`src/components/games/arcade/ArcadeHub.jsx`의 서비스 목록에 아래 항목을 추가한다.

```js
{ id: 'wallbaduk', icon: '🧱', title: '벽바둑2', desc: '벽을 세워 영역을 차지하라', color: '#6366f1' }
```

---

## 라우트

```
/wall-baduk
```

`src/App.jsx`에 라우트를 추가하고, ArcadeHub에서 해당 경로로 링크를 연결한다.

---

## 주의 사항

아래 항목들은 에이전트 3의 검토 결과로, 구현 시 반드시 고려해야 할 사항이다.

### 1. 턴 타이머 — 클라이언트 시계 기준
90초 마감 시각(`turnDeadline`)은 마지막으로 행동한 클라이언트의 시계로 계산된다. 기기 간 시계 차이만큼 남은 시간 표시가 어긋날 수 있다. 두 클라이언트가 모두 끊기면 아무도 시간 초과를 처리하지 않는다.

### 2. 호스트 이탈 시 호스트 승계
호스트(black)가 게임 로비에서 이탈하면, 남은 플레이어(white)가 이를 감지하여 `promoteToHost`를 직접 호출해야 한다. 클라이언트 측에서 Realtime 이벤트로 이탈을 감지하는 로직이 필요하다.

### 3. 게임 중 이탈 시 자동 종료 없음
게임 진행 중 한쪽이 이탈해도 서버가 자동으로 게임을 종료하지 않는다. 상대방 클라이언트가 이탈을 감지하고 수동으로 처리(예: 이탈한 쪽을 패배 처리 또는 방 삭제)하는 UI 흐름을 별도로 구현해야 한다.

### 4. 클라이언트 전용 규칙 검증
이동 범위 초과, 벽 충돌, 중복 배치 등의 규칙 위반은 클라이언트(`wallBadukLogic.js`)에서만 검사한다. 서버(Supabase)는 별도 재검증을 하지 않는다. 이는 소규모 친구 전용 서비스임을 전제로 한 의도된 설계이며, 악의적 조작 방어가 필요한 경우 별도 Edge Function을 고려해야 한다.

### 5. 배치 순서 및 카운트 초과 방지
`placePiece`는 색깔별 사각 말 수가 2개를 넘지 않는지, `currentTurn`이 `PLACE_ORDER[placeIndex]`(흑 → 백 → 백 → 흑)와 맞는지 검증한다.

---

## 게임 흐름도

```mermaid
stateDiagram-v2
    [*] --> 로비: 앱 진입

    로비 --> 방생성대기: createRoom (호스트=black)
    로비 --> 방입장대기: joinRoom (게스트=white)
    방생성대기 --> 방생성대기: 상대방 입장 대기 중
    방입장대기 --> 방생성대기: 입장 완료 (2인 충족)

    방생성대기 --> 배치단계: startGame (호스트가 시작 버튼)

    state 배치단계 {
        [*] --> 원형말자동배치
        원형말자동배치 --> 사각말배치: startGame
        사각말배치 --> 사각말배치: placePiece (흑→백→백→흑)
        사각말배치 --> [*]: 사각 말 4개 완료
    }

    배치단계 --> 게임단계: phase = playing

    state 게임단계 {
        [*] --> 이동페이즈
        이동페이즈 --> 벽설치페이즈: movePiece
        벽설치페이즈 --> 이동페이즈: placeWall (턴 교체)
        이동페이즈 --> 이동페이즈: timeoutTurn (90초 초과)
        벽설치페이즈 --> 이동페이즈: timeoutTurn (90초 초과)
    }

    게임단계 --> 종료: 모든 말이 분리된 구역에 존재 (서버 자동 감지)

    state 종료 {
        [*] --> 점수계산
        점수계산 --> 승자결정: 칸 수 합산 → 동점시 단일최대구역 → 무승부
        승자결정 --> [*]
    }

    종료 --> 로비: resetGame / 방 삭제
```
