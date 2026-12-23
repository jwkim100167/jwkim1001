# 콘콘콘 기획서

원 기획: @종웅, 2026-12-23. 기획서의 빈 부분은 아래 "규칙 해석"으로 확정했다.

> 박진감을 위해 시간을 원 기획의 절반으로 줄였다: 이동 거리(중앙 왕복 2초 → 1초), 제한 시간(2분 → 1분), 마감 경고(10초 → 5초). 출발 카운트다운은 3초 그대로다.
> 인원은 원 기획의 3~5명에서 3~6명으로 늘렸다(6명: 콘 11개).

## 개요

- 플레이어: 3~6명. 미니게임천국(ArcadeHub) 방 안에서 시작한다. 방장만 로그인이 필요하고, 초대 링크로 들어온 사람은 로그인 없이 참가한다.
- 목표: 콘을 집어 내 구역으로 나르고, 내 구역에 콘 3개가 놓이는 순간 승리한다. 한 판은 보통 30초 안에 끝난다.
- 방식: 모두 동시에 움직이는 실시간 게임이다. 상태는 `typing_rooms.game_state`에 두고 Supabase Realtime으로 동기화한다. 새 테이블은 없다.
- 1차 범위에서 뺀 것: 승수 기록, 운반 중인 콘 뺏기, 태그(수비), 아이템, 팀전, 봇.

## 규칙

- 구역은 원 위에 놓이고, 모두 중앙에서 같은 거리(1)에 있다. 콘 `2 × 인원 − 1`개를 중앙에 두고, 3초 카운트다운 후 동시에 출발한다.
- 화면 맨 위의 **내 카운트가 0일 때만** 목적지(중앙 또는 다른 사람 구역)를 고를 수 있다. 카운트 중에 누르면 무시한다.
- 고르면 카운트가 "출발지 → 목적지 → 내 구역" 거리만큼 설정되고 줄어든다(1카운트 = 1초, 중앙 왕복 1).
- 콘은 한 번에 1개만 든다. **목적지에 도착하는 순간** 콘이 있으면 집고, 내 구역에 돌아와 내려놓아야 개수에 포함된다.
- 도착한 곳에 콘이 없으면 남은 복귀 구간이 취소되어 카운트가 바로 0이 된다. 그 자리에서 다시 고르며, 새 카운트는 "그 자리 → 새 목적지 → 내 구역"이다. 내 구역을 고르면 빈손으로 복귀한다.
- 콘이 있는지는 출발 시점이 아니라 도착 시점에 판정한다. 지금 있는 곳을 다시 고르면 무시한다.
- 플레이어끼리는 서로 통과한다. 운반 중인 콘은 뺏을 수 없다.

### 거리 (고정 표, `ONE_WAY_MS`)

계산하지 않고 정수 ms로 박아 둔 값이다(반지름 1인 원 위 거리 `2·sin(π·k/n)`의 절반, 편도). `k`는 원 위에서 몇 칸 떨어졌는지(`min(|i−j|, n−|i−j|)`)다.

| 인원 | 중앙 | k=1 | k=2 | k=3 | 왕복 (중앙 / 가까운 / 먼) |
|---|---|---|---|---|---|
| 3 | 500 | 866 | – | – | 1.00 / 1.73 |
| 4 | 500 | 707 | 1000 | – | 1.00 / 1.41 / 2.00 |
| 5 | 500 | 588 | 951 | – | 1.00 / 1.18 / 1.90 |
| 6 | 500 | 500 | 866 | 1000 | 1.00 / 1.00 / 1.73 / 2.00 |

출발·도착·귀환 시각은 정확한 합에서 0.01초 단위로 한 번만 반올림한다.

### 애매한 상황

| 상황 | 결정 |
|---|---|
| 같은 콘을 동시에 노림 | 0.01초 단위로 먼저 도착한 쪽. 같으면 먼저 기록된 선택(`seq`)이 우선 |
| 같은 시각에 귀환과 뺏기 | 위와 같이 `seq` 순서로 처리 |
| 1분 경과 | 구역에 놓인 콘이 가장 많은 사람 승리, 최다가 동수면 무승부. 들고 있는 콘은 세지 않음 |
| 중도 이탈 | 그 사람의 구역 콘과 들고 있던 콘을 중앙으로 반환. 좌석(거리)은 그대로 두고, 나간 자리는 고를 수 없음 |
| 이탈로 2명 남음 | 그대로 진행 |
| 이탈로 1명 남음 | 그 사람 승리 |
| 인원 | 3~6명이 아니면 시작 버튼이 비활성화된다(방 정원도 6명) |

