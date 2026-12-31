import { Suspense } from 'react';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import ErrorContent from '../../../shared/ui/ErrorContent';
import Loading from '../../../shared/ui/Loading';
import Main from '../../../shared/ui/Main';
import Page from '../../../shared/ui/Page';
import TopHeader from '../../../shared/ui/TopHeader';
import { PrevButton } from '../../../shared/widgets/navigation/PrevButton';
import { useSuspenseQueries } from '@tanstack/react-query';
import userQueries from '../../user/queries';
import { useStorageState } from 'react-simplikit';
import DraftRestore from '../../../shared/modules/draft-form/DraftRestore';
import { DraftFormRestoreConfirmDialog } from '../../../shared/modules/draft-form/DraftFormRestoreConfirmDialog';
import { draftFormStorage } from '../../../shared/modules/draft-form/DraftFormStorageAdapter';
import { useDraftForm } from '../../../shared/modules/draft-form/useDraftForm';
import { deserializeAssignmentDraft, hasAssignmentDraftContent } from '../schema';
import type { AssignmentFormInitialValues } from '../types';
import AssignmentFormFunnel from '../components/AssignmentFormFunnel';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import assignmentQueries from '../queries';
import useEditAssignment from '../hooks/useEditAssignment';

export default function EditAssignmentPage() {
  const { assignmentId } = useIntegerParams(['assignmentId']);

  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>과제</TopHeader.Title>} />
      <Main>
        <ErrorBoundary
          fallbackRender={({ error }) => <ErrorContent message={getErrorMessage(error)} />}
        >
          <Suspense fallback={<Loading />}>
            <Form key={assignmentId} />
          </Suspense>
        </ErrorBoundary>
      </Main>
    </Page>
  );
}

function Form() {
  const { studyId, assignmentId } = useIntegerParams(['studyId', 'assignmentId']);
  const [{ data: user }, { data: assignment }] = useSuspenseQueries({
    queries: [userQueries.profile(), assignmentQueries.detail(studyId, assignmentId)],
  });
  const storageKey = `${user.userId}-${studyId}-assignment-${assignmentId}-edit`;

  const [draft, { setValue }] = useStorageState(storageKey, {
    storage: draftFormStorage,
    serializer: JSON.stringify,
    deserializer: deserializeAssignmentDraft,
  });

  const {
    mutate: handleEditAssignment,
    isPending,
    fieldErrors,
  } = useEditAssignment({
    studyId,
    assignmentId,
    onSuccess: () => setValue(undefined),
  });

  const { process, draftValue, discard, restore } = useDraftForm({
    draft,
    clearDraft: () => setValue(undefined),
    hasContent: hasAssignmentDraftContent,
  });

  const values = draftValue ?? assignment;

  const initialValues: AssignmentFormInitialValues = {
    title: values.title,
    content: values.content,
    submissionMethod: values.submissionMethod,
    closeAt: values.closeAt,
    submitterIds: values.submitterIds,
    submissionVisibility: values.submissionVisibility,
    remindAts: values.remindAts ?? [],
    ...(draftValue
      ? { attachmentFileIds: draftValue.attachments }
      : { attachments: assignment.attachments }),
  };

  return (
    <DraftRestore
      trigger={<DraftFormRestoreConfirmDialog discard={discard} restore={restore} />}
      process={process}
    >
      <AssignmentFormFunnel
        key={storageKey}
        studyId={studyId}
        mode="edit"
        onDraftChange={setValue}
        onSubmit={handleEditAssignment}
        isSubmitting={isPending}
        initialValues={initialValues}
        fieldErrors={fieldErrors}
      />
    </DraftRestore>
  );
}
