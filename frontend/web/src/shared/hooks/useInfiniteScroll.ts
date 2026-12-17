import { useCallback } from 'react';
import { useIntersectionObserver } from 'react-simplikit';

interface Params {
  hasNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  isFetching: boolean;
}

export default function useInfiniteScroll({ hasNextPage, fetchNextPage, isFetching }: Params) {
  const fetchNext = useCallback(
    (entry: IntersectionObserverEntry) => {
      if (!hasNextPage) return;

      const allowFetchNext = entry.isIntersecting && !isFetching;
      if (allowFetchNext) {
        fetchNextPage();
      }
    },
    [hasNextPage, fetchNextPage, isFetching],
  );

  const callbackRef = useIntersectionObserver({ onIntersect: fetchNext, rootMargin: '200px' });

  return callbackRef;
}
