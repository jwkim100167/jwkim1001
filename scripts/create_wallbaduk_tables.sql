-- =============================================================
-- 벽바둑2 (wall-baduk) 테이블 생성 스크립트
-- Supabase SQL Editor 에서 실행
-- =============================================================

-- ─────────────────────────────────────────
-- 1. wall_baduk_rooms
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wall_baduk_rooms (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code            text UNIQUE NOT NULL,          -- 6자리 입장 코드
  host_player_id  bigint,                        -- 방장 플레이어 id (players 삽입 후 업데이트)
  status          text DEFAULT 'waiting',        -- waiting | playing
  game_state      jsonb,                         -- 전체 게임 상태 (기획서 game_state 구조)
  mode            smallint DEFAULT 2,            -- 2: 벽바둑(2인) | 3: 벽바둑(3인)
  created_at      timestamptz DEFAULT now()
);

-- 기존 테이블에 mode 컬럼 추가 (재실행 대비)
ALTER TABLE wall_baduk_rooms ADD COLUMN IF NOT EXISTS mode smallint DEFAULT 2;

-- ─────────────────────────────────────────
-- 2. wall_baduk_players
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wall_baduk_players (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id     bigint REFERENCES wall_baduk_rooms(id) ON DELETE CASCADE,
  player_name text NOT NULL,
  color       text,                -- 'black' | 'white'
  is_host     boolean DEFAULT false,
  user_id     text,                -- 로그인 유저 loginId (선택)
  joined_at   timestamptz DEFAULT now()
);

-- ─────────────────────────────────────────
-- 3. RLS 비활성화 (프로젝트 전체 정책: 소규모 신뢰 그룹)
-- ─────────────────────────────────────────
ALTER TABLE wall_baduk_rooms   DISABLE ROW LEVEL SECURITY;
ALTER TABLE wall_baduk_players DISABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────
-- 4. Realtime 활성화
-- ─────────────────────────────────────────
-- 이미 등록돼 있으면 건너뜀 (재실행 대비)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                 WHERE pubname = 'supabase_realtime' AND tablename = 'wall_baduk_rooms') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_rooms;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                 WHERE pubname = 'supabase_realtime' AND tablename = 'wall_baduk_players') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE wall_baduk_players;
  END IF;
END $$;

-- ─────────────────────────────────────────
-- 5. serviceConfigTable INSERT
--    parent_id: 'mini-arcade'
--    sort_order: 6 (typing/turneyia/cobra/blokus/halligalli 다음)
--    enabled: 'on'
-- ─────────────────────────────────────────
--    title: NOT NULL 컬럼이라 필수
INSERT INTO "serviceConfigTable" (service_id, title, enabled, sort_order, parent_id)
VALUES ('wallbaduk', '벽바둑(2인)', 'on', 6, 'mini-arcade'),
       ('wallbaduk3', '벽바둑(3인)', 'on', 7, 'mini-arcade')
ON CONFLICT (service_id) DO NOTHING;

UPDATE "serviceConfigTable" SET title = '벽바둑(2인)' WHERE service_id = 'wallbaduk';
