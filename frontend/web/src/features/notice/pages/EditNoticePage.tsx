import { useStorageState } from 'react-simplikit';
import calendarQueries from '../../calendar/queries';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { usePostHog } from '@posthog/react';
import TopHeader from '../../../shared/ui/TopHeader';
import NoticeForm from '../components/NoticeForm';
import Main from '../../../shared/ui/Main';
import Page from '../../../shared/ui/Page';
import { PrevButton } from '../../../shared/widgets/navigation/PrevButton';
import usePageNavigation from '../../../shared/hooks/usePageNavigation';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import noticeQueries from '../queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { UpdateNoticeValue } from '../types';
import { updateNotice } from '../api';
import { Suspense, useMemo } from 'react';
import { ValidationError } from '../../../shared/api/error';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import Loading from '../../../shared/ui/Loading';
import { draftFormStorage } from '../../../shared/modules/draft-form/DraftFormStorageAdapter';
import { useDraftForm } from '../../../shared/modules/draft-form/useDraftForm';
import { deserializeNoticeDraft, hasNoticeDraftContent } from '../schema';
import DraftRestore from '../../../shared/modules/draft-form/DraftRestore';
import ErrorContent from '../../../shared/ui/ErrorContent';
import { DraftFormRestoreConfirmDialog } from '../../../shared/modules/draft-form/DraftFormRestoreConfirmDialog';

export default function EditNoticePage() {
  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>공지</TopHeader.Title>} />
      <Main>
        <ErrorBoundary
          fallbackRender={({ error }) => <ErrorContent message={getErrorMessage(error)} />}
        >
          <Suspense fallback={<Loading />}>
            <Content />
          </Suspense>
        </ErrorBoundary>
      </Main>
    </Page>
  );
}

function Content() {
  const { studyId, noticeId } = useIntegerParams(['studyId', 'noticeId']);
  const { data: notice } = useSuspenseQuery(noticeQueries.detail(studyId, noticeId));
  const { move } = usePageNavigation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const posthog = usePostHog();
  const storageKey = `notice-${noticeId}-edit`;
  const [draft, { setValue }] = useStorageState(storageKey, {
    storage: draftFormStorage,
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });

  const { mutate, isPending, error } = useMutation({
    mutationFn: (values: UpdateNoticeValue) => updateNotice(studyId, noticeId, values),

    onSuccess: async (_data, values) => {
      setValue(undefined);
      posthog?.capture('notice_saved', {
        content_type: 'notice',
        mode: 'edit',
        attachment_count: values.attachmentFileIds?.length ?? 0,
      });
      queryClient.invalidateQueries({
        queryKey: noticeQueries.lists(studyId),
      });

      queryClient.invalidateQueries({
        queryKey: noticeQueries.detail(studyId, noticeId).queryKey,
      });

      queryClient.invalidateQueries({ queryKey: calendarQueries.months(studyId) });

      await move(URL_POLICY.afterNoticeEdit(studyId, noticeId));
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
        title: notice.title,
        content: notice.content,
        remindAts: notice.remindAts,
        attachments: notice.attachments,
      };

  return (
    <DraftRestore
      trigger={<DraftFormRestoreConfirmDialog discard={discard} restore={restore} />}
      process={process}
    >
      <NoticeForm
        mode="edit"
        onDraftChange={setValue}
        submitLabel="수정하기"
        isSubmitting={isPending}
        fieldErrors={fieldErrors}
        onSubmit={mutate}
        initialValues={initialValues}
      />
    </DraftRestore>
  );
}
