import StudyProfileField from './StudyProfileField';
import useStudyProfileImage from '../hooks/useStudyProfileImage';
import type { StudyFormValues } from '../types';
import { CSSProperties } from 'react';
import SwitchField from '../../../shared/widgets/fields/SwitchField';
import Button from '../../../shared/ui/Button';
import InputField from '../../../shared/widgets/fields/InputField';
import TextAreaField from '../../../shared/widgets/fields/TextAreaField';
import { useInputState } from 'react-simplikit';
import { STUDY_NAME, STUDY_DESCRIPTION } from '../constants';
import { tokens } from '../../../styles/global';
import { useBooleanState } from 'react-simplikit';
import isBlank from '../../../shared/utils/isBlank';
import { usePostHog } from '@posthog/react';

const StudyFormStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: tokens.spacing[4],
} satisfies CSSProperties;

interface Props {
  submitLabel: string;
  onSubmit: (body: StudyFormValues) => void;
  isSubmitting: boolean;
  fieldErrors: Partial<Record<'name' | 'description' | 'imageFileId' | 'isPublic', string>>;
  initialValues?: {
    name: string;
    description: string | null;
    imageUrl?: string | null;
    isPublic: boolean;
  };
}

const defaultInitialValues: NonNullable<Props['initialValues']> = {
  name: '',
  description: '',
  isPublic: false,
};

export default function StudyForm({
  submitLabel,
  onSubmit,
  isSubmitting,
  fieldErrors,
  initialValues = defaultInitialValues,
}: Props) {
  const profile = useStudyProfileImage({ initialImageUrl: initialValues.imageUrl, fieldErrors });
  const [nameValue, handleNameValue] = useInputState(initialValues.name, {
    transformValue: (value, prevValue) => {
      if (value.length > STUDY_NAME.length) return prevValue;
      return value;
    },
  });
  const [descriptionValue, handleDescriptionValue] = useInputState(
    initialValues.description ?? '',
    {
      transformValue: (value, prevValue) => {
        if (value.length > STUDY_DESCRIPTION.length) return prevValue;
        return value;
      },
    },
  );
  const posthog = usePostHog();
  const [isPublic, { toggle }] = useBooleanState(initialValues.isPublic);

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting || profile.isUploading || isBlank(nameValue)) return;
    posthog?.capture('study_form_submitted', {
      location: 'study_create_page',
    });
    const body: StudyFormValues = { name: nameValue, description: descriptionValue, isPublic };
    if (profile.imageFileId !== undefined) body.imageFileId = profile.imageFileId;
    onSubmit(body);
  }

  return (
    <form css={StudyFormStyle} onSubmit={handleSubmit}>
      <StudyProfileField
        imageUrl={profile.imageUrl}
        disabled={isSubmitting || profile.isUploading}
        errorText={profile.error}
        onSelect={profile.select}
        onReset={profile.reset}
      />
      <InputField
        id="study-name"
        label="스터디 이름"
        value={nameValue}
        onChange={handleNameValue}
        maxLength={STUDY_NAME.length}
        helpText="스터디 이름을 입력해 주세요"
        errorText={fieldErrors.name}
        isRequired
        testId="study-name-field"
        placeholder="영어 회화 스터디"
      />
      <TextAreaField
        id="study-description"
        label="스터디 설명"
        value={descriptionValue}
        onChange={handleDescriptionValue}
        maxLength={STUDY_DESCRIPTION.length}
        helpText="스터디를 소개해 주세요"
        errorText={fieldErrors.description}
        testId="study-description-field"
        placeholder="매주 수요일 저녁 7시, 영어로 대화해요"
      />
      <SwitchField
        id="study-is-public"
        label="스터디 공개 여부"
        helpText="공개하면 누구나 스터디를 찾고 참여할 수 있어요."
        errorText={fieldErrors.isPublic}
        checked={isPublic}
        onChange={toggle}
        disabled={isSubmitting}
      />
      <Button
        variant="brandSolid"
        size="large"
        type="submit"
        disabled={isBlank(nameValue) || isSubmitting || profile.isUploading}
        css={{ marginTop: tokens.spacing[1] }}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
