import { useLocation, useNavigate } from 'react-router';
import ConfirmDialog from '../../../shared/ui/dialogs/ConfirmDialog';
import { getFunnelStartIndex, getHistoryIndex } from '../../../shared/utils/funnelHistory';
import {
  deserializeAssignmentDraft,
  hasAssignmentDraftContent,
  type AssignmentDraft,
} from '../hooks/assignmentDraft';
import { Suspense, useState, useEffect, useRef } from 'react';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import { ValidationError } from '../../../shared/api/error';
import { useInputState, useStorageState, usePreservedReference } from 'react-simplikit';
import { useAttachments } from '../../../shared/modules/files/useAttachments';
import type { Attachment } from '../../../shared/modules/files/types';
import useFunnel from '../../../shared/hooks/useFunnel';
import Loading from '../../../shared/ui/Loading';
import ErrorContent from '../../../shared/ui/ErrorContent';
import { ASSIGNMENT_TITLE, ASSIGNMENT_CONTENT, ASSIGNMENT_FORM_STEPS } from '../constants';
import type { CreateAssignmentFormValues, SubmissionVisibility } from '../types';
import AssignmentContentStep from './AssignmentFormSteps/AssignmentContentStep';
import AssignmentScheduleStep from './AssignmentFormSteps/AssignmentScheduleStep';
import AssignmentSubmittersStep from './AssignmentFormSteps/AssignmentSubmittersStep';
import AssignmentVisibilityStep from './AssignmentFormSteps/AssignmentVisibilityStep';

const emptyValues = {
  title: '',
  content: '',
  submissionMethod: '',
  closeAt: '',
  submissionVisibility: 'ALL_STUDY_MEMBERS',
} as const;

type AssignmentStep = (typeof ASSIGNMENT_FORM_STEPS)[number];

const STEP_FIELDS = {
  내용: ['title', 'content', 'submissionMethod', 'attachmentFileIds'],
  일정: ['closeAt', 'remindAts'],
  '제출 대상': ['submitterIds'],
  공개여부: ['submissionVisibility'],
} satisfies Record<AssignmentStep, string[]>;

type AssignmentFormInitialValues = Partial<
  Omit<CreateAssignmentFormValues, 'attachmentFileIds'>
> & {
  attachments?: Attachment[];
};

interface AssignmentFormFunnelProps {
  studyId: number;
  storageKey: string;
  mode: 'create' | 'edit';
  initialValues?: AssignmentFormInitialValues;
  isSubmitting: boolean;
  fieldErrors: Record<string, string>;
  onSubmit: (
    values: CreateAssignmentFormValues,
    options: { onError: (error: Error) => void; onSuccess: () => void },
  ) => void;
}

export default function AssignmentFormFunnel(props: AssignmentFormFunnelProps) {
  return <AssignmentDraftGate key={props.storageKey} {...props} />;
}

function AssignmentDraftGate(props: AssignmentFormFunnelProps) {
  const [draft, { setValue }] = useStorageState(props.storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeAssignmentDraft,
  });
  const [savedDraft] = useState(() =>
    draft && hasAssignmentDraftContent(draft) ? draft : undefined,
  );
  const [decision, setDecision] = useState<'pending' | 'restore' | 'discard'>(
    savedDraft ? 'pending' : 'discard',
  );
  const [ready, setReady] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const target = decision === 'restore' ? (savedDraft?.step ?? '내용') : '내용';
  if (!ready && decision !== 'pending' && (location.state?.funnel?.step ?? '내용') === target) {
    setReady(true);
  }
  const navigation = useRef<{ key: string; index: number } | null>(null);
  const [startIndex] = useState(() => getFunnelStartIndex(location.state?.funnel?.startIndex));

  useEffect(() => {
    if (draft && !hasAssignmentDraftContent(draft)) setValue(undefined);
  }, [draft, setValue]);

  useEffect(() => {
    if (decision === 'pending' || ready) return;
    if (!navigation.current) {
      const delta = startIndex - getHistoryIndex();
      if (delta < 0) {
        navigate(delta);
        return;
      }
      navigation.current = { key: location.key, index: 0 };
      navigate(location.pathname, {
        replace: true,
        state: { ...location.state, funnel: { step: '내용', startIndex } },
      });
      return;
    }
    if (navigation.current.key === location.key) return;
    const index = navigation.current.index;
    if (ASSIGNMENT_FORM_STEPS[index] === target) return;
    navigation.current = { key: location.key, index: index + 1 };
    navigate(location.pathname, {
      state: { ...location.state, funnel: { step: ASSIGNMENT_FORM_STEPS[index + 1], startIndex } },
    });
  }, [decision, ready, draft, target, location, navigate, setValue, startIndex]);

  function discard() {
    setValue(undefined);
    setDecision('discard');
  }

  if (decision === 'pending')
    return (
      <ConfirmDialog
        title="이전에 작성하던 과제가 있어요"
        description="작성 중이던 내용을 이어서 작성할까요? 취소하면 저장된 초안이 삭제돼요."
        onClose={discard}
        closeButton={<ConfirmDialog.CloseButton onClick={discard}>취소</ConfirmDialog.CloseButton>}
        confirmButton={
          <ConfirmDialog.ConfirmButton onClick={() => setDecision('restore')}>
            확인
          </ConfirmDialog.ConfirmButton>
        }
      />
    );
  if (!ready) return null;
  return (
    <AssignmentFormFields
      {...props}
      restoredDraft={decision === 'restore' ? savedDraft : undefined}
    />
  );
}

