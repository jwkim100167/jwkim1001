-- ============================================================
-- 만다라트 연도 버전 (2026, 2027, ...)
-- Supabase Dashboard > SQL Editor 에서 실행
-- 기존 행은 모두 2026년 만다라트가 된다. 여러 번 실행해도 안전하다.
-- ============================================================


-- ────────────────────────────────────────────────────────────
-- 1. mandalartTable — 연도 컬럼 + 사용자당 연도별 1행
-- ────────────────────────────────────────────────────────────
ALTER TABLE "mandalartTable"
  ADD COLUMN IF NOT EXISTS year INT NOT NULL DEFAULT 2026;

-- user_id 하나만으로 걸린 고유 제약(UNIQUE 또는 PRIMARY KEY)을 지운다.
-- 이름을 모르므로 시스템 카탈로그에서 찾아서 지운다.
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = '"mandalartTable"'::regclass
      AND c.contype IN ('u', 'p')
      AND c.conkey = ARRAY[
        (SELECT attnum FROM pg_attribute
          WHERE attrelid = '"mandalartTable"'::regclass AND attname = 'user_id')
      ]::smallint[]
  LOOP
    EXECUTE format('ALTER TABLE "mandalartTable" DROP CONSTRAINT %I', con.conname);
  END LOOP;
END $$;

-- 제약이 아닌 고유 인덱스로 걸려 있었다면 그것도 지운다
DO $$
DECLARE
  idx RECORD;
BEGIN
  FOR idx IN
    SELECT i.indexrelid::regclass AS name
    FROM pg_index i
    WHERE i.indrelid = '"mandalartTable"'::regclass
      AND i.indisunique
      AND i.indkey::text = (
        SELECT attnum::text FROM pg_attribute
          WHERE attrelid = '"mandalartTable"'::regclass AND attname = 'user_id'
      )
  LOOP
    EXECUTE format('DROP INDEX %s', idx.name);
  END LOOP;
END $$;

-- upsert(onConflict: 'user_id,year') 가 쓰는 고유 제약
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mandalartTable_user_year_key'
  ) THEN
    ALTER TABLE "mandalartTable"
      ADD CONSTRAINT "mandalartTable_user_year_key" UNIQUE (user_id, year);
  END IF;
END $$;


-- ────────────────────────────────────────────────────────────
-- 2. mandalartLogTable — 어느 연도 만다라트의 로그인지 (그룹 로그는 NULL)
-- ────────────────────────────────────────────────────────────
ALTER TABLE "mandalartLogTable"
  ADD COLUMN IF NOT EXISTS year INT;

UPDATE "mandalartLogTable"
  SET year = 2026
  WHERE year IS NULL AND group_id IS NULL;


-- ────────────────────────────────────────────────────────────
-- 확인: 모든 기존 행이 2026 인지
-- ────────────────────────────────────────────────────────────
-- SELECT year, COUNT(*) FROM "mandalartTable" GROUP BY year;