## 동기화 설계

- **판정은 시각만으로 결정된다.** `advanceTo(state, t)`가 t까지의 도착·귀환·종료를 시간순으로 처리하므로, 어느 클라이언트가 계산해도 같은 결과가 나온다. 화면은 DB를 기다리지 않고 `advanceTo(state, 지금)`으로 그린다.
- **서버 시계**: `server_now_ms()` RPC를 3번 불러 왕복 지연이 가장 짧은 값으로 시계 차이를 보정한다. RPC가 없으면 각자의 시계로 진행된다(경고 로그).
- **쓰기**: `game_state.version` 조건부 업데이트. 다른 사람이 먼저 저장했으면 다시 읽어 최대 5번 재시도한다.
- **선택 시각**: 누른 시각(서버 기준)을 쓰되, 이미 처리된 시각(`resolved_at`)보다 앞설 수 없다. 도착은 출발 0.5초 이상 뒤에 일어나므로 네트워크 지연이 판정을 바꾸지 않는다.
- **tick**: 각 클라이언트가 다음 이벤트 시각에 `conconconTick`을 부른다. 처리할 일이 없으면 저장하지 않고, 여러 명이 동시에 불러도 version 검사로 한 번만 반영된다. 실패 대비로 1초마다 밀린 이벤트를 확인한다.
- **이탈 감지**: 방 플레이어 목록에서 빠진 사람을 발견한 클라이언트가 `conconconRemovePlayer`를 부른다.
- 규칙 검증은 클라이언트에서만 한다(소규모 지인용 전제, 다른 게임과 같음).

## game_state 구조

```json
{
  "selected_game": "conconcon",
  "phase": "playing",
  "version": 12,
  "seq": 7,
  "seats": ["pidA", "pidB", "pidC", "pidD"],
  "start_at": 1798000003000,
  "end_at": 1798000123000,
  "resolved_at": 1798000010420,
  "center": 5,
  "zones": { "pidA": 1, "pidB": 0, "pidC": 1, "pidD": 0 },
  "players": {
    "pidA": { "at": null, "carrying": true,
              "trip": { "from": "pidA", "target": "center", "seq": 7, "phase": "back",
                        "depart_at": 1798000008420, "arrive_at": 1798000009420, "return_at": 1798000010420 } },
    "pidB": { "at": "pidB", "carrying": false, "trip": null }
  },
  "log": [{ "t": 1798000009420, "type": "pick", "pid": "pidA", "from": "center" }],
  "result": null
}
```

| 필드 | 설명 |
|---|---|
| phase | `playing` → `finished`. 카운트다운은 `start_at` 전인지로 판단한다(별도 단계 없음) |
| version | 조건부 업데이트용. 저장할 때마다 +1 |
| seq | 선택마다 +1. 동시 도착 우선순위 |
| seats | 시작 시 좌석 순서(입장 순서). 이탈해도 바뀌지 않음 |
| start_at / end_at | 출발 시각(시작 + 3초) / 종료 시각(출발 + 1분) |
| resolved_at | 여기까지 처리됨. 새 행동은 이 시각보다 앞설 수 없음 |
| center / zones | 중앙 콘 수 / 구역별 콘 수 |
| players[pid].at | 멈춰 있는 장소(`center` 또는 pid). 이동 중이면 null |
| players[pid].trip | `phase: out`(목적지로 가는 중) → `back`(귀환 중). 빈손 복귀는 처음부터 `back`, `arrive_at: null` |
| log | 최근 20개. `pick` / `drop` / `miss` / `leave` — 화면 알림용 |
| result | `{ type: win | timeout | draw | last_one, winners, at }` |

## 서비스 함수 목록

`src/services/games/supabaseTyping.js`

| 함수명 | 파라미터 | 역할 |
|---|---|---|
| `startUnifiedGame` (conconcon 분기) | roomId, 'conconcon', players | 서버 시계를 맞춘 뒤 `initConconconState`로 시작. 재경기도 이 함수로 다시 시작 |
| `conconconChoose` | roomId, playerId, target, atMs? | 목적지 선택. 카운트 0일 때만 반영 |
| `conconconTick` | roomId | 지난 도착·귀환·종료를 반영 |
| `conconconRemovePlayer` | roomId, playerId | 이탈 처리. 진행 중일 때만 |
| `syncServerClock` / `serverNow` | – | 서버 시계 보정 / 서버 기준 현재 시각 |

