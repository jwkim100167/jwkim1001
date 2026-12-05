/**
 * 벽바둑2 E2E 테스트
 *
 * 전제:
 *  - npm run dev 가 먼저 실행 중이어야 함 (baseURL: http://localhost:5173)
 *  - 방 만들기는 로그인 필요. 방 입장(join)은 로그인 불필요.
 *  - Supabase 테이블(wall_baduk_rooms, wall_baduk_players)이 생성되어 있어야 함.
 *
 * 주의: 두 플레이어 테스트는 실제 Supabase 연결이 없으면 대기실까지만 검증 가능.
 * Supabase가 없는 환경에서는 "두 플레이어 입장" 테스트가 timeout될 수 있으므로
 * 단순 UI 검증 위주로 작성함.
 */

import { test, expect } from '@playwright/test';

// ─────────────────────────────────────────
// 헬퍼
// ─────────────────────────────────────────

/**
 * /wall-baduk 로비 화면까지 이동하고 기본 UI 확인
 */
async function goToLobby(page) {
  await page.goto('/wall-baduk');
  // 로비 타이틀 확인
  await expect(page.locator('h1')).toContainText('벽바둑(2인)');
}

/**
 * 로그인 없이 방 입장 뷰로 이동
 */
async function goToJoinView(page) {
  await goToLobby(page);
  await page.getByRole('button', { name: '방 입장하기' }).click();
  await expect(page.locator('h2')).toContainText('방 입장하기');
}

// ─────────────────────────────────────────
// 테스트
// ─────────────────────────────────────────

