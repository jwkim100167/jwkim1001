-- =============================================================
-- 벽바둑2 (wall-baduk) 테이블 생성 스크립트
-- Supabase SQL Editor 에서 실행
-- =============================================================

-- ─────────────────────────────────────────
-- 1. wall_baduk_rooms
-- ─────────────────────────────────────────
CREATE TABLE wall_baduk_rooms (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code            text UNIQUE NOT NULL,          -- 6자리 입장 코드
  host_player_id  bigint,                        -- 방장 플레이어 id (players 삽입 후 업데이트)
  status          text DEFAULT 'waiting',        -- waiting | playing
  game_state      jsonb,                         -- 전체 게임 상태 (기획서 game_state 구조)
  created_at      timestamptz DEFAULT now()
);

-- ─────────────────────────────────────────
-- 2. wall_baduk_players
-- ─────────────────────────────────────────
CREATE TABLE wall_baduk_players (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id     bigint REFERENCES wall_baduk_rooms(id) ON DELETE CASCADE,
  name        text NOT NULL,
  color       text,                -- 'black' | 'white'
  is_host     boolean DEFAULT false,
  user_id     text,                -- 로그인 유저 loginId (선택)
  created_at  timestamptz DEFAULT now()
);

-- ─────────────────────────────────────────
-- 3. RLS 비활성화 (프로젝트 전체 정책: 소규모 신뢰 그룹)
-- ─────────────────────────────────────────
ALTER TABLE wall_baduk_rooms   DISABLE ROW LEVEL SECURITY;
ALTER TABLE wall_baduk_players DISABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────
-- 4. Realtime 활성화
-- ─────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_players;

-- ─────────────────────────────────────────
-- 5. serviceConfigTable INSERT
--    parent_id: 'mini-arcade'
--    sort_order: 6 (typing/turneyia/cobra/blokus/halligalli 다음)
--    enabled: 'on'
-- ─────────────────────────────────────────
INSERT INTO "serviceConfigTable" (service_id, enabled, sort_order, parent_id)
VALUES ('wallbaduk', 'on', 6, 'mini-arcade')
ON CONFLICT (service_id) DO NOTHING;
