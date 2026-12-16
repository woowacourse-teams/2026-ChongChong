import { z } from 'zod';
import FormDraft, {
  useDraftAutosave,
  completedDraftAttachments,
} from '../../../shared/modules/drafts/FormDraft';
import type { DraftScope } from '../../../shared/modules/drafts/storage';
import { CSSProperties, memo, useState } from 'react';
import type { SubmitEventHandler } from 'react';
import Button from '../../../shared/ui/Button';
import { tokens } from '../../../styles/global';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import type { NoticeFormValues } from '../types';
import { usePostHog } from '@posthog/react';
import InputField from '../../../shared/widgets/fields/InputField';
import AttachmentField from '../../../shared/widgets/attachments/AttachmentField';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import { IMAGE_ACCEPT } from '../../../shared/modules/files/validation';
import type { Attachment } from '../../../shared/modules/files/types';
import AutoResizeTextAreaField from '../../../shared/widgets/fields/AutoResizeTextAreaField';
import { useInputState } from 'react-simplikit';
import ReminderField from '../../../shared/widgets/fields/ReminderField';

const MemoizedReminderField = memo(ReminderField);

const formStyle = {
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  gap: tokens.spacing[4],
} satisfies CSSProperties;

interface NoticeFormProps {
  draftScope?: DraftScope;
  initialValues?: NoticeFormValues;
  initialAttachments?: Attachment[];
  submitLabel: string;
  isSubmitting?: boolean;
  onSubmit: (values: NoticeFormValues) => void;
  fieldErrors?: Partial<Record<'title' | 'content' | 'attachmentFileIds' | 'remindAts', string>>;
}

const emptyValues: NoticeFormValues = {
  title: '',
  content: '',
};

const draftSchema = z.object({
  title: z.string().max(NOTICE_TITLE.length),
  content: z.string().max(NOTICE_CONTENT.length),
  remindAts: z.array(z.string()).nullish(),
});

export default function NoticeForm(props: NoticeFormProps) {
  if (!props.draftScope) return <NoticeFormFields {...props} />;
  return (
    <FormDraft
      scope={props.draftScope}
      schema={draftSchema}
      initialValues={props.initialValues ?? emptyValues}
      initialAttachments={props.initialAttachments}
    >
      {({ values, attachments }) => (
        <NoticeFormFields {...props} initialValues={values} initialAttachments={attachments} />
      )}
    </FormDraft>
  );
}

function NoticeFormFields({
  draftScope,
  initialValues = emptyValues,
  initialAttachments,
  submitLabel,
  isSubmitting = false,
  onSubmit,
  fieldErrors = {},
}: NoticeFormProps) {
  const attachments = useAttachments({
    initialAttachments,
    kind: 'image',
    contentType: 'notice',
    mode: draftScope?.mode ?? (initialValues === emptyValues ? 'create' : 'edit'),
  });
  const [title, handleTitleChange] = useInputState(initialValues.title, (value, prevValue) => {
    if (value.length > NOTICE_TITLE.length) return prevValue;
    return value;
  });
  const [content, handleContentChange] = useInputState(
    initialValues.content,
    (value, prevValue) => {
      if (value.length > NOTICE_CONTENT.length) return prevValue;
      return value;
    },
  );
  const posthog = usePostHog();
  const [remindAts, setRemindAts] = useState(initialValues.remindAts);

  const draftEvents = useDraftAutosave(
    {
      values: { title, content, remindAts },
      attachments: completedDraftAttachments(attachments.items),
    },
    { remindAts },
  );

  const submitNotice: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    if (isSubmitting || !attachments.isReady) return;

    posthog?.capture('notice_form_submitted', {
      location: 'notice_create_page',
    });

    onSubmit({ title, content, attachmentFileIds: attachments.attachmentFileIds, remindAts });
  };

  return (
    <form {...draftEvents} css={formStyle} onSubmit={submitNotice}>
      <InputField
        id="notice-title"
        label="제목"
        value={title}
        autoFocus
        onChange={handleTitleChange}
        placeholder="제목을 입력해 주세요"
        errorText={fieldErrors.title}
        maxLength={NOTICE_TITLE.length}
        isRequired
        testId="notice-title-field"
      />

      <AutoResizeTextAreaField
        id="notice-content"
        name="content"
        label="내용"
        value={content}
        onChange={handleContentChange}
        placeholder="내용을 입력해주세요"
        errorText={fieldErrors.content}
        maxLength={NOTICE_CONTENT.length}
        isRequired
        testId="notice-content-field"
        css={{ overflowY: 'hidden' }}
      />

      <MemoizedReminderField
        id="notice-reminders"
        value={remindAts}
        onChange={setRemindAts}
        disabled={isSubmitting}
        helpText="설정한 시각마다 읽지 않은 스터디원에게 알림을 보내드릴게요"
        errorText={fieldErrors.remindAts}
      />

      <AttachmentField
        showImagePreviews
        id="notice-images"
        label="이미지 업로드"
        items={attachments.items}
        onSelect={attachments.addFiles}
        onRemove={attachments.removeFile}
        accept={IMAGE_ACCEPT}
        disabled={isSubmitting}
        errorText={attachments.error ?? fieldErrors.attachmentFileIds}
        helpText="본문을 설명할 이미지를 추가할 수 있어요"
        testId="notice-image-field"
      />

      <Button
        type="submit"
        variant="brandSolid"
        size="large"
        disabled={isSubmitting || !attachments.isReady}
        css={{ marginTop: tokens.spacing[8] }}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
