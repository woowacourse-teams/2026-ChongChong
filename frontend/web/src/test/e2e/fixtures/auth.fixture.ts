import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

interface TestUser {
  cookies: Awaited<ReturnType<BrowserContext['cookies']>>;
}

interface AuthFixtures {
  userA: TestUser;
  userB: TestUser;
  login: (user: TestUser) => Promise<void>;
  authenticatedPage: Page;
}

export const test = base.extend<AuthFixtures>({
  userA: createTestUser,
  userB: createTestUser,
  login: async ({ page }, provide) => {
    const context = page.context();
    let currentUser: TestUser | undefined;

    await provide(async (user) => {
      if (currentUser) currentUser.cookies = await context.cookies();
      await context.clearCookies();
      await context.addCookies(user.cookies);
      currentUser = user;
    });
  },
  authenticatedPage: async ({ page, userA, login }, provide) => {
    await login(userA);
    await provide(page);
  },
});

async function createTestUser(
  { page }: { page: Page },
  provide: (user: TestUser) => Promise<void>,
) {
  const csrfResponse = await page.request.get('/api/auth/csrf');
  const csrf = await csrfResponse.json();
  const login = await page.request.post('/api/auth/e2e/session', {
    headers: { [csrf.headerName]: csrf.token },
  });
  const { accessToken } = await login.json();
  const headers = { Authorization: `Bearer ${accessToken}` };

  try {
    const cookies = await page.context().cookies();
    await page.context().clearCookies();
    await provide({ cookies });
  } finally {
    await cleanupAccount(page, headers);
  }
}

async function cleanupAccount(page: Page, headers: { Authorization: string }) {
  await deleteLeadStudies(page, headers);
  await deleteAccount(page, headers);
}

async function deleteLeadStudies(page: Page, headers: { Authorization: string }) {
  const response = await page.request.get('/api/studies/me', { headers });
  expect(response.status(), '정리할 스터디 조회').toBe(200);
  const { studies } = (await response.json()) as {
    studies: { id: number; role: string }[];
  };

  for (const study of studies.filter((item) => item.role === 'LEADER')) {
    const deleted = await page.request.delete(`/api/studies/${study.id}`, { headers });
    expect(deleted.status(), `스터디 ${study.id} 정리`).toBe(204);
  }
}

async function deleteAccount(page: Page, headers: { Authorization: string }) {
  const deleted = await page.request.delete('/api/users/me', { headers });
  expect(deleted.status(), '테스트 계정과 세션 정리').toBe(204);
}
