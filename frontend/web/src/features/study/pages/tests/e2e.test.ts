import { expect } from '@playwright/test';
import { test } from '../../../../test/e2e/fixtures/auth.fixture';

test('스터디를 만든다', async ({ authenticatedPage: page }) => {
  const name = 'es-toolkit 원정대';
  const description = 'es-toolkit 이주를 돕습니다';
  const refreshed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/auth/refresh' &&
      response.request().method() === 'POST',
  );
  await page.goto('/studies/new');
  expect((await refreshed).status()).toBe(200);
  await page.getByRole('textbox', { name: '스터디 이름' }).fill(name);
  await page.getByRole('textbox', { name: '스터디 설명' }).fill(description);

  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/studies' && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '스터디 만들기', exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { studyId } = await response.json();
  await expect(page).toHaveURL(`/studies/${studyId}`);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByText('E2E테스터 · 리드', { exact: true })).toBeVisible();
});
