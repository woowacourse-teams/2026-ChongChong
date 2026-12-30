import useFocusCommentId from '../../../shared/modules/comments/useFocusCommentId';
import CommentsPanel from '../../../shared/widgets/comments/CommentsPanel';
import { Heading } from '../../../shared/ui/Typography';
import { usePostHog } from '@posthog/react';
import AttachmentList from '../../../shared/widgets/attachments/AttachmentList';
import type { CSSProperties } from 'react';
import type { CSSObject } from '@emotion/react';
import { useSuspenseQuery } from '@tanstack/react-query';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import assignmentIcon from '../../../shared/assets/assign-green.webp';
import linkIcon from '../../../shared/assets/link-green.svg';
import profileIcon from '../../../shared/assets/unknown-profile.svg';
import { formatSubmittedAt } from '../../../shared/utils/formatDate';
import { tokens, typography } from '../../../styles/global';
import assignmentQueries from '../queries';
import InfoCard from './InfoCard';

const articleStyle = {
  display: 'flex',
  flexDirection: 'column',
  paddingTop: tokens.spacing[8],
} satisfies CSSProperties;

const submitterStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: tokens.spacing[3],
} satisfies CSSProperties;

const profileStyle = {
  width: '28px',
  height: '28px',
  flex: '0 0 28px',
} satisfies CSSProperties;

const submitterInfoStyle = {
  display: 'flex',
  minWidth: 0,
  flexDirection: 'column',
} satisfies CSSProperties;

const submitterNameStyle = {
  margin: 0,
  overflow: 'hidden',
  color: tokens.text.primary,
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} satisfies CSSProperties;

const submittedAtStyle = {
  ...typography.footnote,
  color: tokens.text.muted,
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

export default function AssignmentSubmissionDetailContent() {
  const focusCommentId = useFocusCommentId();
  const posthog = usePostHog();
  const { studyId, assignmentId, submissionId } = useIntegerParams([
    'studyId',
    'assignmentId',
    'submissionId',
  ]);

  const { data: submission } = useSuspenseQuery(
    assignmentQueries.submissionDetail(studyId, assignmentId, submissionId),
  );

  const href = submission.link?.startsWith('http') ? submission.link : `https://${submission.link}`;

  return (
    <article css={articleStyle} aria-labelledby="submission-member-name">
      <header css={submitterStyle}>
        <img src={profileIcon} alt="" aria-hidden="true" css={profileStyle} />

        <div css={submitterInfoStyle}>
          <Heading variant="body" level={2} id="submission-member-name" css={submitterNameStyle}>
            {submission.name}
          </Heading>
          {submission.createdAt && (
            <time css={submittedAtStyle} dateTime={submission.createdAt}>
              {formatSubmittedAt(submission.createdAt)}
            </time>
          )}
        </div>
      </header>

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
                  location: 'submission_detail',
                  file_id: file.fileId,
                  mime_type: file.contentType,
                  file_size_bytes: file.size,
                })
              }
            />
          </InfoCard>
        )}
      </div>
      {submission.createdAt && (
        <CommentsPanel
          key={`submission-${studyId}-${assignmentId}-${submissionId}`}
          target={{ type: 'submission', studyId, assignmentId, submissionId }}
          title="제출물 댓글"
          focusCommentId={focusCommentId}
        />
      )}
    </article>
  );
}
