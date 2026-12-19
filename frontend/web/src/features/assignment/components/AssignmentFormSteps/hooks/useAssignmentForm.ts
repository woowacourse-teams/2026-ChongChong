import { useEffect, useRef, useState } from 'react';
import { useInputState, usePreservedReference } from 'react-simplikit';
import { useAttachments } from '../../../../../shared/modules/files/useAttachments';
import { AssignmentFormInitialValues } from '../../../types';
import { ASSIGNMENT_TITLE, ASSIGNMENT_CONTENT } from '../../../constants';
import type { CreateAssignmentFormValues, SubmissionVisibility } from '../../../types';
import type { AssignmentDraft } from '../../../schema';

export interface UseAssignmentFormParams {
  onDraftChange: (draft: AssignmentDraft) => void;
  mode: 'create' | 'edit';
  initialValues: AssignmentFormInitialValues;
  step: AssignmentDraft['step'];
  isSubmitting: boolean;
  onSubmit: (
    values: CreateAssignmentFormValues,
    options: { onError: (error: Error) => void; onSuccess: () => void },
  ) => void;
  onError: (error: Error) => void;
}

export function useAssignmentForm({
  onDraftChange,
  mode,
  initialValues,
  step,
  isSubmitting,
  onSubmit,
  onError,
}: UseAssignmentFormParams) {
  const [title, handleTitleChange] = useInputState(initialValues.title, {
    transformValue: (value, prevValue) => {
      if (value.length > ASSIGNMENT_TITLE.length) return prevValue;
      return value;
    },
  });

  const [content, handleContentChange] = useInputState(initialValues.content, {
    transformValue: (value, prevValue) => {
      if (value.length > ASSIGNMENT_CONTENT.length) return prevValue;
      return value;
    },
  });

  const attachments = useAttachments({
    kind: 'image',
    contentType: 'assignment',
    mode,
    initialAttachments: initialValues.attachments,
    initialFileIds: initialValues.attachmentFileIds,
  });

  const [submissionMethod, handleSubmissionMethodChange] = useInputState(
    initialValues.submissionMethod,
    {
      transformValue: (value, prevValue) => {
        if (value.length > ASSIGNMENT_CONTENT.length) return prevValue;
        return value;
      },
    },
  );

  const [closeAt, setCloseAt] = useState<string>(initialValues.closeAt);
  const [remindAts, setRemindAts] = useState<string[]>(initialValues.remindAts ?? []);

  const [submitterIds, setSubmitterIds] = useState<number[] | undefined>(
    initialValues.submitterIds,
  );
  const [submissionVisibility, setSubmissionVisibility] = useState<SubmissionVisibility>(
    initialValues.submissionVisibility,
  );

  const attachmentIds = usePreservedReference(attachments.attachmentFileIds);

  const [initialSerializedValues] = useState(() =>
    JSON.stringify({
      title,
      content,
      submissionMethod,
      closeAt,
      remindAts,
      submitterIds,
      submissionVisibility,
      attachments: attachmentIds,
      step,
    }),
  );
  const hasEverChanged = useRef(false);
  const completed = useRef(false);

  useEffect(
    function syncDraft() {
      // 저장 후 퍼널 이력을 정리할 때 삭제한 초안이 다시 저장되지 않도록 한다.
      if (completed.current) return;

      const draft: AssignmentDraft = {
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
      const isValueNotChanged = JSON.stringify(draft) === initialSerializedValues;

      if (!hasEverChanged.current && isValueNotChanged) return;

      hasEverChanged.current = true;
      onDraftChange(draft);
    },
    [
      title,
      content,
      submissionMethod,
      closeAt,
      remindAts,
      submitterIds,
      submissionVisibility,
      attachmentIds,
      step,
      initialSerializedValues,
      onDraftChange,
    ],
  );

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
