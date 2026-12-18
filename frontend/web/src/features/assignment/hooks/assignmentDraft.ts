import { z } from 'zod';
import { ASSIGNMENT_CONTENT, ASSIGNMENT_FORM_STEPS, ASSIGNMENT_TITLE } from '../constants';

const schema = z.object({
  title: z.string().max(ASSIGNMENT_TITLE.length),
  content: z.string().max(ASSIGNMENT_CONTENT.length),
  submissionMethod: z.string().max(ASSIGNMENT_CONTENT.length),
  closeAt: z.string(),
  remindAts: z.array(z.string()).default([]),
  submitterIds: z.array(z.number().int().positive()).optional(),
  submissionVisibility: z.enum(['ALL_STUDY_MEMBERS', 'LEADER_ONLY']),
  attachments: z.array(z.number().int().positive()).max(10).default([]),
  step: z.enum(ASSIGNMENT_FORM_STEPS).default('내용'),
});

export type AssignmentDraft = z.infer<typeof schema>;

export function deserializeAssignmentDraft(value: string) {
  return schema.parse(JSON.parse(value));
}

export function hasAssignmentDraftContent(draft: AssignmentDraft) {
  return Boolean(
    draft.title.trim() ||
    draft.content.trim() ||
    draft.submissionMethod.trim() ||
    draft.closeAt ||
    draft.remindAts.length ||
    draft.attachments.length ||
    draft.submitterIds !== undefined ||
    draft.submissionVisibility !== 'ALL_STUDY_MEMBERS',
  );
}
