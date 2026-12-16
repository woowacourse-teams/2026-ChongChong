import { useClearDraft } from '../../../shared/modules/drafts/FormDraft';
import { usePostHog } from '@posthog/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ValidationError } from '../../../shared/api/error';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { createAssignmentSubmission } from '../api';
import assignmentQueries from '../queries';
import { isCompletedAssignment } from '../submissionStatus';
import type { AssignmentSubmissionValue, UserAssignmentSubmitDetail } from '../types';
import AssignmentSubmissionForm from './AssignmentSubmissionForm';
import CompletedAssignmentSubmission from './CompletedAssignmentSubmission';

interface Props {
  studyId: number;
  assignmentId: number;
  submission: UserAssignmentSubmitDetail;
}

export default function MyAssignmentSubmission({ studyId, assignmentId, submission }: Props) {
  const clearDraft = useClearDraft({
    studyId,
    kind: 'submission',
    mode: 'create',
    targetId: assignmentId,
  });
  const queryClient = useQueryClient();
  const toast = useToast();
  const posthog = usePostHog();

  const { mutate, isPending, error } = useMutation({
    onMutate: () => ({ clearDraft }),
    mutationFn: (values: AssignmentSubmissionValue) =>
      createAssignmentSubmission(studyId, assignmentId, values),
    onSuccess: async (_data, values, draftContext) => {
      draftContext?.clearDraft();
      posthog?.capture('assignment_submission_saved', {
        content_type: 'submission',
        mode: 'create',
        attachment_count: values.attachmentFileIds?.length ?? 0,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignmentQueries.lists(studyId) }),
        queryClient.invalidateQueries({
          queryKey: assignmentQueries.mySubmission(studyId, assignmentId).queryKey,
        }),
      ]);
    },
    onError: (error) => {
      if (error instanceof ValidationError) return;
      toast.open(<StatusToast message={error.message} status="error" />);
    },
  });

  const fieldErrors = error instanceof ValidationError ? error.fieldErrors : {};

  if (submission.submissionStatus === 'NOT_ASSIGNED') return null;

  return isCompletedAssignment(submission) ? (
    <CompletedAssignmentSubmission
      key={`${studyId}-${assignmentId}-${submission.submissionId}`}
      assignmentId={assignmentId}
      studyId={studyId}
      submission={submission}
    />
  ) : (
    <AssignmentSubmissionForm
      draftScope={{ studyId, kind: 'submission', mode: 'create', targetId: assignmentId }}
      key={`${studyId}-${assignmentId}`}
      isSubmitting={isPending}
      onSubmit={mutate}
      fieldErrors={fieldErrors}
    />
  );
}
