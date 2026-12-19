import { useLocation, useNavigate } from 'react-router';
import ConfirmDialog from '../../../shared/ui/dialogs/ConfirmDialog';
import { getFunnelStartIndex, getHistoryIndex } from '../../../shared/utils/funnelHistory';
import {
  deserializeAssignmentDraft,
  hasAssignmentDraftContent,
  type AssignmentDraft,
} from '../hooks/assignmentDraft';
import { Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import { ValidationError } from '../../../shared/api/error';
import { useStorageState } from 'react-simplikit';
import useFunnel from '../../../shared/hooks/useFunnel';
import Loading from '../../../shared/ui/Loading';
import ErrorContent from '../../../shared/ui/ErrorContent';
import { ASSIGNMENT_FORM_STEPS } from '../constants';
import {
  useAssignmentForm,
  type AssignmentFormInitialValues,
  type UseAssignmentFormParams,
} from './AssignmentFormSteps/hooks/useAssignmentForm';
import AssignmentContentStep from './AssignmentFormSteps/AssignmentContentStep';
import AssignmentScheduleStep from './AssignmentFormSteps/AssignmentScheduleStep';
import AssignmentSubmittersStep from './AssignmentFormSteps/AssignmentSubmittersStep';
import AssignmentVisibilityStep from './AssignmentFormSteps/AssignmentVisibilityStep';

type AssignmentStep = (typeof ASSIGNMENT_FORM_STEPS)[number];

const STEP_FIELDS = {
  내용: ['title', 'content', 'submissionMethod', 'attachmentFileIds'],
  일정: ['closeAt', 'remindAts'],
  '제출 대상': ['submitterIds'],
  공개여부: ['submissionVisibility'],
} satisfies Record<AssignmentStep, string[]>;

interface AssignmentFormFunnelProps {
  studyId: number;
  storageKey: string;
  mode: 'create' | 'edit';
  initialValues?: AssignmentFormInitialValues;
  isSubmitting: boolean;
  fieldErrors: Record<string, string>;
  onSubmit: UseAssignmentFormParams['onSubmit'];
}

export default function AssignmentFormFunnel(props: AssignmentFormFunnelProps) {
  return <AssignmentDraftGate key={props.storageKey} {...props} />;
}

function AssignmentDraftGate(props: AssignmentFormFunnelProps) {
  const [draft, { setValue }] = useStorageState(props.storageKey, {
    serializer: JSON.stringify,
    deserializer: deserializeAssignmentDraft,
  });

  const { process, draftValue, discard, restore } = useDraftRestore({
    draft,
    clearDraft: () => setValue(undefined),
    hasContent: hasAssignmentDraftContent,
  });

  const [ready, setReady] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const target = draftValue?.step ?? '내용';
  if (!ready && process !== 'pending' && (location.state?.funnel?.step ?? '내용') === target) {
    setReady(true);
  }
  const navigation = useRef<{ key: string; index: number } | null>(null);
  const [startIndex] = useState(() => getFunnelStartIndex(location.state?.funnel?.startIndex));

  useEffect(() => {
    if (process === 'pending' || ready) return;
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
  }, [process, ready, draft, target, location, navigate, setValue, startIndex]);

  if (process === 'pending')
    return <DraftFormRestoreConfirmDialog discard={discard} restore={restore} />;
  if (!ready) return null;
  return <AssignmentFormFields {...props} draftValue={draftValue} />;
}

export type RestoreProcess = 'pending' | 'restore' | 'discard';

interface UseDraftRestoreParams<T> {
  draft: T | undefined;
  clearDraft: () => void;
  hasContent: (draft: T) => boolean;
}

export function useDraftRestore<T>({ draft, clearDraft, hasContent }: UseDraftRestoreParams<T>) {
  const [initialDraft] = useState(() =>
    draft !== undefined && hasContent(draft) ? draft : undefined,
  );

  const [process, setProcess] = useState<RestoreProcess>(
    initialDraft !== undefined ? 'pending' : 'discard',
  );

  useEffect(
    function clearEmptyDraft() {
      if (draft !== undefined && !hasContent(draft)) {
        clearDraft();
      }
    },
    [draft, clearDraft, hasContent],
  );

  const discard = useCallback(() => {
    clearDraft();
    setProcess('discard');
  }, [clearDraft]);

  const restore = useCallback(() => {
    if (initialDraft === undefined) return;
    setProcess('restore');
  }, [initialDraft]);

  return {
    process,
    draftValue: process === 'restore' ? initialDraft : undefined,
    discard,
    restore,
  };
}

export function DraftFormRestoreConfirmDialog({
  discard,
  restore,
}: {
  discard: () => void;
  restore: () => void;
}) {
  return (
    <ConfirmDialog
      title="이전에 작성했던 기록이 있어요"
      description="작성 중이던 내용을 이어서 작성할까요? 취소하면 저장된 초안이 삭제돼요."
      onClose={discard}
      closeButton={<ConfirmDialog.CloseButton onClick={discard}>취소</ConfirmDialog.CloseButton>}
      confirmButton={
        <ConfirmDialog.ConfirmButton onClick={restore}>확인</ConfirmDialog.ConfirmButton>
      }
    />
  );
}

function AssignmentFormFields({
  studyId,
  storageKey,
  draftValue,
  mode,
  initialValues,
  isSubmitting,
  fieldErrors,
  onSubmit,
}: AssignmentFormFunnelProps & { draftValue?: AssignmentDraft }) {
  const { step, history } = useFunnel<AssignmentStep>({
    steps: ASSIGNMENT_FORM_STEPS,
    initial: { step: '내용' },
  });
  const stepNumber = ASSIGNMENT_FORM_STEPS.indexOf(step) + 1;
  const totalSteps = ASSIGNMENT_FORM_STEPS.length;

  const {
    title,
    content,
    submissionMethod,
    closeAt,
    remindAts,
    submitterIds,
    submissionVisibility,
    attachments,
    submitAssignment,
  } = useAssignmentForm({
    storageKey,
    mode,
    initialValues,
    draftValue,
    step,
    isSubmitting,
    onSubmit,
    onError: navigateToErrorStep,
  });

  function navigateToErrorStep(error: unknown) {
    if (!(error instanceof ValidationError)) return;

    const errorStep = ASSIGNMENT_FORM_STEPS.find((step) =>
      STEP_FIELDS[step].some((field) => field in error.fieldErrors),
    );
    if (!errorStep) return;

    const delta = ASSIGNMENT_FORM_STEPS.indexOf(errorStep) - ASSIGNMENT_FORM_STEPS.indexOf(step);
    if (delta < 0) history.go(delta);
  }

  return (
    <>
      {step === '내용' && (
        <AssignmentContentStep
          step={stepNumber}
          totalSteps={totalSteps}
          title={title.value}
          content={content.value}
          submissionMethod={submissionMethod.value}
          handleTitleChange={title.onChange}
          handleContentChange={content.onChange}
          handleSubmissionMethodChange={submissionMethod.onChange}
          attachments={attachments}
          fieldErrors={fieldErrors}
          onNext={() => history.push('일정')}
        />
      )}
      {step === '일정' && (
        <AssignmentScheduleStep
          step={stepNumber}
          totalSteps={totalSteps}
          closeAt={closeAt.value}
          remindAts={remindAts.value}
          fieldErrors={fieldErrors}
          setCloseAt={closeAt.onChange}
          setRemindAts={remindAts.onChange}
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
              submitterIds={submitterIds.value}
              isSubmitting={isSubmitting}
              errorText={fieldErrors.submitterIds}
              setSubmitterIds={submitterIds.onChange}
              onNext={(ids) => {
                submitterIds.onChange(ids);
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
          submissionVisibility={submissionVisibility.value}
          changeSubmissionVisibility={submissionVisibility.onChange}
          isSubmitting={isSubmitting}
          errorText={fieldErrors.submissionVisibility}
          onSubmit={submitAssignment}
          submitLabel={mode === 'edit' ? '과제 수정하기' : '과제 만들기'}
        />
      )}
    </>
  );
}
