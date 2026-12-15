import { test, expect } from '../../../test/e2e/fixtures/test';

test('로그인 화면에서 카카오 로그인 버튼을 보여준다', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '카카오로 계속하기' })).toBeVisible();
});

test('실제 백엔드가 비인증 사용자에게 CSRF 토큰을 발급한다', async ({ api }) => {
  const response = await api.get('auth/csrf');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    headerName: 'X-XSRF-TOKEN',
    token: expect.any(String),
  });
  const { cookies } = await api.storageState();
  expect(cookies.some((cookie) => cookie.name === 'XSRF-TOKEN' && cookie.value.length > 0)).toBe(
    true,
  );
});

test('세션 없이 보호 페이지에 접근하면 실제 인증 실패 후 로그인으로 이동한다', async ({ page }) => {
  const refreshResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/auth/refresh' &&
      response.request().method() === 'POST',
  );
  await page.goto('/studies');
  expect((await refreshResponse).status()).toBe(401);
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('button', { name: '카카오로 계속하기' })).toBeVisible();
});
