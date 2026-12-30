import { useStorageState } from 'react-simplikit';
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
import { deserializeNoticeDraft, hasNoticeDraftContent } from '../schema';
import { draftFormStorage } from '../../../shared/modules/draft-form/DraftFormStorageAdapter';
import { useDraftForm } from '../../../shared/modules/draft-form/useDraftForm';
import DraftRestore from '../../../shared/modules/draft-form/DraftRestore';
import { DraftFormRestoreConfirmDialog } from '../../../shared/modules/draft-form/DraftFormRestoreConfirmDialog';

export default function CreateNoticePage() {
  const { studyId } = useIntegerParams(['studyId']);
  const { move } = usePageNavigation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const posthog = usePostHog();
  const storageKey = 'notice-create';
  const [draft, { setValue }] = useStorageState(storageKey, {
    storage: draftFormStorage,
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });

  const { mutate, isPending, error } = useMutation({
    mutationFn: (values: NoticeFormValues) => createNotice(studyId, values),

    onSuccess: async ({ noticeId }, values) => {
      setValue(undefined);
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

  const { process, draftValue, discard, restore } = useDraftForm({
    draft,
    clearDraft: () => setValue(undefined),
    hasContent: hasNoticeDraftContent,
  });

  const initialValues = draftValue
    ? {
        title: draftValue.title,
        content: draftValue.content,
        remindAts: draftValue.remindAts,
        attachmentFileIds: draftValue.attachments,
      }
    : {
        title: '',
        content: '',
      };

  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>공지</TopHeader.Title>} />
      <Main>
        <DraftRestore
          trigger={<DraftFormRestoreConfirmDialog discard={discard} restore={restore} />}
          process={process}
        >
          <NoticeForm
            mode="create"
            onDraftChange={setValue}
            submitLabel="공지 올리기"
            isSubmitting={isPending}
            initialValues={initialValues}
            fieldErrors={fieldErrors}
            onSubmit={mutate}
          />
        </DraftRestore>
      </Main>
    </Page>
  );
}
