import { execSync } from 'child_process';
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── 챕터 정의 (시작 날짜 기준, 오름차순) ──────────────────────────
const CHAPTERS = [
  {
    from: '2025-10-01',
    title: 'Chapter 1: 기반 구축',
    desc: '로또, MOMOK, 오늘 뭐먹지 초기 구현. Supabase 연동, 홈 화면 설계.',
  },
  {
    from: '2025-12-01',
    title: 'Chapter 2: 서비스 고도화',
    desc: 'MOMOK 스마트 필터링, MOMOK-Best 라이프 시스템, 멤버십 분리, 회원가입.',
  },
  {
    from: '2026-03-01',
    title: 'Chapter 3: 예측 & 취향',
    desc: 'KBO 순위 예측, 취향 알기, 월드컵 예측. 로또 통계 필터 추가.',
  },
  {
    from: '2026-04-29',
    title: 'Chapter 4: 게임 & 자동화',
    desc: '코브라 카드 게임, 만다라트, 멀티플레이 개선. 텔레그램 자동화, 로또 알고리즘.',
  },
  {
    from: '2026-09-01',
    title: 'Chapter 5: 허브 구조화',
    desc: '미니게임 통합 방 시스템, 블로커스, 할리갈리. 4개 허브 분리, 먼슬리뷰.',
  },
];

// 날짜가 속한 챕터 인덱스 반환
function getChapterIdx(date) {
  let idx = 0;
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (date >= CHAPTERS[i].from) idx = i;
  }
  return idx;
}

// ── git log 읽기 ───────────────────────────────────────────────────
const raw = execSync('git log --format="%ad|%s" --date=short', { cwd: ROOT }).toString().trim();
const lines = raw.split('\n').filter(Boolean);

// 날짜별 커밋 그룹핑
const byDate = {};
for (const line of lines) {
  const sep = line.indexOf('|');
  const date = line.slice(0, sep);
  const msg = line.slice(sep + 1);
  if (!byDate[date]) byDate[date] = [];
  byDate[date].push(msg);
}

// ── 날짜별 한 줄 요약 ─────────────────────────────────────────────
function summarize(commits) {
  const feats = commits
    .filter(c => c.startsWith('feat:'))
    .map(c => c.replace(/^feat:\s*/, '').replace(/\s*\(.*?\)\s*$/, '').trim());

  const fixCount = commits.filter(c => c.startsWith('fix:')).length;
  const parts = [];

  if (feats.length > 0) {
    const featSummary = feats
      .map(f => f.split(/[+—,·]/)[0].trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
    parts.push(featSummary);
  }

  if (fixCount > 0) parts.push(`버그 수정 ${fixCount}건`);

  if (parts.length === 0) {
    return commits[0].replace(/^\w+:\s*/, '').trim();
  }

  return parts.join(' / ');
}

// ── 월 이름 한국어 ────────────────────────────────────────────────
function monthLabel(yearMonth) {
  const [year, month] = yearMonth.split('-');
  return `${year}년 ${parseInt(month)}월`;
}

// ── 날짜를 챕터 → 월 → 날짜 순으로 그룹핑 ────────────────────────
const sortedDates = Object.keys(byDate).sort((a, b) => a.localeCompare(b)); // 오래된순

// chapterIdx → yearMonth → [dates]
const chapterData = CHAPTERS.map(() => ({}));

for (const date of sortedDates) {
  const ci = getChapterIdx(date);
  const ym = date.slice(0, 7);
  if (!chapterData[ci][ym]) chapterData[ci][ym] = [];
  chapterData[ci][ym].push(date);
}

// ── 통계 ──────────────────────────────────────────────────────────
const totalDays = sortedDates.length;
const totalCommits = lines.length;
// sortedDates는 오래된순 → 첫 항목이 시작일, 마지막 항목이 종료일
const firstDate = sortedDates[0];
const lastDate = sortedDates[sortedDates.length - 1];

// ── 마크다운 생성 ─────────────────────────────────────────────────
const chapterSections = CHAPTERS.map((chapter, ci) => {
  const monthMap = chapterData[ci];
  const sortedMonths = Object.keys(monthMap).sort((a, b) => a.localeCompare(b));

  if (sortedMonths.length === 0) return null;

  const chapterCommitCount = sortedMonths
    .flatMap(ym => monthMap[ym])
    .reduce((sum, date) => sum + byDate[date].length, 0);

  const monthSections = sortedMonths.map(ym => {
    const dates = monthMap[ym];
    const rows = dates.map(date => {
      const commits = byDate[date];
      const summary = summarize(commits);
      const dayPart = date.slice(5);
      return `| ${dayPart} | ${summary} | ${commits.length} |`;
    });
    return `### ${monthLabel(ym)}\n\n| 날짜 | 내용 | 커밋 |\n|------|------|------|\n${rows.join('\n')}`;
  });

  return `## ${chapter.title}\n\n> ${chapter.desc}  \n> 총 ${chapterCommitCount} commits\n\n${monthSections.join('\n\n')}`;
}).filter(Boolean);

const content = `# 개발일지

> ${firstDate} ~ ${lastDate} | 총 ${totalDays}일 | ${totalCommits} commits

---

${chapterSections.join('\n\n---\n\n')}
`;

const outPath = resolve(ROOT, 'DEVLOG.md');
writeFileSync(outPath, content, 'utf-8');
console.log(`✅ DEVLOG.md 생성 완료 (${totalDays}일, ${totalCommits} commits, ${CHAPTERS.length} chapters)`);
