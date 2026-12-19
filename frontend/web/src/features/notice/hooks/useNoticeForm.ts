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

export type NoticeDraft = z.infer<typeof noticeDraftSchema>;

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

interface useNoticeFormParams {
  storageKey: string;
  initialValues?: NoticeFormInitialValues;
  draftValue?: NoticeDraft;
  onSubmit: (values: NoticeFormValues) => void;
}

export function useNoticeForm({
  storageKey,
  initialValues = emptyValues,
  onSubmit,
  draftValue,
}: useNoticeFormParams) {
  const values = draftValue
    ? { ...draftValue, attachments: initialValues.attachments }
    : initialValues;

  const isCreating = initialValues === emptyValues;
  const [, { setValue: setStorageValue }] = useStorageState(storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });

  const posthog = usePostHog();
  const attachments = useAttachments({
    initialAttachments: values.attachments,
    initialFileIds: draftValue?.attachments,
    kind: 'image',
    contentType: 'notice',
    mode: isCreating ? 'create' : 'edit',
  });

  const attachmentIds = usePreservedReference(attachments.attachmentFileIds);
  const [title, onChangeTitle] = useInputState(values.title, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_TITLE.length) return prevValue;
      return value;
    },
  });
  const [content, onChangeContent] = useInputState(values.content, {
    transformValue: (value, prevValue) => {
      if (value.length > NOTICE_CONTENT.length) return prevValue;
      return value;
    },
  });

  const [remindAts, setRemindAts] = useState(values.remindAts);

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
