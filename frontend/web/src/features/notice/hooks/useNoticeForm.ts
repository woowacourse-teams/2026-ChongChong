import { usePostHog } from '@posthog/react';
import { useInputState, usePreservedReference } from 'react-simplikit';
import { useState, SubmitEventHandler, useEffect, useRef } from 'react';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import { NoticeFormInitialValues, NoticeFormValues } from '../types';
import { type NoticeDraft } from './noticeDraft';

const emptyValues: NoticeFormInitialValues = {
  title: '',
  content: '',
};

interface UseNoticeFormParams {
  mode: 'create' | 'edit';
  onDraftChange: (draft: NoticeDraft) => void;
  initialValues?: NoticeFormInitialValues;
  onSubmit: (values: NoticeFormValues) => void;
}

export function useNoticeForm({
  mode,
  onDraftChange,
  initialValues = emptyValues,
  onSubmit,
}: UseNoticeFormParams) {
  const posthog = usePostHog();
  const attachments = useAttachments({
    initialAttachments: initialValues.attachments,
    initialFileIds: initialValues.attachmentFileIds,
    kind: 'image',
    contentType: 'notice',
    mode,
  });

  const attachmentIds = usePreservedReference(attachments.attachmentFileIds);
  const [title, onChangeTitle] = useInputState(initialValues.title, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_TITLE.length) return prevValue;
      return value;
    },
  });
  const [content, onChangeContent] = useInputState(initialValues.content, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_CONTENT.length) return prevValue;
      return value;
    },
  });

  const [remindAts, setRemindAts] = useState(initialValues.remindAts);

  const submitNotice: SubmitEventHandler<HTMLFormElement> = () => {
    posthog?.capture('notice_form_submitted', {
      location: 'notice_create_page',
    });

    onSubmit({ title, content, attachmentFileIds: attachmentIds, remindAts });
  };

  const [initialSerializedValues] = useState(() =>
    JSON.stringify({ title, content, remindAts, attachments: attachmentIds }),
  );
  const hasEverChanged = useRef(false);

  useEffect(
    function syncDraft() {
      const draft = { title, content, remindAts, attachments: attachmentIds };
      const isValueNotChanged = JSON.stringify(draft) === initialSerializedValues;

      if (!hasEverChanged.current && isValueNotChanged) return;

      hasEverChanged.current = true;
      onDraftChange(draft);
    },
    [title, content, remindAts, attachmentIds, initialSerializedValues, onDraftChange],
  );

  return {
    title: { value: title, onChange: onChangeTitle },
    content: { value: content, onChange: onChangeContent },
    remindAts: { value: remindAts, onChange: setRemindAts },
    attachments,
    submitNotice,
  };
}
