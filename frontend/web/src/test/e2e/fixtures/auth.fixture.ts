import { expect, type Page } from '@playwright/test';
import { test as base } from './api.fixture';

export const test = base.extend<{ authenticatedPage: Page }>({
  authenticatedPage: async ({ page }, providePage) => {
    // page.request shares cookies with this test's browser. The standalone api fixture does not.
    const csrfResponse = await page.request.get('/api/auth/csrf');
    expect(csrfResponse.status(), 'CSRF 발급').toBe(200);
    const csrf = await csrfResponse.json();
    const login = await page.request.post('/api/auth/e2e/session', {
      headers: { [csrf.headerName]: csrf.token },
    });
    expect(login.status(), '백엔드를 전용 DB와 ./gradlew bootE2e로 실행하세요.').toBe(200);
    const { accessToken } = await login.json();
    // Only cleanup uses this bearer token. The app must restore its own token via real refresh.
    const headers = { Authorization: `Bearer ${accessToken}` };

    try {
      await providePage(page);
    } finally {
      await cleanupAccount(page, headers);
    }
  },
});

async function cleanupAccount(page: Page, headers: { Authorization: string }) {
  // This account was created just for this test, so its led studies belong to this test.
  // Querying the server also finds studies created before a failed UI assertion.
  const failures: unknown[] = [];
  try {
    const response = await page.request.get('/api/studies/me', { headers });
    expect(response.status(), '정리할 스터디 조회').toBe(200);
    const { studies } = (await response.json()) as {
      studies: { id: number; role: string }[];
    };
    for (const study of studies.filter((item) => item.role === 'LEADER').reverse()) {
      try {
        const deleted = await page.request.delete(`/api/studies/${study.id}`, { headers });
        expect(deleted.status(), `스터디 ${study.id} 정리`).toBe(204);
      } catch (error) {
        failures.push(error);
      }
    }
  } catch (error) {
    failures.push(error);
  }
  try {
    // Account deletion also removes its sessions through the database foreign keys.
    const deleted = await page.request.delete('/api/users/me', { headers });
    expect(deleted.status(), '테스트 계정과 세션 정리').toBe(204);
  } catch (error) {
    failures.push(error);
  }
  if (failures.length) throw new AggregateError(failures, 'E2E 데이터 정리에 실패했습니다.');
}
