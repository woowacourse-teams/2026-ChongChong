import { useCallback } from 'react';
import { useIntersectionObserver } from 'react-simplikit';

interface Params {
  hasNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  isFetchingNextPage: boolean;
}

export default function useInfiniteScroll({
  hasNextPage,
  fetchNextPage,
  isFetchingNextPage,
}: Params) {
  const fetchNext = useCallback(
    (entry: IntersectionObserverEntry) => {
      if (!hasNextPage) return;

      const allowFetchNext = entry.isIntersecting && !isFetchingNextPage;
      if (allowFetchNext) {
        fetchNextPage();
      }
    },
    [hasNextPage, fetchNextPage, isFetchingNextPage],
  );

  const callbackRef = useIntersectionObserver(fetchNext, { rootMargin: '200px' });

  return callbackRef;
}
