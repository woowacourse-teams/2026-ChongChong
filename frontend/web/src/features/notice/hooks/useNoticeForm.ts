import { usePostHog } from '@posthog/react';
import { useInputState, useStorageState, usePreservedReference } from 'react-simplikit';
import { useState, SubmitEventHandler, useEffect, useRef } from 'react';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import { NoticeFormInitialValues, NoticeFormValues } from '../types';
import { z } from 'zod';

const noticeDraftSchema = z.object({
  title: z.string().max(NOTICE_TITLE.length),
  content: z.string().max(NOTICE_CONTENT.length),
  remindAts: z.array(z.string()).nullish(),
  attachments: z.array(z.number().int().positive()).max(10).default([]),
});

export function deserializeNoticeDraft(value: string) {
  return noticeDraftSchema.parse(JSON.parse(value));
}

export function hasNoticeDraftContent(draft: {
  title: string;
  content: string;
  remindAts?: string[] | null;
  attachments?: number[];
}) {
  return Boolean(
    draft.title.trim() ||
    draft.content.trim() ||
    draft.remindAts?.length ||
    draft.attachments?.length,
  );
}

const emptyValues: NoticeFormInitialValues = {
  title: '',
  content: '',
};

export function useNoticeForm(
  storageKey: string,
  initialValues: NoticeFormInitialValues = emptyValues,
  onSubmit: (values: NoticeFormValues) => void,
) {
  const isCreating = initialValues === emptyValues;
  const [storageValue, { setValue: setStorageValue }] = useStorageState(storageKey, {
    defaultValue: {
      title: initialValues.title,
      content: initialValues.content,
      remindAts: initialValues.remindAts,
      attachments: undefined,
    },
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });
  const restoredValues = storageValue;

  const posthog = usePostHog();
  const attachments = useAttachments({
    initialAttachments: initialValues.attachments,
    initialFileIds: storageValue.attachments,
    kind: 'image',
    contentType: 'notice',
    mode: isCreating ? 'create' : 'edit',
  });

  const attachmentFileIds = usePreservedReference(attachments.attachmentFileIds);
  const [title, onChangeTitle] = useInputState(restoredValues.title, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_TITLE.length) return prevValue;
      return value;
    },
  });
  const [content, onChangeContent] = useInputState(restoredValues.content, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_CONTENT.length) return prevValue;
      return value;
    },
  });

  const [remindAts, setRemindAts] = useState(restoredValues.remindAts);

  const submitNotice: SubmitEventHandler<HTMLFormElement> = () => {
    posthog?.capture('notice_form_submitted', {
      location: 'notice_create_page',
    });

    onSubmit({ title, content, attachmentFileIds: attachmentFileIds, remindAts });
  };

  const [initialDraft] = useState(() =>
    JSON.stringify({ title, content, remindAts, attachments: attachmentFileIds }),
  );
  const hasChanged = useRef(false);

  useEffect(
    function syncStorageValue() {
      const draft = { title, content, remindAts, attachments: attachmentFileIds };
      if (!hasChanged.current && JSON.stringify(draft) === initialDraft) return;
      hasChanged.current = true;
      setStorageValue(hasNoticeDraftContent(draft) ? draft : undefined);
    },
    [title, content, remindAts, attachmentFileIds, initialDraft, setStorageValue],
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
