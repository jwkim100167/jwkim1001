-- ============================================================
-- KBO 순위 예측: 전화번호 중복 검사를 시즌별로
-- Supabase Dashboard > SQL Editor 에서 실행
-- 2026 에 예측한 사람이 2027 에도 같은 번호로 예측할 수 있게 한다.
-- 이미 시즌별이면 아무것도 바꾸지 않는다. 여러 번 실행해도 안전하다.
-- ============================================================

-- phone 은 포함하지만 season 은 포함하지 않는 고유 제약을 지운다 (예: UNIQUE (phone))
DO $$
DECLARE
  con RECORD;
  phone_num smallint;
  season_num smallint;
BEGIN
  SELECT attnum INTO phone_num FROM pg_attribute
    WHERE attrelid = '"kboPredictionTable"'::regclass AND attname = 'phone';
  SELECT attnum INTO season_num FROM pg_attribute
    WHERE attrelid = '"kboPredictionTable"'::regclass AND attname = 'season';

  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = '"kboPredictionTable"'::regclass
      AND c.contype = 'u'
      AND phone_num = ANY (c.conkey)
      AND NOT (season_num = ANY (c.conkey))
  LOOP
    EXECUTE format('ALTER TABLE "kboPredictionTable" DROP CONSTRAINT %I', con.conname);
    RAISE NOTICE 'dropped constraint %', con.conname;
  END LOOP;
END $$;

-- 제약이 아닌 고유 인덱스로 걸려 있었다면 그것도 지운다
DO $$
DECLARE
  idx RECORD;
  phone_num smallint;
  season_num smallint;
BEGIN
  SELECT attnum INTO phone_num FROM pg_attribute
    WHERE attrelid = '"kboPredictionTable"'::regclass AND attname = 'phone';
  SELECT attnum INTO season_num FROM pg_attribute
    WHERE attrelid = '"kboPredictionTable"'::regclass AND attname = 'season';

  FOR idx IN
    SELECT i.indexrelid::regclass AS name
    FROM pg_index i
    WHERE i.indrelid = '"kboPredictionTable"'::regclass
      AND i.indisunique
      AND NOT i.indisprimary
      AND phone_num = ANY (i.indkey::smallint[])
      AND NOT (season_num = ANY (i.indkey::smallint[]))
      AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid)
  LOOP
    EXECUTE format('DROP INDEX %s', idx.name);
    RAISE NOTICE 'dropped index %', idx.name;
  END LOOP;
END $$;

-- 시즌별 전화번호 고유 (이미 같은 제약이 있으면 건너뜀)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'kboPredictionTable_season_phone_key'
  ) THEN
    ALTER TABLE "kboPredictionTable"
      ADD CONSTRAINT "kboPredictionTable_season_phone_key" UNIQUE (season, phone);
  END IF;
END $$;


-- ────────────────────────────────────────────────────────────
-- 확인: phone 관련 고유 제약이 (season, phone) 하나만 남았는지
-- ────────────────────────────────────────────────────────────
-- SELECT conname, pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = '"kboPredictionTable"'::regclass AND contype IN ('u', 'p');
