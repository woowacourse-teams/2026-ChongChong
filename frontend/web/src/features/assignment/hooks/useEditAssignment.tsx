import { useClearDraft } from '../../../shared/modules/drafts/FormDraft';
import calendarQueries from '../../calendar/queries';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateAssignment } from '../api';
import { UpdateAssignmentFormValues } from '../types';
import { useToast } from '../../../shared/providers/ToastProvider';
import { usePostHog } from '@posthog/react';
import { useCompleteFunnel } from '../../../shared/providers/FunnelNavigationProvider';
import assignmentQueries from '../queries';
import { ValidationError } from '../../../shared/api/error';
import StatusToast from '../../../shared/ui/toasts/StatusToast';

interface Params {
  studyId: number;
  assignmentId: number;
}

export default function useEditAssignment({ studyId, assignmentId }: Params) {
  const clearDraft = useClearDraft({
    studyId,
    kind: 'assignment',
    mode: 'edit',
    targetId: assignmentId,
  });
  const toast = useToast();
  const posthog = usePostHog();
  const queryClient = useQueryClient();
  const completeFunnel = useCompleteFunnel();
  const { mutate, isPending, error } = useMutation({
    onMutate: () => ({ clearDraft }),
    mutationFn: (values: UpdateAssignmentFormValues) =>
      updateAssignment(studyId, assignmentId, values),
    onSuccess: (_data, values, draftContext) => {
      draftContext?.clearDraft();
      posthog?.capture('assignment_saved', {
        content_type: 'assignment',
        mode: 'edit',
        attachment_count: values.attachmentFileIds?.length ?? 0,
      });
      queryClient.invalidateQueries({
        queryKey: assignmentQueries.lists(studyId),
      });

      queryClient.invalidateQueries({
        queryKey: assignmentQueries.detail(studyId, assignmentId).queryKey,
      });

      queryClient.invalidateQueries({ queryKey: calendarQueries.months(studyId) });

      completeFunnel(URL_POLICY.afterAssignmentEdit(studyId, assignmentId));
    },

    onError: (error) => {
      if (error instanceof ValidationError) return;
      toast.open(<StatusToast status="error" message={error.message} />);
    },
  });

  const fieldErrors = useMemo(() => {
    return error instanceof ValidationError ? error.fieldErrors : {};
  }, [error]);

  return { mutate, isPending, fieldErrors };
}
