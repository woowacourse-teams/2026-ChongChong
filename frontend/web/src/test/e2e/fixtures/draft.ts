import type { Page } from '@playwright/test';

export async function readDraft(page: Page, key: string) {
  return page.evaluate((storageKey) => {
    const value = localStorage.getItem(storageKey);
    return value === null ? null : JSON.parse(value);
  }, key);
}

export async function waitForProfileId(page: Page): Promise<number> {
  const response = await page.waitForResponse('**/api/users/me');
  const { userId } = await response.json();
  if (!Number.isSafeInteger(userId)) throw new Error('사용자 ID를 확인할 수 없습니다.');
  return userId;
}
