import { useStorageState } from 'react-simplikit';
import Page from '../../../shared/ui/Page';
import TopHeader from '../../../shared/ui/TopHeader';
import Main from '../../../shared/ui/Main';
import { PrevButton } from '../../../shared/widgets/navigation/PrevButton';
import useIntegerParams from '../../../shared/hooks/useIntegerParams';
import useCreateAssignment from '../hooks/useCreateAssignment';
import AssignmentFormFunnel from '../components/AssignmentFormFunnel';
import { AssignmentFormInitialValues } from '../types';
import DraftRestore from '../../../shared/modules/draft-form/DraftRestore';
import { DraftFormRestoreConfirmDialog } from '../../../shared/modules/draft-form/DraftFormRestoreConfirmDialog';
import { deserializeAssignmentDraft, hasAssignmentDraftContent } from '../schema';
import { draftFormStorage } from '../../../shared/modules/draft-form/DraftFormStorageAdapter';
import { useDraftForm } from '../../../shared/modules/draft-form/useDraftForm';

const ASSIGNMENT_EMPTY_VALUES: AssignmentFormInitialValues = {
  title: '',
  content: '',
  submissionMethod: '',
  closeAt: '',
  remindAts: [],
  submissionVisibility: 'ALL_STUDY_MEMBERS',
};

export default function CreateAssignmentPage() {
  const { studyId } = useIntegerParams(['studyId']);

  const storageKey = 'assignment-create';
  const [draft, { setValue }] = useStorageState(storageKey, {
    storage: draftFormStorage,
    serializer: JSON.stringify,
    deserializer: deserializeAssignmentDraft,
  });

  const { mutate, isPending, fieldErrors } = useCreateAssignment({
    studyId,
    onSuccess: () => setValue(undefined),
  });

  const { process, draftValue, discard, restore } = useDraftForm({
    draft,
    clearDraft: () => setValue(undefined),
    hasContent: hasAssignmentDraftContent,
  });

  const initialValues = draftValue
    ? {
        title: draftValue.title,
        content: draftValue.content,
        submissionMethod: draftValue.submissionMethod,
        closeAt: draftValue.closeAt,
        submitterIds: draftValue.submitterIds,
        submissionVisibility: draftValue.submissionVisibility,
        remindAts: draftValue.remindAts,
        attachmentFileIds: draftValue.attachments,
      }
    : ASSIGNMENT_EMPTY_VALUES;

  return (
    <Page>
      <TopHeader left={<PrevButton />} middle={<TopHeader.Title>과제</TopHeader.Title>} />
      <Main>
        <DraftRestore
          trigger={<DraftFormRestoreConfirmDialog discard={discard} restore={restore} />}
          process={process}
        >
          <AssignmentFormFunnel
            studyId={studyId}
            mode="create"
            key={storageKey}
            onDraftChange={setValue}
            initialValues={initialValues}
            onSubmit={mutate}
            isSubmitting={isPending}
            fieldErrors={fieldErrors}
          />
        </DraftRestore>
      </Main>
    </Page>
  );
}
