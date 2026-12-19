import { usePostHog } from '@posthog/react';
import { useInputState, useStorageState, usePreservedReference } from 'react-simplikit';
import { useState, SubmitEventHandler, useEffect, useRef } from 'react';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import { NoticeFormInitialValues, NoticeFormValues } from '../types';
import { deserializeNoticeDraft, hasNoticeDraftContent } from './noticeDraft';

const emptyValues: NoticeFormInitialValues = {
  title: '',
  content: '',
};

interface useNoticeFormParams {
  mode: 'create' | 'edit';
  storageKey: string;
  initialValues?: NoticeFormInitialValues;
  onSubmit: (values: NoticeFormValues) => void;
}

export function useNoticeForm({
  mode,
  storageKey,
  initialValues = emptyValues,
  onSubmit,
}: useNoticeFormParams) {
  const [, { setValue: setStorageValue }] = useStorageState(storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });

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

  const [initialDraft] = useState(() =>
    JSON.stringify({ title, content, remindAts, attachments: attachmentIds }),
  );
  const hasChanged = useRef(false);

  useEffect(
    function syncStorageValue() {
      const draft = { title, content, remindAts, attachments: attachmentIds };
      if (!hasChanged.current && JSON.stringify(draft) === initialDraft) return;
      hasChanged.current = true;
      setStorageValue(hasNoticeDraftContent(draft) ? draft : undefined);
    },
    [title, content, remindAts, attachmentIds, initialDraft, setStorageValue],
  );

  return {
    title,
    onChangeTitle,
    content,
    onChangeContent,
    remindAts,
    attachments,
    onChangeRemindAts: setRemindAts,
    submitNotice,
  };
}
