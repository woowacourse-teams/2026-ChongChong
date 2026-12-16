import { z } from 'zod';

export const DRAFT_TTL = 3 * 24 * 60 * 60 * 1000;
export const DRAFT_CLEARED_EVENT = 'chongchong:draft-cleared';

export interface DraftScope {
  studyId: number;
  kind: 'assignment' | 'notice' | 'submission';
  mode: 'create' | 'edit';
  targetId?: number;
}

export const draftAttachmentSchema = z.object({
  fileId: z.number().int().positive(),
  originalFileName: z.string(),
  contentType: z.string(),
  size: z.number().nonnegative(),
  sortOrder: z.number().int().nonnegative(),
});
export type DraftAttachment = z.infer<typeof draftAttachmentSchema>;
export interface DraftData<T> {
  values: T;
  attachments: DraftAttachment[];
}

export function createDraftKey(userId: string, scope: DraftScope) {
  return `chongchong:draft:v1:${userId}:${scope.studyId}:${scope.kind}:${scope.mode}:${scope.targetId ?? 'new'}`;
}

// Keep the browser storage dependency here so forms do not depend on a storage engine.
export const draftStorage = {
  read<T>(key: string, schema: z.ZodType<T>, now = Date.now()): DraftData<T> | null {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      const saved = z
        .object({
          version: z.literal(1),
          savedAt: z.number().finite(),
          values: schema,
          attachments: z.array(draftAttachmentSchema),
        })
        .parse(JSON.parse(raw));
      if (now - saved.savedAt >= DRAFT_TTL || saved.savedAt > now) {
        localStorage.removeItem(key);
        return null;
      }
      return { values: saved.values, attachments: saved.attachments };
    } catch (error) {
      localStorage.removeItem(key);
      throw error;
    }
  },
  write<T>(key: string, data: DraftData<T>, now = Date.now()) {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        savedAt: now,
        values: data.values,
        attachments: data.attachments.map((attachment) => draftAttachmentSchema.parse(attachment)),
      }),
    );
  },
  remove(key: string) {
    // Notify first so a pending timer cannot resurrect submitted data even if removal fails.
    window.dispatchEvent(new CustomEvent(DRAFT_CLEARED_EVENT, { detail: key }));
    localStorage.removeItem(key);
  },
};
