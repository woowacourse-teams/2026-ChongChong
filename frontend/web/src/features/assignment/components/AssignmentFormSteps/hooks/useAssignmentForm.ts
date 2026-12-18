import { useEffect, useRef, useState } from 'react';
import { useInputState, usePreservedReference, useStorageState } from 'react-simplikit';
import { useAttachments } from '../../../../../shared/modules/files/useAttachments';
import type { Attachment } from '../../../../../shared/modules/files/types';
import { ASSIGNMENT_TITLE, ASSIGNMENT_CONTENT } from '../../../constants';
import type { CreateAssignmentFormValues, SubmissionVisibility } from '../../../types';
import {
  deserializeAssignmentDraft,
  hasAssignmentDraftContent,
  type AssignmentDraft,
} from '../../../hooks/assignmentDraft';

const emptyValues = {
  title: '',
  content: '',
  submissionMethod: '',
  closeAt: '',
  submissionVisibility: 'ALL_STUDY_MEMBERS',
} as const;

export type AssignmentFormInitialValues = Partial<
  Omit<CreateAssignmentFormValues, 'attachmentFileIds'>
> & {
  attachments?: Attachment[];
};

export interface UseAssignmentFormParams {
  storageKey: string;
  mode: 'create' | 'edit';
  initialValues?: AssignmentFormInitialValues;
  restoredDraft?: AssignmentDraft;
  step: AssignmentDraft['step'];
  isSubmitting: boolean;
  onSubmit: (
    values: CreateAssignmentFormValues,
    options: { onError: (error: Error) => void; onSuccess: () => void },
  ) => void;
  onError: (error: Error) => void;
}

export function useAssignmentForm({
  storageKey,
  mode,
  initialValues = emptyValues,
  restoredDraft,
  step,
  isSubmitting,
  onSubmit,
  onError,
}: UseAssignmentFormParams) {
  const values = restoredDraft
    ? { ...restoredDraft, attachments: initialValues.attachments }
    : initialValues;

  const [title, handleTitleChange] = useInputState(values.title, {
    transformValue: (value, prevValue) => {
      if (value.length > ASSIGNMENT_TITLE.length) return prevValue;
      return value;
    },
  });

  const [content, handleContentChange] = useInputState(values.content, {
    transformValue: (value, prevValue) => {
      if (value.length > ASSIGNMENT_CONTENT.length) return prevValue;
      return value;
    },
  });

  const attachments = useAttachments({
    kind: 'image',
    contentType: 'assignment',
    mode,
    initialAttachments: values.attachments,
    initialFileIds: restoredDraft?.attachments,
  });

  const [submissionMethod, handleSubmissionMethodChange] = useInputState(
    values.submissionMethod ?? emptyValues.submissionMethod,
    {
      transformValue: (value, prevValue) => {
        if (value.length > ASSIGNMENT_CONTENT.length) return prevValue;
        return value;
      },
    },
  );

  const [closeAt, setCloseAt] = useState<string>(values.closeAt ?? emptyValues.closeAt);
  const [remindAts, setRemindAts] = useState<string[]>(values.remindAts ?? []);

  const [submitterIds, setSubmitterIds] = useState<number[] | undefined>(values.submitterIds);
  const [submissionVisibility, setSubmissionVisibility] = useState<SubmissionVisibility>(
    values.submissionVisibility ?? emptyValues.submissionVisibility,
  );

  const [, { setValue: setDraft }] = useStorageState(storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeAssignmentDraft,
  });
  const attachmentIds = usePreservedReference(attachments.attachmentFileIds);
  const currentDraft: AssignmentDraft = {
    title,
    content,
    submissionMethod,
    closeAt,
    remindAts,
    submitterIds,
    submissionVisibility,
    attachments: attachmentIds,
    step,
  };
  const serialized = JSON.stringify(currentDraft);
  const initialDraft = useRef(serialized);
  const changed = useRef(Boolean(restoredDraft));
  const completed = useRef(false);

  useEffect(() => {
    if (completed.current) return;
    if (!changed.current && serialized === initialDraft.current) return;
    changed.current = true;
    const value = deserializeAssignmentDraft(serialized);
    setDraft(hasAssignmentDraftContent(value) ? value : undefined);
  }, [serialized, setDraft]);

  const submitAssignment = () => {
    if (isSubmitting || !attachments.isReady || !submitterIds?.length) return;

    onSubmit(
      {
        title,
        content,
        submissionMethod,
        closeAt,
        submitterIds,
        submissionVisibility,
        remindAts,
        attachmentFileIds: attachments.attachmentFileIds,
      },
      {
        onError,
        onSuccess: () => {
          completed.current = true;
        },
      },
    );
  };

  return {
    title: { value: title, onChange: handleTitleChange },
    content: { value: content, onChange: handleContentChange },
    submissionMethod: { value: submissionMethod, onChange: handleSubmissionMethodChange },
    closeAt: { value: closeAt, onChange: setCloseAt },
    remindAts: { value: remindAts, onChange: setRemindAts },
    submitterIds: { value: submitterIds, onChange: setSubmitterIds },
    submissionVisibility: { value: submissionVisibility, onChange: setSubmissionVisibility },
    attachments,
    submitAssignment,
  };
}
