import z from 'zod';
import type { Member, MemberResponse } from './types';

const memberSchema = z.object({
  id: z.number(),
  name: z.string(),
  profileImage: z.string().nullable(),
  role: z.enum(['LEADER', 'MEMBER']),
}) satisfies z.ZodType<Member>;

const memberResponseSchema = z.object({
  maxMemberCount: z.number(),
  nowMemberCount: z.number(),
  members: z.array(memberSchema),
}) satisfies z.ZodType<MemberResponse>;

export function isMemberResponse(data: unknown): data is MemberResponse {
  return memberResponseSchema.safeParse(data).success;
}
