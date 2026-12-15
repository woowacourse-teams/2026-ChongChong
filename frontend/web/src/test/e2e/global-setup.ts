import { request } from '@playwright/test';
import { SERVER_URL } from './constants';

export default async function globalSetup() {
  await verifyBackendIsReady();
}

async function verifyBackendIsReady() {
  const api = await request.newContext({ baseURL: SERVER_URL, timeout: 10_000 });
  try {
    const response = await api.get('/actuator/health');
    if (!response.ok()) throw new Error(`health 응답: HTTP ${response.status()}`);
    const health = await response.json();
    if (health.status !== 'UP') throw new Error('health status가 UP이 아닙니다.');
  } catch (cause) {
    throw new Error(
      `로컬 백엔드를 확인하세요: ${SERVER_URL}/actuator/health. 실행 방법은 frontend/README.md를 참고하세요.`,
      { cause },
    );
  } finally {
    await api.dispose();
  }
}
