import { existsSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../../.env.e2e.local', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const backendURL = new URL(process.env.E2E_API_URL ?? 'http://localhost:8080');
if (
  !['http:', 'https:'].includes(backendURL.protocol) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(backendURL.hostname) ||
  backendURL.pathname !== '/' ||
  backendURL.search ||
  backendURL.hash ||
  backendURL.username ||
  backendURL.password
) {
  throw new Error(
    'E2E_API_URL은 경로 없는 로컬 API origin이어야 합니다. 예: http://localhost:8080',
  );
}

export const e2eEnv = {
  baseURL: 'http://localhost:3105',
  backendURL: backendURL.origin,
};