`src/utils/games/conconconLogic.js`의 순수 로직: `ONE_WAY_MS`, `distanceMs`, `tripDuration`, `initConconconState`, `advanceTo`, `applyChoose`, `removePlayer`, `canChoose`, `choiceTargets`, `nextEventAt`, `hasDueEvent`, `countLeftMs`, `formatCount`, `positionAt`.

## 파일 구조
- `src/utils/games/conconconLogic.js` + `tests/conconconLogic.test.js`
- `src/components/games/conconcon/ConconconPlay.jsx` + `ConconconPlay.css`
- `src/components/games/conconcon/rulesData.js` (규칙 모달과 GameManual 공용)
- `src/services/games/supabaseTyping.js` (액션 추가)
- `src/components/games/arcade/ArcadeHub.jsx` (목록 항목, 인원 제한, 렌더 분기), `GameManual.jsx` (설명서)
- `scripts/create_conconcon_rpc.sql` (`server_now_ms()` — SQL Editor에서 한 번 실행)
- `e2e/conconcon.spec.js`

## ArcadeHub 항목
```js
{ id: 'conconcon', icon: '🔺', title: '콘콘콘', desc: '콘 3개를 먼저 모아라!', active: true, color: '#f97316', minPlayers: 3, maxPlayers: 6 }
```
`minPlayers`/`maxPlayers`가 있는 게임은 인원이 벗어나면 시작 버튼이 비활성화된다.

## 라우트
별도 라우트는 없다. `/mini-arcade` 방 안에서 게임을 선택해 시작한다.

## 화면

- **맨 위 카운트다운**: 내 카운트를 가장 크게 보여 준다(소수 한 자리). 시작 전에는 3-2-1, 시작 직후 GO!, 0이면 "고르세요!"와 함께 고를 수 있는 곳이 반짝이고 예상 카운트가 붙는다. 1분 타이머는 옆에 작게 두고 5초 이하면 빨갛게 맥박친다.
- **말이 움직인다**: 상대가 어디로 가는지 보여야 견제·뺏기 판단이 생기기 때문이다. 말은 직선으로 통통 튀며 이동하고 목적지까지 점선을 긋는다. 콘을 든 말은 머리 위에 콘을 얹는다. 다른 사람의 카운트 숫자는 보여 주지 않는다.
- **공사장 도로 테마**: 아스팔트 배경, 노란 차선, SVG 줄무늬 콘. 내 구역은 항상 아래쪽에 오도록 보드를 회전한다(그림만 회전, 판정과 무관).
- **연출**: 콘 2개면 "리치!" 배지, 뺏기면 구역이 빨갛게 흔들리고 알림, 헛걸음이면 "텅…" 말풍선, 승리 시 콘 꽃가루. `prefers-reduced-motion`이면 흔들림·꽃가루를 끈다.
- **결과**: 승자/무승부와 사유, 플레이어별 콘 개수. 방장은 [재경기](방에 3~6명일 때) / [대기실로], 모두 [나가기].

## 주의 사항

1. `scripts/create_conconcon_rpc.sql`을 실행하지 않으면 각 기기 시계로 진행된다. 기기 간 시계 차이만큼 판정이 어긋날 수 있다.
2. 모든 클라이언트가 끊기면 아무도 tick을 하지 않는다. 다시 접속한 클라이언트가 밀린 이벤트를 시간순으로 처리하므로 결과는 같다.
3. 게임 중 방장이 [나가기]를 누르면 다른 게임과 마찬가지로 방이 삭제된다.

## 게임 흐름도

```mermaid
stateDiagram-v2
  [*] --> waiting : 방 생성/입장
  waiting --> countdown : 방장이 콘콘콘 시작 (3~6명)
  countdown --> idle : 3초 후 출발
  state playing {
    idle --> out : 목적지 선택 (카운트 0)
    out --> back : 도착, 콘 있음 → 집기
    out --> waitingAtSpot : 도착, 콘 없음 → 카운트 0
    waitingAtSpot --> out : 다른 곳 선택
    waitingAtSpot --> back : 내 구역 선택 (빈손)
    back --> idle : 귀환, 콘 내려놓기
  }
  playing --> finished : 콘 3개 / 1분 종료 / 1명 남음
  finished --> countdown : 재경기 (방장)
  finished --> waiting : 대기실로 (방장)
  finished --> [*] : 나가기
```
