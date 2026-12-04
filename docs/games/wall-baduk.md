# 벽바둑2 기획서

## 개요

7x7 격자판 위에서 2명이 대결하는 영역 점령 게임이다. 각 플레이어는 말 4개를 판 위에 배치한 뒤, 벽을 세우거나 부수면서 자신의 말이 더 넓은 영역을 차지하도록 유도한다. 모든 말이 완전히 분리된 구역으로 나뉘면 게임이 종료되고, 자신의 말이 속한 구역의 넓이 합계로 승패를 결정한다.

- 플레이어: 2인 (흑 / 백)
- 보드: 7 x 7 격자 (49칸)
- 말: 각 플레이어 4개
- 멀티플레이어: Supabase Realtime 기반 실시간 대전

---

## 규칙

### 1단계 — 배치 단계 (Placing)

게임이 시작되면 먼저 말을 판 위에 놓는다.

- 흑이 먼저 말 1개를 원하는 칸에 놓는다.
- 그 다음 백이 말 1개를 놓는다.
- 흑 → 백 → 흑 → 백 ... 순서로 번갈아가며, 각자 총 4개를 놓을 때까지 반복한다. (총 8턴)
- 이미 말이 있는 칸에는 놓을 수 없다.

### 2단계 — 게임 단계 (Playing)

배치가 끝나면 본격적인 게임이 시작된다. 흑이 먼저 행동하고, 이후 흑 → 백 → 흑 → 백 순으로 번갈아 진행한다.

매 턴은 두 개의 행동으로 구성된다.

**행동 1 — 말 이동**

자신의 말 1개를 이동하거나, 이동하지 않고 제자리에 둘 수 있다.

- 이동 가능 거리: 0칸(제자리) ~ 2칸
- 꺾어서 이동할 수 있다. (예: 오른쪽 1칸 + 위로 1칸)
- 단, 이동 경로에 벽이 있으면 그 방향으로 지나갈 수 없다.
- 다른 말이 있는 칸으로는 이동할 수 없다.

**행동 2 — 벽 액션 (3가지 중 선택)**

① 벽 설치: 두 칸 사이에 벽 1개를 새로 세운다.
② 벽 부수기: 이미 세워진 벽 1개를 제거한다. 단, 각 플레이어는 게임 전체에서 단 1회만 사용할 수 있다.
③ 패스: 아무것도 하지 않고 다음 플레이어에게 턴을 넘긴다.

### 종료 조건

서버가 매 턴 후 자동으로 판을 검사하여, **모든 말이 완전히 분리된 구역에 존재**하면 게임이 종료된다.

### 점수 계산

- 각 플레이어의 말이 위치한 구역의 칸 수를 합산한다.
- 같은 구역에 자신의 말이 여러 개 있을 경우 그 구역의 칸 수는 한 번만 계산한다.

**동점 처리 (3단계)**

1. 1단계: 자신이 차지한 칸 수 총합이 더 많은 쪽이 승리
2. 2단계: 단일 구역 중 가장 넓은 구역의 칸 수가 더 많은 쪽이 승리
3. 3단계: 위 두 조건도 동일하면 무승부(draw)

---

## game_state 구조

```json
{
  "boardSize": 7,
  "phase": "placing | playing | finished",
  "currentTurn": "black | white",
  "placingCounts": { "black": 0, "white": 0 },
  "pieces": [
    { "id": "b0", "owner": "black", "row": 2, "col": 3 },
    { "id": "b1", "owner": "black", "row": 1, "col": 1 },
    { "id": "b2", "owner": "black", "row": 5, "col": 5 },
    { "id": "b3", "owner": "black", "row": 6, "col": 2 },
    { "id": "w0", "owner": "white", "row": 0, "col": 6 },
    { "id": "w1", "owner": "white", "row": 3, "col": 0 },
    { "id": "w2", "owner": "white", "row": 4, "col": 4 },
    { "id": "w3", "owner": "white", "row": 6, "col": 6 }
  ],
  "walls": ["r2c3-right", "r3c2-down"],
  "wallBreakUsed": { "black": false, "white": false },
  "scores": { "black": 0, "white": 0 },
  "winner": null,
  "turnSubPhase": "move | wall",
  "movedPieceId": null,
  "user_id_map": {}
}
```

**필드 설명**

