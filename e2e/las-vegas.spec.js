import { test, expect } from '@playwright/test';

test.describe('라스베가스', () => {
  // /mini-arcade 접속 시 라스베가스 게임 카드 표시
  test('/mini-arcade 접속 시 라스베가스 게임 카드 표시', async ({ page }) => {
    await page.goto('/mini-arcade');
    await expect(page.locator('body')).toBeVisible();

    // 로비 화면: 미니게임 목록이 보여야 함
    await expect(page.locator('.tg-direct-grid, .tg-game-grid').first()).toBeVisible();

    // 라스베가스 카드 존재 확인
    const lasVegasCard = page.locator('.tg-direct-card, .tg-game-card').filter({ hasText: '라스베가스' });
    await expect(lasVegasCard.first()).toBeVisible();
  });

  // ── 한 기기 모드 ──
  test.describe('한 기기 모드', () => {
    test.use({ viewport: { width: 375, height: 740 } });

    test.beforeEach(async ({ page }) => {
      await page.goto('/mini-arcade/lasvegas');
      await page.evaluate(() => localStorage.removeItem('lasvegas-local'));
      await page.reload();
    });

    test('로비의 한 기기 버튼으로 이동', async ({ page }) => {
      await page.goto('/mini-arcade');
      // 라스베가스 카드는 다른 게임 카드처럼 눌러도 이동하지 않음
      await page.locator('.tg-direct-card', { hasText: '라스베가스' }).click();
      await expect(page).toHaveURL(/\/mini-arcade$/);
      await page.locator('.tg-local-btn').click();
      await expect(page).toHaveURL(/\/mini-arcade\/lasvegas$/);
      await expect(page.locator('.lvl-setup')).toBeVisible();
    });

    test('굴리기 → 미리보기 → 배치 → 새로고침 후 복원', async ({ page }) => {
      await page.locator('.lvl-count-btn', { hasText: '2명' }).click();
      await page.locator('.lvl-btn-big', { hasText: '게임 시작' }).click();

      // 카지노 6개가 모바일 한 화면 안에 보임
      const casinos = page.locator('.lvl-casino');
      await expect(casinos).toHaveCount(6);
      const last = await casinos.nth(5).boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(740);

      // 금액은 숨김
      await expect(page.locator('.lvl-chip-money').first()).toHaveText('💰 ••••');

      await page.locator('.lvl-action button', { hasText: '주사위 굴리기' }).click();
      await page.locator('.lvl-face').first().click();
      await expect(page.locator('.lvl-casino-target')).toHaveCount(1);
      await expect(page.locator('.lvl-preview')).toContainText('카지노에');

      const deckBefore = await page.locator('.lvl-deck').textContent();
      await page.locator('.lvl-preview button', { hasText: '놓기' }).click();
      await expect(page.locator('.lvl-place')).toHaveCount(1);

      // 다음 사람이 굴린 상태에서 새로고침 → 같은 결과가 복원되어야 함
      await page.locator('.lvl-action button', { hasText: '주사위 굴리기' }).click();
      const rollBefore = await page.locator('.lvl-roll').textContent();
      const savedBefore = await page.evaluate(() => localStorage.getItem('lasvegas-local'));

      await page.reload();
      await page.locator('.lvl-resume button', { hasText: '이어하기' }).click();
      await expect(page.locator('.lvl-roll')).toHaveText(rollBefore);
      await expect(page.locator('.lvl-deck')).toHaveText(deckBefore);
      const savedAfter = await page.evaluate(() => localStorage.getItem('lasvegas-local'));
      expect(JSON.parse(savedAfter).game.deck).toEqual(JSON.parse(savedBefore).game.deck);
      expect(JSON.parse(savedAfter).game.current_roll).toEqual(JSON.parse(savedBefore).game.current_roll);
    });

    test('3인 중립 주사위로 4라운드 완주', async ({ page }) => {
      test.setTimeout(120000);
      await page.locator('.lvl-count-btn', { hasText: '3명' }).click();
      await page.locator('.lvl-toggle').click();
      await expect(page.locator('.lvl-toggle input')).toBeChecked();
      await page.locator('.lvl-btn-big', { hasText: '게임 시작' }).click();
      await expect(page.locator('.lvl-notice')).toContainText('흰 주사위 2개');

      // 주사위 굴리는 연출을 끄고 빠르게 진행 (동작 줄이기 설정이면 바로 결과)
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (let round = 1; round <= 4; round++) {
        while (await page.locator('.lvl-board').isVisible()) {
          await page.locator('.lvl-action button', { hasText: '주사위 굴리기' }).click();
          await page.locator('.lvl-face').first().click();
          await page.locator('.lvl-preview button', { hasText: '놓기' }).click();
        }
        await expect(page.locator('.lvl-title')).toHaveText(`${round}라운드 정산`);
        await page.locator('.lvl-actions .lvl-btn-big').click();
      }
      await expect(page.locator('.lvl-title')).toHaveText('게임 종료');
      await expect(page.locator('.lvl-rank-row')).toHaveCount(3);
    });
  });

  // 방 입장 화면으로 이동 (로그인 불필요)
  test('방 입장하기 화면으로 이동', async ({ page }) => {
    await page.goto('/mini-arcade');

    // "방 입장하기" 버튼 클릭
    await page.locator('button', { hasText: '방 입장하기' }).click();

    // 방 코드 입력란과 닉네임 입력란이 보여야 함
    await expect(page.locator('input.tg-input-code')).toBeVisible();
    await expect(page.locator('input.tg-input').last()).toBeVisible();
  });

  // 뒤로 버튼으로 로비 복귀
  test('방 입장 화면에서 뒤로 버튼 클릭 시 로비 복귀', async ({ page }) => {
    await page.goto('/mini-arcade');
    await page.locator('button', { hasText: '방 입장하기' }).click();
    await expect(page.locator('input.tg-input-code')).toBeVisible();

    await page.locator('button', { hasText: '← 뒤로' }).click();

    // 로비로 돌아와야 함 — 방 만들기 버튼 재등장
    await expect(page.locator('button', { hasText: '방 만들기' })).toBeVisible();
  });

  // 방 만들기는 로그인 필요 — 미로그인 시 로그인 프롬프트 표시
  test('미로그인 상태에서 방 만들기 클릭 시 로그인 프롬프트 표시', async ({ page }) => {
    await page.goto('/mini-arcade');
    await page.locator('button', { hasText: '방 만들기' }).click();

    // 로그인 모달이 표시되어야 함
    const modal = page.locator('.tg-modal-dialog');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('로그인');
  });

  // 두 플레이어 입장 → 게임 시작 → 주사위 굴리기
  // 이 테스트는 실제 Supabase 연결이 필요하므로 로그인 후 방 생성 / 입장 흐름을 시뮬레이션
  test('두 플레이어 입장 → 게임 시작 → 주사위 굴리기', async ({ browser }) => {
    // context1: 방 생성 (로그인 필요 — test 계정 사용)
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();

    // 로그인
    await page1.goto('/login');
    const loginIdInput = page1.locator('input[type="text"], input[placeholder*="아이디"], input[placeholder*="ID"]').first();
    const loginPwInput = page1.locator('input[type="password"]').first();

    // test 계정으로 로그인 (CLAUDE.md: test/admin 계정 존재)
    await loginIdInput.fill('test');
    await loginPwInput.fill('test');
    await page1.locator('button[type="submit"], button:has-text("로그인")').first().click();

    // 로그인 성공 후 mini-arcade 이동
    await page1.goto('/mini-arcade');

    // 방 만들기 클릭 → create 화면
    const createBtn = page1.locator('button', { hasText: '방 만들기' });
    await expect(createBtn).toBeVisible({ timeout: 5000 });
    await createBtn.click();

    // 로그인된 경우 create 화면으로 이동
    const nameInput1 = page1.locator('input.tg-input');
    await nameInput1.fill('플레이어1');
    await page1.locator('button', { hasText: '방 만들기' }).last().click();

    // 대기실 진입 확인 — 방 코드 표시
    const roomCodeEl = page1.locator('.tg-room-code');
    await expect(roomCodeEl).toBeVisible({ timeout: 10000 });
    const roomCode = await roomCodeEl.textContent();
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    // context2: 방 입장
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    await page2.goto('/mini-arcade');
    await page2.locator('button', { hasText: '방 입장하기' }).click();

    await page2.locator('input.tg-input-code').fill(roomCode);
    await page2.locator('input.tg-input').last().fill('플레이어2');
    await page2.locator('button', { hasText: '입장하기' }).click();

    // 대기실 진입 확인
    await expect(page2.locator('.tg-room-code')).toBeVisible({ timeout: 10000 });

    // page1에서 라스베가스 선택
    await page1.locator('.tg-game-card', { hasText: '라스베가스' }).click();
    await expect(page1.locator('.tg-game-card-selected', { hasText: '라스베가스' })).toBeVisible();

    // 게임 시작
    await page1.locator('button.tg-btn-start').click();

    // 두 페이지 모두 게임 진행 화면 진입 확인 (lv-wrap 렌더)
    await expect(page1.locator('.lv-wrap')).toBeVisible({ timeout: 15000 });
    await expect(page2.locator('.lv-wrap')).toBeVisible({ timeout: 15000 });

    // 첫 번째 차례 플레이어 화면에서 주사위 굴리기 버튼 확인
    // 어느 쪽이 첫 차례인지 확정할 수 없으므로 양쪽 중 하나에 버튼이 있어야 함
    const rollBtn1 = page1.locator('button.lv-roll-btn');
    const rollBtn2 = page2.locator('button.lv-roll-btn');

    const hasRoll1 = await rollBtn1.isVisible().catch(() => false);
    const hasRoll2 = await rollBtn2.isVisible().catch(() => false);
    expect(hasRoll1 || hasRoll2).toBe(true);

    // 주사위 굴리기
    if (hasRoll1) {
      await rollBtn1.click();
      // 카지노 선택 버튼 등장 확인
      await expect(page1.locator('.lv-dice-result')).toBeVisible({ timeout: 5000 });
    } else {
      await rollBtn2.click();
      await expect(page2.locator('.lv-dice-result')).toBeVisible({ timeout: 5000 });
    }

    await context1.close();
    await context2.close();
  });
});
