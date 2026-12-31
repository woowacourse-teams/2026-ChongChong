import { Suspense, useMemo } from 'react';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import ErrorContent from '../../../shared/ui/ErrorContent';
import Loading from '../../../shared/ui/Loading';
import Main from '../../../shared/ui/Main';
import Page from '../../../shared/ui/Page';
import TopHeader from '../../../shared/ui/TopHeader';
import { PrevButton } from '../../../shared/widgets/navigation/PrevButton';
import { useQueryClient, useMutation, useSuspenseQuery } from '@tanstack/react-query';
import userQueries from '../../user/queries';
import { useStorageState } from 'react-simplikit';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { usePostHog } from '@posthog/react';
import usePageNavigation from '../../../shared/hooks/usePageNavigation';
import NoticeForm from '../components/NoticeForm';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import noticeQueries from '../queries';
import { NoticeFormValues } from '../types';
import { createNotice } from '../api';
import { ValidationError } from '../../../shared/api/error';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { deserializeNoticeDraft, hasNoticeDraftContent } from '../schema';
import { draftFormStorage } from '../../../shared/modules/draft-form/DraftFormStorageAdapter';
import { useDraftForm } from '../../../shared/modules/draft-form/useDraftForm';
import DraftRestore from '../../../shared/modules/draft-form/DraftRestore';
import { DraftFormRestoreConfirmDialog } from '../../../shared/modules/draft-form/DraftFormRestoreConfirmDialog';

export default function CreateNoticePage() {
  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>공지</TopHeader.Title>} />
      <Main>
        <ErrorBoundary
          fallbackRender={({ error }) => <ErrorContent message={getErrorMessage(error)} />}
        >
          <Suspense fallback={<Loading />}>
            <Form />
          </Suspense>
        </ErrorBoundary>
      </Main>
    </Page>
  );
}

function Form() {
  const { studyId } = useIntegerParams(['studyId']);
  const { data: user } = useSuspenseQuery(userQueries.profile());
  const storageKey = `${user.userId}-${studyId}-notice-create`;
  const { move } = usePageNavigation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const posthog = usePostHog();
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
  );
}
