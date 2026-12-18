import { usePostHog } from '@posthog/react';
import { useInputState, useStorageState } from 'react-simplikit';
import { useState, SubmitEventHandler, useEffect } from 'react';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import { NoticeFormInitialValues, NoticeFormValues } from '../types';

const emptyValues: NoticeFormInitialValues = {
  title: '',
  content: '',
};

export function useNoticeForm(
  storageKey: string,
  initialValues: NoticeFormInitialValues = emptyValues,
  onSubmit: (values: NoticeFormValues) => void,
) {
  const [storageValue, { setValue: setStorageValue }] = useStorageState(storageKey, {
    defaultValue: initialValues,
  });

  const posthog = usePostHog();
  const attachments = useAttachments({
    initialAttachments: storageValue.attachments,
    kind: 'image',
    contentType: 'notice',
    mode: initialValues === emptyValues ? 'create' : 'edit',
  });
  const [title, onChangeTitle] = useInputState(storageValue.title, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_TITLE.length) return prevValue;
      return value;
    },
  });
  const [content, onChangeContent] = useInputState(storageValue.content, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_CONTENT.length) return prevValue;
      return value;
    },
  });

  const [remindAts, setRemindAts] = useState(storageValue.remindAts);

  const submitNotice: SubmitEventHandler<HTMLFormElement> = () => {
    posthog?.capture('notice_form_submitted', {
      location: 'notice_create_page',
    });

    onSubmit({ title, content, attachmentFileIds: attachments.attachmentFileIds, remindAts });
  };

  useEffect(
    function syncStorageValue() {
      setStorageValue({ title, content, remindAts, attachments });
    },
    [title, content, remindAts, attachments, setStorageValue],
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
