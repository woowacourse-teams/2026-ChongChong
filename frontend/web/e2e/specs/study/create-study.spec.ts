import { randomUUID } from 'node:crypto';
import { test, expect } from '../../fixtures/test';

test('로그인한 사용자가 스터디를 만들면 리드로 등록되고 새로고침 후에도 유지된다', async ({
  authenticatedPage: page,
}) => {
  const name = `E2E-${randomUUID().slice(0, 8)}`;
  const description = 'E2E 테스트에서 생성한 스터디입니다.';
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
  expect(studyId).toEqual(expect.any(Number));
  await expect(page).toHaveURL(`/studies/${studyId}`);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByText('E2E테스터 · 리드', { exact: true })).toBeVisible();

  // Reload drops the in-memory token; a real refresh must restore the persisted study.
  await page.reload();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByText('E2E테스터 · 리드', { exact: true })).toBeVisible();
});
