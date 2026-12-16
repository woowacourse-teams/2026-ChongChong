import { userTable, userSchemaType } from '../features/user/mocks/db';

function getUserIdentifier(headers: Headers) {
  const token = headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return undefined;

  // Accept legacy numeric test tokens as well as the JWT-shaped development login token.
  let subject = token;
  if (token.includes('.')) {
    try {
      subject = JSON.parse(atob(token.split('.')[1])).sub;
    } catch {
      return undefined;
    }
  }
  const userId = Number(subject);
  return Number.isNaN(userId) ? undefined : userId;
}

export function createMockAccessToken(userId: number) {
  return `${btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: String(userId) }))}.mock`;
}

export function findUserFromHeader(headers: Headers): undefined | userSchemaType {
  const userId = getUserIdentifier(headers);
  if (userId === undefined) return undefined;
  const user = userTable.findFirst((q) => q.where({ id: Number(userId) }));
  return user;
}
