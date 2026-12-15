import { test as base, type APIRequestContext } from '@playwright/test';

export const test = base.extend<{ api: APIRequestContext }>({
  api: async ({ playwright, baseURL }, provideApi) => {
    // 브라우저와 같은 프록시를 사용하지만 쿠키는 독립된 테스트별 컨텍스트다.
    const api = await playwright.request.newContext({
      baseURL: `${baseURL}/api/`,
      timeout: 10_000,
    });
    try {
      await provideApi(api);
    } finally {
      await api.dispose();
    }
  },
});
