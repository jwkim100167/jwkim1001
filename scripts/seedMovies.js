import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const SUPABASE_URL = 'https://uustelhozdrsvbgqkmxq.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_ROLE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY 환경변수가 없습니다.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const movies = JSON.parse(
  readFileSync(join(__dirname, '../src/data/lifestyle/movieSeed.json'), 'utf-8')
);

const { data, error } = await supabase
  .from('movies')
  .insert(movies);

if (error) {
  console.error('삽입 실패:', error.message);
  process.exit(1);
}

console.log(`✅ ${movies.length}편 삽입 완료`);
