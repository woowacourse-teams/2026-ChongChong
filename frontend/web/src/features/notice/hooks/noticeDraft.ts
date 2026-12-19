import z from 'zod';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';

export const noticeDraftSchema = z.object({
  title: z.string().max(NOTICE_TITLE.length),
  content: z.string().max(NOTICE_CONTENT.length),
  remindAts: z.array(z.string()).nullish(),
  attachments: z.array(z.number().int().positive()).max(10).default([]),
});

export function deserializeNoticeDraft(value: string) {
  return noticeDraftSchema.parse(JSON.parse(value));
}

export type NoticeDraft = z.infer<typeof noticeDraftSchema>;

export function hasNoticeDraftContent(draft: {
  title: string;
  content: string;
  remindAts?: string[] | null;
  attachments?: number[];
}) {
  return Boolean(
    draft.title.trim() ||
    draft.content.trim() ||
    draft.remindAts?.length ||
    draft.attachments?.length,
  );
}
