import { useClearDraft } from '../../../shared/modules/drafts/FormDraft';
import CommentsPanel from '../../../shared/widgets/comments/CommentsPanel';
import { Heading } from '../../../shared/ui/Typography';
import { usePostHog } from '@posthog/react';
import AttachmentList from '../../../shared/widgets/attachments/AttachmentList';
import type { CSSProperties } from 'react';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import assignmentIcon from '../../../shared/assets/assign-green.webp';
import linkIcon from '../../../shared/assets/link-green.svg';
import Badge from '../../../shared/ui/Badge';
import Button from '../../../shared/ui/Button';
import { formatSubmittedAt } from '../../../shared/utils/formatDate';
import { tokens, typography } from '../../../styles/global';
import { updateAssignmentSubmission } from '../api';
import assignmentQueries from '../queries';
import type { AssignmentSubmissionValue, CompletedAssignment } from '../types';
import AssignmentSubmissionForm from './AssignmentSubmissionForm';
import InfoCard from './InfoCard';
import { ValidationError } from '../../../shared/api/error';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { CSSObject } from '@emotion/react';

interface Props {
  assignmentId: number;
  studyId: number;
  submission: CompletedAssignment;
}

const sectionStyle = {
  display: 'flex',
  flexDirection: 'column',
  marginTop: tokens.spacing[5],
} satisfies CSSProperties;

const sectionTitleStyle = {
  margin: 0,
  color: tokens.text.primary,
} satisfies CSSProperties;

const sectionTitleRowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: tokens.spacing[3],
} satisfies CSSProperties;

const submittedAtStyle = {
  ...typography.footnote,
  marginTop: tokens.spacing[1],
  color: tokens.text.placeholder,
} satisfies CSSProperties;

const cardListStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: tokens.spacing[2],
  marginTop: tokens.spacing[2],
} satisfies CSSProperties;

const linkStyle = {
  display: 'block',
  color: tokens.text.link,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  overflowWrap: 'anywhere',

  '&:hover': {
    opacity: 0.7,
  },
} satisfies CSSObject;

const editButtonStyle = {
  marginTop: tokens.spacing[5],
} satisfies CSSProperties;

export default function CompletedAssignmentSubmission({
  assignmentId,
  studyId,
  submission,
}: Props) {
  const clearDraft = useClearDraft({
    studyId,
    kind: 'submission',
    mode: 'edit',
    targetId: assignmentId,
  });
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const toast = useToast();
  const posthog = usePostHog();

  const href = submission.link?.startsWith('http') ? submission.link : `https://${submission.link}`;

  const { mutate, isPending, error } = useMutation({
    onMutate: () => ({ clearDraft }),
    mutationFn: (values: AssignmentSubmissionValue) =>
      updateAssignmentSubmission(studyId, assignmentId, submission.submissionId, values),

    onSuccess: async (_data, values, draftContext) => {
      draftContext?.clearDraft();
      posthog?.capture('assignment_submission_saved', {
        content_type: 'submission',
        mode: 'edit',
        attachment_count: values.attachmentFileIds?.length ?? 0,
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: assignmentQueries.mySubmission(studyId, assignmentId).queryKey,
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: assignmentQueries.submissionDetail(
            studyId,
            assignmentId,
            submission.submissionId,
          ).queryKey,
          exact: true,
        }),
      ]);

      setIsEditing(false);
    },

    onError: (error) => {
      if (error instanceof ValidationError) return;
      toast.open(<StatusToast status="error" message={error.message} />);
    },
  });

  const fieldErrors = useMemo(() => {
    return error instanceof ValidationError ? error.fieldErrors : {};
  }, [error]);

  return isEditing ? (
    <AssignmentSubmissionForm
      draftScope={{ studyId, kind: 'submission', mode: 'edit', targetId: assignmentId }}
      key={`${studyId}-${assignmentId}-${submission.submissionId}`}
      initialAttachments={submission.attachments}
      initialValues={{ content: submission.content ?? '', link: submission.link ?? '' }}
      isSubmitting={isPending}
      submitLabel="수정하기"
      onSubmit={mutate}
      fieldErrors={fieldErrors}
    />
  ) : (
    <section css={sectionStyle} aria-labelledby="my-submission-title">
      <div css={sectionTitleRowStyle}>
        <Heading variant="title" level={2} id="my-submission-title" css={sectionTitleStyle}>
          내 제출
        </Heading>
        {submission.submissionStatus === 'LATE_SUBMITTED' && (
          <Badge variant="warningSolid" size="status">
            지각 제출
          </Badge>
        )}
      </div>
      <time css={submittedAtStyle} dateTime={submission.createdAt}>
        {formatSubmittedAt(submission.createdAt)}
      </time>

      <div css={cardListStyle}>
        <InfoCard icon={assignmentIcon} title="내용">
          {submission.content ?? ''}
        </InfoCard>

        {submission.link && (
          <InfoCard icon={linkIcon} title="링크">
            <a css={linkStyle} href={href} target="_blank" rel="noreferrer">
              {submission.link}
            </a>
          </InfoCard>
        )}
        {!!submission.attachments?.length && (
          <InfoCard icon={linkIcon} title="첨부 파일">
            <AttachmentList
              attachments={submission.attachments}
              onDownloadTrack={(file) =>
                posthog?.capture('attachment_download_clicked', {
                  content_type: 'submission',
                  location: 'my_submission',
                  file_id: file.fileId,
                  mime_type: file.contentType,
                  file_size_bytes: file.size,
                })
              }
            />
          </InfoCard>
        )}
      </div>

      <CommentsPanel
        target={{
          type: 'submission',
          studyId,
          assignmentId,
          submissionId: submission.submissionId,
        }}
        title="제출물 댓글"
      />

      <Button
        type="button"
        variant="brandSolid"
        size="large"
        css={editButtonStyle}
        onClick={() => setIsEditing(true)}
      >
        편집하기
      </Button>
    </section>
  );
}
