import { getAccessToken } from '../../../features/login/accessToken';
import { createDraftKey, type DraftScope } from './storage';

// This only namespaces local data. Authorization always remains the server's responsibility.
export function getDraftUserId(): string | null {
  try {
    const payload = getAccessToken()?.split('.')[1];
    if (!payload) return null;
    const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      sub?: unknown;
    };
    return typeof sub === 'string' && /^[1-9]\d*$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

export function getDraftKey(scope: DraftScope) {
  const userId = getDraftUserId();
  return userId ? createDraftKey(userId, scope) : null;
}