function AssignmentFormFields({
  studyId,
  storageKey,
  restoredDraft,
  mode,
  initialValues = emptyValues,
  isSubmitting,
  fieldErrors,
  onSubmit,
}: AssignmentFormFunnelProps & { restoredDraft?: AssignmentDraft }) {
  initialValues = restoredDraft
    ? { ...restoredDraft, attachments: initialValues.attachments }
    : initialValues;
  const { step, history } = useFunnel<AssignmentStep>({
    steps: ASSIGNMENT_FORM_STEPS,
    initial: { step: '내용' },
  });
  const stepNumber = ASSIGNMENT_FORM_STEPS.indexOf(step) + 1;
  const totalSteps = ASSIGNMENT_FORM_STEPS.length;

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
    initialFileIds: restoredDraft?.attachments,
  });

  const [submissionMethod, handleSubmissionMethodChange] = useInputState(
    initialValues.submissionMethod ?? emptyValues.submissionMethod,
    {
      transformValue: (value, prevValue) => {
        if (value.length > ASSIGNMENT_CONTENT.length) return prevValue;
        return value;
      },
    },
  );

  const [closeAt, setCloseAt] = useState<string>(initialValues.closeAt ?? emptyValues.closeAt);
  const [remindAts, setRemindAts] = useState<string[]>(initialValues.remindAts ?? []);

  const [submitterIds, setSubmitterIds] = useState<number[] | undefined>(
    initialValues.submitterIds,
  );
  const [submissionVisibility, setSubmissionVisibility] = useState<SubmissionVisibility>(
    initialValues.submissionVisibility ?? emptyValues.submissionVisibility,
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

  function navigateToErrorStep(error: unknown) {
    if (!(error instanceof ValidationError)) return;

    const errorStep = ASSIGNMENT_FORM_STEPS.find((step) =>
      STEP_FIELDS[step].some((field) => field in error.fieldErrors),
    );
    if (!errorStep) return;

    const delta = ASSIGNMENT_FORM_STEPS.indexOf(errorStep) - ASSIGNMENT_FORM_STEPS.indexOf(step);
    if (delta < 0) history.go(delta);
  }

  const handleSubmit = () => {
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
        onError: navigateToErrorStep,
        onSuccess: () => {
          completed.current = true;
        },
      },
    );
  };

  return (
    <>
      {step === '내용' && (
        <AssignmentContentStep
          step={stepNumber}
          totalSteps={totalSteps}
          title={title}
          content={content}
          submissionMethod={submissionMethod}
          handleTitleChange={handleTitleChange}
          handleContentChange={handleContentChange}
          handleSubmissionMethodChange={handleSubmissionMethodChange}
          attachments={attachments}
          fieldErrors={fieldErrors}
          onNext={() => history.push('일정')}
        />
      )}
      {step === '일정' && (
        <AssignmentScheduleStep
          step={stepNumber}
          totalSteps={totalSteps}
          closeAt={closeAt}
          remindAts={remindAts}
          fieldErrors={fieldErrors}
          setCloseAt={setCloseAt}
          setRemindAts={setRemindAts}
          onNext={() => history.push('제출 대상')}
        />
      )}
      {step === '제출 대상' && (
        <ErrorBoundary
          fallbackRender={({ error }) => <ErrorContent message={getErrorMessage(error)} />}
        >
          <Suspense fallback={<Loading />}>
            <AssignmentSubmittersStep
              step={stepNumber}
              totalSteps={totalSteps}
              studyId={studyId}
              submitterIds={submitterIds}
              isSubmitting={isSubmitting}
              errorText={fieldErrors.submitterIds}
              setSubmitterIds={setSubmitterIds}
              onNext={(ids) => {
                setSubmitterIds(ids);
                history.push('공개여부');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {step === '공개여부' && (
        <AssignmentVisibilityStep
          step={stepNumber}
          totalSteps={totalSteps}
          submissionVisibility={submissionVisibility}
          changeSubmissionVisibility={setSubmissionVisibility}
          isSubmitting={isSubmitting}
          errorText={fieldErrors.submissionVisibility}
          onSubmit={handleSubmit}
          submitLabel={mode === 'edit' ? '과제 수정하기' : '과제 만들기'}
        />
      )}
    </>
  );
}
