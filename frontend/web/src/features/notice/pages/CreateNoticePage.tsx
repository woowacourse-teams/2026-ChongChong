import { useClearDraft } from '../../../shared/modules/drafts/FormDraft';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { usePostHog } from '@posthog/react';
import usePageNavigation from '../../../shared/hooks/usePageNavigation';
import TopHeader from '../../../shared/ui/TopHeader';
import NoticeForm from '../components/NoticeForm';
import Main from '../../../shared/ui/Main';
import Page from '../../../shared/ui/Page';
import { PrevButton } from '../../../shared/widgets/navigation/PrevButton';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import noticeQueries from '../queries';
import { NoticeFormValues } from '../types';
import { createNotice } from '../api';
import { useMemo } from 'react';
import { ValidationError } from '../../../shared/api/error';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';

export default function CreateNoticePage() {
  const { studyId } = useIntegerParams(['studyId']);
  const clearDraft = useClearDraft({ studyId, kind: 'notice', mode: 'create' });
  const { move } = usePageNavigation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const posthog = usePostHog();

  const { mutate, isPending, error } = useMutation({
    onMutate: () => ({ clearDraft }),
    mutationFn: (values: NoticeFormValues) => createNotice(studyId, values),

    onSuccess: async ({ noticeId }, values, draftContext) => {
      draftContext?.clearDraft();
      posthog?.capture('notice_saved', {
        content_type: 'notice',
        mode: 'create',
        attachment_count: values.attachmentFileIds?.length ?? 0,
      });
      queryClient.invalidateQueries({
        queryKey: noticeQueries.lists(studyId),
      });

      await move(URL_POLICY.afterNoticeCreate(studyId, noticeId));
    },

    onError: (error) => {
      if (error instanceof ValidationError) return;
      toast.open(<StatusToast status="error" message={error.message} />);
    },
  });

  const fieldErrors = useMemo(() => {
    return error instanceof ValidationError ? error.fieldErrors : {};
  }, [error]);

  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>공지</TopHeader.Title>} />
      <Main>
        <NoticeForm
          draftScope={{ studyId, kind: 'notice', mode: 'create' }}
          submitLabel="공지 올리기"
          isSubmitting={isPending}
          fieldErrors={fieldErrors}
          onSubmit={mutate}
        />
      </Main>
    </Page>
  );
}
