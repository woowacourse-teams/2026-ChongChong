/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  type ReactNode,
} from 'react';
import type { z } from 'zod';
import type { Attachment, AttachmentItem } from '../files/types';
import { useToast } from '../../providers/ToastProvider';
import StatusToast from '../../ui/toasts/StatusToast';
import ConfirmDialog from '../../ui/dialogs/ConfirmDialog';
import { getDraftKey } from './identity';
import { draftStorage, DRAFT_CLEARED_EVENT, type DraftData, type DraftScope } from './storage';

interface Session {
  latest: DraftData<unknown> | null;
  saved: string | null;
  immediate: string | null;
  expectedRaw: string | null;
  stopped: boolean;
  errorShown: boolean;
  focused: boolean;
  flush: () => void;
}
interface DraftController {
  update: (snapshot: DraftData<unknown>, immediate: string) => void;
  focus: () => void;
  blur: () => void;
}
const DraftContext = createContext<DraftController | null>(null);

interface Props<T> {
  scope: DraftScope;
  onReady?: () => void;
  schema: z.ZodType<T>;
  initialValues: T;
  initialAttachments?: Attachment[];
  children: (initial: { values: T; attachments?: Attachment[] }) => ReactNode;
}

export default function FormDraft<T>(props: Props<T>) {
  const key = getDraftKey(props.scope);
  if (!key)
    return props.children({ values: props.initialValues, attachments: props.initialAttachments });
  return <DraftSession key={key} {...props} storageKey={key} />;
}

function DraftSession<T>({
  storageKey,
  scope,
  onReady,
  schema,
  initialValues,
  initialAttachments,
  children,
}: Props<T> & { storageKey: string }) {
  const toast = useToast();
  const [loaded] = useState(() => {
    try {
      return {
        draft: draftStorage.read(storageKey, schema),
        failed: false,
        raw: localStorage.getItem(storageKey),
      };
    } catch {
      return { draft: null, failed: true, raw: null };
    }
  });
  const [choice, setChoice] = useState<'restore' | 'new' | null>(loaded.draft ? null : 'new');
  const preparedRef = useRef(false);
  useEffect(() => {
    if (choice === null || preparedRef.current) return;
    preparedRef.current = true;
    onReady?.();
  }, [choice, onReady]);

  const sessionRef = useRef<Session>({
    latest: null,
    saved: null,
    immediate: null,
    expectedRaw: loaded.raw,
    stopped: false,
    errorShown: false,
    focused: false,
    flush: () => {},
  });

  useLayoutEffect(() => {
    const session = sessionRef.current;
    session.flush = () => {
      if (session.stopped || !session.latest || getDraftKey(scope) !== storageKey) return;
      const serialized = JSON.stringify(session.latest);
      if (serialized === session.saved) return;
      try {
        if (localStorage.getItem(storageKey) !== session.expectedRaw) {
          session.stopped = true;
          toast.open(
            <StatusToast
              status="error"
              message="다른 화면에서 작성 내용이 변경되어 이 화면의 자동 저장을 멈췄어요. 다시 진입해 주세요."
            />,
          );
          return;
        }
        draftStorage.write(storageKey, session.latest);
        session.expectedRaw = localStorage.getItem(storageKey);
        session.saved = serialized;
        session.errorShown = false;
      } catch {
        if (!session.errorShown) {
          session.errorShown = true;
          toast.open(
            <StatusToast
              status="error"
              message="작성 내용을 저장하지 못했어요. 현재 화면에서 작성을 계속할 수 있어요."
            />,
          );
        }
      }
    };
  }, [scope, storageKey, toast]);

  useEffect(() => {
    if (loaded.failed)
      toast.open(
        <StatusToast
          status="error"
          message="이전 작성 내용을 복구하지 못했어요. 새로 작성해 주세요."
        />,
      );
    // Report the initial read once; toast context changes whenever a toast is displayed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  useEffect(() => {
    const session = sessionRef.current;
    const stop = (event: Event) => {
      if ((event as CustomEvent<string>).detail === storageKey) session.stopped = true;
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') session.flush();
    };
    const flush = () => session.flush();
    const interval = window.setInterval(() => {
      if (session.focused) session.flush();
    }, 2000);
    window.addEventListener(DRAFT_CLEARED_EVENT, stop);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(DRAFT_CLEARED_EVENT, stop);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      session.flush();
    };
  }, [storageKey]);

  const controller = useMemo<DraftController>(
    () => ({
      update(snapshot, immediate) {
        const session = sessionRef.current;
        session.latest = snapshot;
        if (session.saved === null) session.saved = JSON.stringify(snapshot);
        if (session.immediate !== null && session.immediate !== immediate) session.flush();
        session.immediate = immediate;
      },
      focus() {
        sessionRef.current.focused = true;
      },
      blur() {
        sessionRef.current.focused = false;
        sessionRef.current.flush();
      },
    }),
    [],
  );

  if (choice === null) {
    return (
      <ConfirmDialog
        title="작성 중이던 내용이 있어요"
        description="이어서 작성할까요? 새로 작성하면 이전 내용은 삭제돼요."
        onClose={() => {}}
        closeDisabled
        closeButton={
          <ConfirmDialog.CloseButton
            onClick={() => {
              setChoice('restore');
            }}
          >
            이어서 작성
          </ConfirmDialog.CloseButton>
        }
        confirmButton={
          <ConfirmDialog.ConfirmButton
            onClick={() => {
              const session = sessionRef.current;
              try {
                draftStorage.remove(storageKey);
                session.expectedRaw = null;
              } catch {
                toast.open(
                  <StatusToast status="error" message="이전 작성 내용을 삭제하지 못했어요." />,
                );
                // Keep saving disabled when the old record could not be removed.
                setChoice('new');
                return;
              }
              session.stopped = false;
              setChoice('new');
            }}
          >
            새로 작성
          </ConfirmDialog.ConfirmButton>
        }
      />
    );
  }

  const restored = choice === 'restore' ? loaded.draft : null;
  return (
    <DraftContext.Provider value={controller}>
      {children({
        values: restored?.values ?? initialValues,
        attachments: restored
          ? restored.attachments.map((file) => ({ ...file, imageUrl: null }))
          : initialAttachments,
      })}
    </DraftContext.Provider>
  );
}

export function useDraftAutosave<T>(snapshot: DraftData<T>, immediateValues: unknown) {
  const controller = useContext(DraftContext);
  const immediate = JSON.stringify({ values: immediateValues, attachments: snapshot.attachments });
  useLayoutEffect(() => {
    controller?.update(snapshot, immediate);
  }, [controller, snapshot, immediate]);
  return {
    onFocusCapture: () => controller?.focus(),
    onBlurCapture: () => controller?.blur(),
  };
}

export function completedDraftAttachments(items: AttachmentItem[]) {
  return items
    .flatMap((item) =>
      item.status === 'completed'
        ? [
            {
              fileId: item.fileId,
              originalFileName: item.name,
              contentType: item.contentType ?? '',
              size: item.size ?? 0,
              sortOrder: 0,
            },
          ]
        : [],
    )
    .map((file, sortOrder) => ({ ...file, sortOrder }));
}

export function useClearDraft(scope: DraftScope) {
  const toast = useToast();
  const key = getDraftKey(scope);
  // Mutation callers retain this callback in onMutate context so responses clear the submitted draft.
  return () => {
    if (!key) return;
    try {
      draftStorage.remove(key);
    } catch {
      toast.open(
        <StatusToast
          status="error"
          message="제출은 완료됐지만 작성 내용의 자동 삭제에 실패했어요."
        />,
      );
    }
  };
}
