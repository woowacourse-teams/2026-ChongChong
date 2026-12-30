import type { Page } from '@playwright/test';

export async function readDraft(page: Page, key: string) {
  return page.evaluate((storageKey) => {
    const value = localStorage.getItem(storageKey);
    return value === null ? null : JSON.parse(value);
  }, key);
}