| 필드 | 타입 | 설명 |
|---|---|---|
| boardSize | number | 보드 크기 (고정값 7) |
| phase | string | 현재 게임 단계: placing / playing / finished |
| currentTurn | string | 현재 턴을 가진 플레이어: black / white |
| placingCounts | object | 배치 단계에서 각 플레이어가 놓은 말 수 (최대 4) |
| pieces | array | 판 위 모든 말의 위치 정보 |
| walls | array | 설치된 벽 키 목록. 형식: `r{행}c{열}-right` 또는 `r{행}c{열}-down` |
| wallBreakUsed | object | 벽 부수기 1회 사용 여부 |
| scores | object | 최종 점수 (finished 단계에서 채워짐) |
| winner | string \| null | 승자: "black", "white", "draw", 또는 null |
| turnSubPhase | string | 현재 턴의 세부 단계: move(이동) / wall(벽 액션) |
| movedPieceId | string \| null | 이번 턴에 이동한 말 id (벽 단계에서 참조용) |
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
| placePiece | roomId, color, row, col | 배치 단계 말 배치 |
| movePiece | roomId, color, pieceId, toRow, toCol | 말 이동 |
| placeWall | roomId, color, wallKey | 벽 설치 |
| breakWall | roomId, color, wallKey | 벽 부수기 (게임당 1회 제한) |
| skipWallAction | roomId, color | 벽 액션 패스 |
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

## BrainHub 항목

`src/components/lifestyle/BrainHub.jsx`의 서비스 목록에 아래 항목을 추가한다.

```js
{ id: 'wallbaduk', icon: '🧱', title: '벽바둑2', desc: '벽을 세워 영역을 차지하라', color: '#6366f1' }
```

---

## 라우트

```
/wall-baduk
```

`src/App.jsx`에 라우트를 추가하고, BrainHub에서 해당 경로로 링크를 연결한다.

---

## 주의 사항

아래 항목들은 에이전트 3의 검토 결과로, 구현 시 반드시 고려해야 할 사항이다.

### 1. 타이머 없음 — 무한 대기 가능
턴 제한 시간이 없기 때문에 한쪽 플레이어가 연결을 끊거나 응답하지 않으면 게임이 무한정 대기 상태가 된다. 프리즈 감지 로직(예: 마지막 액션으로부터 N분 경과 시 타임아웃 처리) 추가를 고려할 것.

### 2. 호스트 이탈 시 호스트 승계
호스트(black)가 게임 로비에서 이탈하면, 남은 플레이어(white)가 이를 감지하여 `promoteToHost`를 직접 호출해야 한다. 클라이언트 측에서 Realtime 이벤트로 이탈을 감지하는 로직이 필요하다.

### 3. 게임 중 이탈 시 자동 종료 없음
게임 진행 중 한쪽이 이탈해도 서버가 자동으로 게임을 종료하지 않는다. 상대방 클라이언트가 이탈을 감지하고 수동으로 처리(예: 이탈한 쪽을 패배 처리 또는 방 삭제)하는 UI 흐름을 별도로 구현해야 한다.

### 4. 클라이언트 전용 규칙 검증
이동 범위 초과, 벽 충돌, 중복 배치 등의 규칙 위반은 클라이언트(`wallBadukLogic.js`)에서만 검사한다. 서버(Supabase)는 별도 재검증을 하지 않는다. 이는 소규모 친구 전용 서비스임을 전제로 한 의도된 설계이며, 악의적 조작 방어가 필요한 경우 별도 Edge Function을 고려해야 한다.

### 5. 배치 순서 및 카운트 초과 방지
배치 단계에서 `placingCounts[color] < 4`를 초과하지 않도록 `placePiece` 함수 내에서 반드시 검증해야 한다. 흑 → 백 → 흑 → 백의 교대 순서 역시 `currentTurn`과 대조하여 클라이언트에서 선제 차단하고, 서비스 함수에서도 한 번 더 확인하는 이중 검증을 권장한다.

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
        [*] --> 흑배치
        흑배치 --> 백배치: placePiece (black)
        백배치 --> 흑배치: placePiece (white)
        백배치 --> [*]: 양측 각 4개 완료
    }

    배치단계 --> 게임단계: phase = playing

    state 게임단계 {
        [*] --> 이동페이즈
        이동페이즈 --> 벽액션페이즈: movePiece (또는 제자리)
        벽액션페이즈 --> 이동페이즈: placeWall / breakWall / skipWallAction\n(턴 교체)
    }

    게임단계 --> 종료: 모든 말이 분리된 구역에 존재 (서버 자동 감지)

    state 종료 {
        [*] --> 점수계산
        점수계산 --> 승자결정: 칸 수 합산 → 동점시 단일최대구역 → 무승부
        승자결정 --> [*]
    }

    종료 --> 로비: resetGame / 방 삭제
```
