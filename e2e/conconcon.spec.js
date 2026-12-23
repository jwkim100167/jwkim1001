import { test, expect } from '@playwright/test';

/** 방 입장 (로그인 없이 초대 코드로) */
async function joinRoom(browser, roomCode, name) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/mini-arcade?code=${roomCode}`);
  await page.locator('input.tg-input').last().fill(name);
  await page.locator('button', { hasText: '입장하기' }).click();
  await expect(page.locator('.tg-room-code')).toBeVisible({ timeout: 10000 });
  return page;
}

test.describe('콘콘콘', () => {
  test('/mini-arcade 로비에 콘콘콘 카드가 보인다', async ({ page }) => {
    await page.goto('/mini-arcade');
    const card = page.locator('.tg-direct-card', { hasText: '콘콘콘' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('콘 3개를 먼저 모아라!');
  });

  // 실제 Supabase 연결과 test 계정이 필요 (las-vegas.spec.js 와 같은 방식)
  test('2명이면 시작 불가 → 3명이면 시작, 중앙 콘 5개', async ({ browser }) => {
    test.setTimeout(60000);
    const context1 = await browser.newContext();
    const host = await context1.newPage();
    await host.goto('/login');
    await host.locator('input[type="text"], input[placeholder*="아이디"], input[placeholder*="ID"]').first().fill('test');
    await host.locator('input[type="password"]').first().fill('test');
    await host.locator('button[type="submit"], button:has-text("로그인")').first().click();

    await host.goto('/mini-arcade');
    await host.locator('button', { hasText: '방 만들기' }).click();
    await host.locator('input.tg-input').fill('방장');
    await host.locator('button', { hasText: '방 만들기' }).last().click();
    const roomCode = (await host.locator('.tg-room-code').textContent({ timeout: 10000 }))?.trim();
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    const p2 = await joinRoom(browser, roomCode, '둘째');

    // 2명: 시작 버튼 비활성
    await host.locator('.tg-game-card', { hasText: '콘콘콘' }).click();
    const startBtn = host.locator('button.tg-btn-start');
    await expect(startBtn).toBeDisabled();
    await expect(startBtn).toContainText('3~5명');

    // 3명: 시작 가능
    const p3 = await joinRoom(browser, roomCode, '셋째');
    await expect(startBtn).toBeEnabled({ timeout: 10000 });
    await startBtn.click();

    for (const page of [host, p2, p3]) {
      await expect(page.locator('.cc-wrap')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('.cc-center-count')).toHaveText('×5');
      await expect(page.locator('.cc-seat')).toHaveCount(3);
    }

    // 카운트다운이 끝나면 선택 가능 → 중앙 선택 시 다른 화면에서도 중앙 콘이 줄어듦
    await expect(host.locator('.cc-big-pick')).toBeVisible({ timeout: 6000 });
    await host.locator('.cc-center').click();
    await expect(p2.locator('.cc-center-count')).toHaveText('×4', { timeout: 5000 });
    await expect(host.locator('.cc-seat.is-me .cc-slot.is-filled')).toHaveCount(1, { timeout: 5000 });

    // 정리: 방장이 나가면 방이 삭제됨
    await host.locator('.cc-text-btn', { hasText: '나가기' }).click();
    await host.locator('.cc-btn-danger', { hasText: '확인' }).click();
  });
});