test.describe('벽바둑2', () => {

  // ── 1. 로비 렌더링 ──────────────────────
  test('로비 화면이 열린다', async ({ page }) => {
    await goToLobby(page);

    // 버튼 두 개 존재 확인
    await expect(page.getByRole('button', { name: '방 만들기' })).toBeVisible();
    await expect(page.getByRole('button', { name: '방 입장하기' })).toBeVisible();

    // 게임 정보 (인원, 보드, 실시간)
    await expect(page.getByText('7×7')).toBeVisible();
    await expect(page.getByText('실시간')).toBeVisible();
  });

  // ── 2. 방 만들기는 로그인 없이 접근 시 로그인 프롬프트 표시 ──
  test('비로그인 상태에서 방 만들기 클릭 시 로그인 안내 모달이 뜬다', async ({ page }) => {
    await goToLobby(page);
    await page.getByRole('button', { name: '방 만들기' }).click();
    // 로그인 프롬프트 모달 확인
    await expect(page.getByText('로그인이 필요합니다')).toBeVisible();
    // 취소 버튼으로 닫기
    await page.getByRole('button', { name: '취소' }).click();
    await expect(page.getByText('로그인이 필요합니다')).not.toBeVisible();
  });

  // ── 3. 방 입장 뷰 UI 확인 ──────────────
  test('방 입장 뷰 — 방 코드 + 닉네임 입력란이 렌더링된다', async ({ page }) => {
    await goToJoinView(page);

    await expect(page.locator('input.wb-input-code')).toBeVisible();
    await expect(page.locator('input[placeholder*="이름 입력"]')).toBeVisible();
    await expect(page.getByRole('button', { name: '입장하기' })).toBeVisible();
  });

  // ── 4. 방 입장: 빈 코드로 제출 시 에러 ──
  test('방 입장 — 코드 없이 입장 시 에러 메시지를 표시한다', async ({ page }) => {
    await goToJoinView(page);

    // 코드 없이 버튼 클릭
    await page.getByRole('button', { name: '입장하기' }).click();
    await expect(page.locator('.wb-error')).toContainText('방 코드를 입력해주세요');
  });

  // ── 5. 방 입장: 코드 있고 이름 없으면 에러 ──
  test('방 입장 — 이름 없이 입장 시 에러 메시지를 표시한다', async ({ page }) => {
    await goToJoinView(page);

    await page.locator('input.wb-input-code').fill('ABCDEF');
    await page.getByRole('button', { name: '입장하기' }).click();
    await expect(page.locator('.wb-error')).toContainText('이름을 입력해주세요');
  });

  // ── 6. 뒤로 버튼 ──────────────────────
  test('방 입장 뷰에서 뒤로 버튼을 누르면 로비로 돌아간다', async ({ page }) => {
    await goToJoinView(page);

    await page.getByRole('button', { name: '← 뒤로' }).click();
    await expect(page.locator('h1')).toContainText('벽바둑(2인)');
    await expect(page.getByRole('button', { name: '방 만들기' })).toBeVisible();
  });

  // ── 7. 규칙 모달 ──────────────────────
  test('규칙 버튼을 누르면 규칙 모달이 열린다', async ({ page }) => {
    await goToLobby(page);

    // 규칙 버튼 (📖 텍스트)
    await page.locator('.wb-rules-btn').click();
    // 모달이 나타났는지 — 모달 컨테이너 또는 닫기 버튼 확인
    await expect(page.locator('.wb-modal-overlay, .wb-rules-modal')).toBeVisible();
  });

  // ── 8. 홈으로 버튼 ────────────────────
  test('홈으로 버튼을 누르면 / 경로로 이동한다', async ({ page }) => {
    await goToLobby(page);

    await page.getByRole('button', { name: '← 홈으로' }).click();
    await expect(page).toHaveURL('/');
  });

  // ── 9. 방 코드 대문자 자동 변환 ────────
  test('방 입장 뷰 — 코드 입력 시 소문자가 자동으로 대문자 변환된다', async ({ page }) => {
    await goToJoinView(page);

    const codeInput = page.locator('input.wb-input-code');
    await codeInput.fill('abcdef');
    await expect(codeInput).toHaveValue('ABCDEF');
  });

  // ── 10. Supabase 연결 필요 테스트 — 존재하지 않는 방 코드로 입장 시도 ──
  test('존재하지 않는 방 코드로 입장 시 에러가 표시된다', async ({ page }) => {
    await goToJoinView(page);

    await page.locator('input.wb-input-code').fill('ZZZZZZ');
    await page.locator('input[placeholder*="이름 입력"]').fill('테스터');
    await page.getByRole('button', { name: '입장하기' }).click();

    // 로딩 후 에러 메시지 (Supabase 응답 대기)
    await expect(page.locator('.wb-error')).toBeVisible({ timeout: 10000 });
    // 방을 찾을 수 없거나 네트워크 에러
    await expect(page.locator('.wb-error')).not.toBeEmpty();
  });

  // ── 11. 두 브라우저 컨텍스트 — 로그인 후 방 생성 → 대기실 진입 (Supabase 필요) ──
  test.describe('로그인 필요 — 방 생성 흐름', () => {
    /**
     * 이 테스트는 실제 Supabase + 로그인 계정이 필요합니다.
     * CI 없이 로컬에서만 실행하세요.
     * VITE_TEST_LOGIN_ID, VITE_TEST_LOGIN_PW 환경변수가 있으면 실행,
     * 없으면 skip합니다.
     */
    test('로그인 후 방 만들기 → 대기실 화면에 방 코드가 표시된다', async ({ page }) => {
      const loginId = process.env.VITE_TEST_LOGIN_ID;
      const loginPw = process.env.VITE_TEST_LOGIN_PW;
      if (!loginId || !loginPw) {
        test.skip(true, 'VITE_TEST_LOGIN_ID/PW 환경변수 없음 — skip');
        return;
      }

      // 로그인
      await page.goto('/login');
      await page.locator('input[type="text"], input[name="id"], input[placeholder*="아이디"]').first().fill(loginId);
      await page.locator('input[type="password"]').fill(loginPw);
      await page.locator('button[type="submit"], button:has-text("로그인")').first().click();
      // 로그인 완료 후 홈 도달 대기
      await expect(page).toHaveURL('/', { timeout: 8000 });

      // 벽바둑 로비로 이동
      await page.goto('/wall-baduk');
      await page.getByRole('button', { name: '방 만들기' }).click();

      // 방 만들기 뷰
      await expect(page.locator('h2')).toContainText('방 만들기');
      await page.locator('input.wb-input').fill('테스터흑');
      await page.getByRole('button', { name: '방 만들기' }).click();

      // 대기실 화면 확인
      await expect(page.locator('.wb-room-code')).toBeVisible({ timeout: 10000 });
      const code = await page.locator('.wb-room-code').textContent();
      expect(code).toMatch(/^[A-Z2-9]{6}$/);

      // 방 코드 복사 버튼
      await page.locator('.wb-copy-btn').click();
      await expect(page.locator('.wb-copy-btn')).toContainText('복사됨!');

      // 플레이어 슬롯: 나 혼자 (1/2)
      await expect(page.locator('.wb-player-count')).toContainText('1 / 2');

      // 나가기
      await page.getByRole('button', { name: '방 삭제하고 나가기' }).click();
      await expect(page.locator('h1')).toContainText('벽바둑(2인)');
    });

    test('두 플레이어가 같은 방에 입장하면 게임 시작 버튼이 활성화된다', async ({ browser }) => {
      const loginId = process.env.VITE_TEST_LOGIN_ID;
      const loginPw = process.env.VITE_TEST_LOGIN_PW;
      if (!loginId || !loginPw) {
        test.skip(true, 'VITE_TEST_LOGIN_ID/PW 환경변수 없음 — skip');
        return;
      }

      // --- context1: 호스트 (로그인 필요) ---
      const ctx1 = await browser.newContext();
      const host = await ctx1.newPage();

      await host.goto('/login');
      await host.locator('input[type="text"], input[name="id"], input[placeholder*="아이디"]').first().fill(loginId);
      await host.locator('input[type="password"]').fill(loginPw);
      await host.locator('button[type="submit"], button:has-text("로그인")').first().click();
      await expect(host).toHaveURL('/', { timeout: 8000 });

      await host.goto('/wall-baduk');
      await host.getByRole('button', { name: '방 만들기' }).click();
      await host.locator('input.wb-input').fill('호스트');
      await host.getByRole('button', { name: '방 만들기' }).click();

      // 방 코드 추출
      const codeEl = host.locator('.wb-room-code');
      await expect(codeEl).toBeVisible({ timeout: 10000 });
      const roomCode = await codeEl.textContent();

      // --- context2: 게스트 (로그인 불필요) ---
      const ctx2 = await browser.newContext();
      const guest = await ctx2.newPage();
      await guest.goto('/wall-baduk');
      await guest.getByRole('button', { name: '방 입장하기' }).click();
      await guest.locator('input.wb-input-code').fill(roomCode.trim());
      await guest.locator('input[placeholder*="이름 입력"]').fill('게스트');
      await guest.getByRole('button', { name: '입장하기' }).click();

      // 게스트 대기실 진입 확인
      await expect(guest.locator('.wb-room-code')).toBeVisible({ timeout: 10000 });

      // 호스트 화면에서 플레이어 2명 확인 후 게임 시작 버튼 활성화 대기
      await expect(host.locator('.wb-player-count')).toContainText('2 / 2', { timeout: 10000 });
      const startBtn = host.getByRole('button', { name: '게임 시작' });
      await expect(startBtn).toBeEnabled({ timeout: 5000 });

      // 호스트가 게임 시작
      await startBtn.click();

      // 양쪽 화면 모두 배치 단계 배너 확인
      await expect(host.locator('.wb-phase-banner')).toContainText('배치 단계', { timeout: 10000 });
      await expect(guest.locator('.wb-phase-banner')).toContainText('배치 단계', { timeout: 10000 });

      // 정리
      await ctx1.close();
      await ctx2.close();
    });

    test('배치 단계 — 흑(호스트) 플레이어가 셀을 클릭하면 말이 배치된다', async ({ browser }) => {
      const loginId = process.env.VITE_TEST_LOGIN_ID;
      const loginPw = process.env.VITE_TEST_LOGIN_PW;
      if (!loginId || !loginPw) {
        test.skip(true, 'VITE_TEST_LOGIN_ID/PW 환경변수 없음 — skip');
        return;
      }

      // --- 셋업: 두 플레이어 입장 + 게임 시작 ---
      const ctx1 = await browser.newContext();
      const host = await ctx1.newPage();

      await host.goto('/login');
      await host.locator('input[type="text"], input[name="id"], input[placeholder*="아이디"]').first().fill(loginId);
      await host.locator('input[type="password"]').fill(loginPw);
      await host.locator('button[type="submit"], button:has-text("로그인")').first().click();
      await expect(host).toHaveURL('/', { timeout: 8000 });

      await host.goto('/wall-baduk');
      await host.getByRole('button', { name: '방 만들기' }).click();
      await host.locator('input.wb-input').fill('흑플레이어');
      await host.getByRole('button', { name: '방 만들기' }).click();

      const codeEl = host.locator('.wb-room-code');
      await expect(codeEl).toBeVisible({ timeout: 10000 });
      const roomCode = await codeEl.textContent();

      const ctx2 = await browser.newContext();
      const guest = await ctx2.newPage();
      await guest.goto('/wall-baduk');
      await guest.getByRole('button', { name: '방 입장하기' }).click();
      await guest.locator('input.wb-input-code').fill(roomCode.trim());
      await guest.locator('input[placeholder*="이름 입력"]').fill('백플레이어');
      await guest.getByRole('button', { name: '입장하기' }).click();

      await expect(host.locator('.wb-player-count')).toContainText('2 / 2', { timeout: 10000 });
      await host.getByRole('button', { name: '게임 시작' }).click();

      // --- 배치 단계 진입 확인 ---
      await expect(host.locator('.wb-phase-banner')).toContainText('배치 단계', { timeout: 10000 });

      // 흑 플레이어(호스트)가 첫 번째 셀 클릭
      // 배치 단계에서는 비어 있는 셀이 클릭 가능 (.wb-cell.clickable)
      const clickableCells = host.locator('.wb-cell.clickable');
      await expect(clickableCells.first()).toBeVisible({ timeout: 5000 });
      await clickableCells.first().click();

      // 원형 말 2개는 시작 위치에 미리 놓여 있음
      await expect(host.locator('.wb-piece.black.circle')).toHaveCount(2);
      // 클릭 후 흑 사각 말이 1개 놓였는지 확인
      await expect(host.locator('.wb-piece.black.square')).toHaveCount(1, { timeout: 8000 });

      // 정리
      await ctx1.close();
      await ctx2.close();
    });
  });
});
