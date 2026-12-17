import { act, render, screen } from '@testing-library/react';
import useInfiniteScroll from '../useInfiniteScroll';

const intersectionObserverDescriptor = Object.getOwnPropertyDescriptor(
  window,
  'IntersectionObserver',
);

function ScrollTarget(props: Parameters<typeof useInfiniteScroll>[0]) {
  const ref = useInfiniteScroll(props);
  return <div ref={ref} data-testid="scroll-target" />;
}

describe('useInfiniteScroll', () => {
  let onIntersect: IntersectionObserverCallback;
  const observe = jest.fn();
  const unobserve = jest.fn();

  beforeEach(() => {
    observe.mockClear();
    unobserve.mockClear();
    Object.defineProperty(window, 'IntersectionObserver', {
      configurable: true,
      value: jest.fn((callback: IntersectionObserverCallback) => {
        onIntersect = callback;
        return { observe, unobserve, disconnect: jest.fn() };
      }),
    });
  });

  afterEach(() => {
    if (intersectionObserverDescriptor) {
      Object.defineProperty(window, 'IntersectionObserver', intersectionObserverDescriptor);
    } else {
      Reflect.deleteProperty(window, 'IntersectionObserver');
    }
  });

  function intersect(isIntersecting: boolean) {
    act(() => {
      onIntersect([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
    });
  }

  test('스크롤 대상이 보이면 다음 페이지를 요청하고 언마운트하면 관찰을 해제한다', () => {
    const fetchNextPage = jest.fn().mockResolvedValue(undefined);
    const { unmount } = render(
      <ScrollTarget hasNextPage isFetching={false} fetchNextPage={fetchNextPage} />,
    );
    const target = screen.getByTestId('scroll-target');

    expect(observe).toHaveBeenCalledWith(target);
    expect(IntersectionObserver).toHaveBeenCalledWith(expect.any(Function), {
      rootMargin: '200px',
    });

    intersect(false);
    expect(fetchNextPage).not.toHaveBeenCalled();

    intersect(true);
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    unmount();
    expect(unobserve).toHaveBeenCalledWith(target);
  });

  test('다음 페이지 유무와 로딩 상태가 바뀌면 최신 상태에 따라 요청한다', () => {
    const fetchNextPage = jest.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <ScrollTarget hasNextPage={false} isFetching={false} fetchNextPage={fetchNextPage} />,
    );

    intersect(true);
    expect(fetchNextPage).not.toHaveBeenCalled();

    rerender(<ScrollTarget hasNextPage isFetching fetchNextPage={fetchNextPage} />);
    intersect(true);
    expect(fetchNextPage).not.toHaveBeenCalled();

    rerender(<ScrollTarget hasNextPage isFetching={false} fetchNextPage={fetchNextPage} />);
    intersect(true);
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    rerender(<ScrollTarget hasNextPage={false} isFetching={false} fetchNextPage={fetchNextPage} />);
    intersect(true);
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });
});
