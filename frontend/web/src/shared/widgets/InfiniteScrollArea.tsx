import type { ReactNode } from 'react';
import Spinner from '../ui/Spinner';

interface Props {
  children: ReactNode;
  callbackRef: (element: HTMLElement | null) => void;
  isFetching: boolean;
}

export default function InfiniteScrollArea({ children, callbackRef, isFetching }: Props) {
  return (
    <div>
      {children}
      {isFetching ? (
        <Spinner size={24} ariaLabel="더 불러오는 중.." />
      ) : (
        <div ref={callbackRef} css={{ minHeight: '1px' }} aria-hidden="true" />
      )}
    </div>
  );
}
