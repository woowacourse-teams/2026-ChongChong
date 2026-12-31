import { useState, useEffect, useCallback } from 'react';

export type RestoreProcess = 'pending' | 'restore' | 'discard';

interface UseDraftFormParams<T> {
  draft: T | undefined;
  clearDraft: () => void;
  hasContent: (draft: T) => boolean;
}

export function useDraftForm<T>({ draft, clearDraft, hasContent }: UseDraftFormParams<T>) {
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
