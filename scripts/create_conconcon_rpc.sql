-- 콘콘콘: 서버 시계 RPC
-- 모든 플레이어가 같은 시계(서버 시각)로 출발·도착 시각을 계산하도록, 클라이언트가 시계 차이를 잴 때 쓴다.
-- Supabase 대시보드 → SQL Editor 에서 한 번 실행한다. 테이블 추가는 없다 (typing_rooms.game_state 재사용).

CREATE OR REPLACE FUNCTION server_now_ms()
RETURNS bigint
LANGUAGE sql
VOLATILE
AS $$
  SELECT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint;
$$;

GRANT EXECUTE ON FUNCTION server_now_ms() TO anon, authenticated;
