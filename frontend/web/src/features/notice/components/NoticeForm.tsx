import { CSSProperties, memo } from 'react';
import Button from '../../../shared/ui/Button';
import { tokens } from '../../../styles/global';
import { NOTICE_TITLE, NOTICE_CONTENT } from '../constants';
import InputField from '../../../shared/widgets/fields/InputField';
import AttachmentField from '../../../shared/widgets/attachments/AttachmentField';
import { IMAGE_ACCEPT } from '../../../shared/modules/files/validation';
import AutoResizeTextAreaField from '../../../shared/widgets/fields/AutoResizeTextAreaField';
import ReminderField from '../../../shared/widgets/fields/ReminderField';
import { NoticeFormValues, NoticeFormInitialValues } from '../types';
import { useStorageState } from 'react-simplikit';
import { NoticeDraft } from '../hooks/useNoticeForm';
import {
  useDraftRestore,
  DraftFormRestoreConfirmDialog,
} from '../../assignment/components/AssignmentFormFunnel';
import {
  deserializeNoticeDraft,
  hasNoticeDraftContent,
  useNoticeForm,
} from '../hooks/useNoticeForm';

const MemoizedReminderField = memo(ReminderField);

const formStyle = {
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  gap: tokens.spacing[4],
} satisfies CSSProperties;

interface NoticeFormProps {
  storageKey: string;
  initialValues?: NoticeFormInitialValues;
  draftValue?: NoticeDraft;
  submitLabel: string;
  isSubmitting?: boolean;
  onSubmit: (values: NoticeFormValues) => void;
  fieldErrors?: Partial<Record<'title' | 'content' | 'attachmentFileIds' | 'remindAts', string>>;
}

export default function NoticeForm(props: NoticeFormProps) {
  return <NoticeFormDraftGate key={props.storageKey} {...props} />;
}

function NoticeFormDraftGate(props: NoticeFormProps) {
  const [draft, { setValue }] = useStorageState(props.storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeNoticeDraft,
  });

  const { process, draftValue, discard, restore } = useDraftRestore({
    draft,
    clearDraft: () => setValue(undefined),
    hasContent: hasNoticeDraftContent,
  });

  if (process === 'pending')
    return <DraftFormRestoreConfirmDialog discard={discard} restore={restore} />;

  return <NoticeFormFields {...props} draftValue={draftValue} />;
}

function NoticeFormFields({
  storageKey,
  initialValues,
  draftValue,
  submitLabel,
  isSubmitting = false,
  onSubmit,
  fieldErrors = {},
}: NoticeFormProps) {
  const {
    title,
    content,
    remindAts,
    attachments,
    onChangeTitle,
    onChangeContent,
    onChangeRemindAts,
    submitNotice,
  } = useNoticeForm({ storageKey, initialValues, draftValue, onSubmit });

  const isSubmitDisabled = isSubmitting || !attachments.isReady;

  return (
    <form
      css={formStyle}
      onSubmit={(event) => {
        event.preventDefault();
        if (isSubmitDisabled) return;

        submitNotice(event);
      }}
    >
      <InputField
        id="notice-title"
        label="제목"
        value={title}
        autoFocus
        onChange={onChangeTitle}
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
        onChange={onChangeContent}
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
        onChange={onChangeRemindAts}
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
