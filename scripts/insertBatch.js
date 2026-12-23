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

const batchFile = process.argv[2];
if (!batchFile) {
  console.error('사용법: node insertBatch.js <batch1.json|batch2.json|batch3.json>');
  process.exit(1);
}

const movies = JSON.parse(readFileSync(join(__dirname, batchFile), 'utf-8'));
console.log(`삽입 시작: ${movies.length}편...`);

const start = Date.now();
const { data, error } = await supabase.from('movies').insert(movies);
const elapsed = Date.now() - start;

if (error) {
  console.error('삽입 실패:', error.message);
  process.exit(1);
}

console.log(`✅ ${movies.length}편 삽입 완료 (${elapsed}ms)`);

// 전체 카운트 확인
const { count } = await supabase.from('movies').select('*', { count: 'exact', head: true });
console.log(`📊 현재 총 영화 수: ${count}`);
