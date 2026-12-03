import { ReactNode } from 'react';
import Spinner from '../ui/Spinner';

interface Props {
  children: ReactNode;
  callbackRef: (element: HTMLElement | null) => void;
  isFetchingNextPage: boolean;
}

export default function InfiniteScrollArea({ children, callbackRef, isFetchingNextPage }: Props) {
  return (
    <div>
      {children}
      <div ref={callbackRef} css={{ minHeight: '1px' }} aria-hidden="true" />
      {isFetchingNextPage && <Spinner size={24} ariaLabel="더 불러오는 중.." />}
    </div>
  );
}
