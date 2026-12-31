import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import usePageNavigation from './usePageNavigation';
import { getFunnelStartIndex, getHistoryIndex } from '../utils/funnelHistory';

interface Params<Step> {
  steps: readonly Step[];
  initial: { step: Step };
  resetOnMount?: boolean;
}

export default function useFunnel<Step extends string>({
  steps,
  initial,
  resetOnMount = false,
}: Params<Step>) {
  const location = useLocation();
  const navigate = useNavigate();
  const { back } = usePageNavigation();
  const savedStep: unknown = location.state?.funnel?.step;
  const step = steps.find((step) => step === savedStep) ?? initial.step;
  const startIndex = getFunnelStartIndex(location.state?.funnel?.startIndex);

  const [entryStartIndex] = useState(startIndex);
  const rewindFromKey = useRef<string | null>(null);
  const [isReady, setIsReady] = useState(!resetOnMount);
  const isAtInitialStep = step === initial.step && getHistoryIndex() === entryStartIndex;

  if (!isReady && isAtInitialStep) setIsReady(true);

  useEffect(() => {
    if (isReady) return;
    const delta = entryStartIndex - getHistoryIndex();
    if (delta < 0) {
      // 브라우저가 이동을 완료하기 전에 같은 위치에서 다시 뒤로 가지 않도록 한다.
      if (rewindFromKey.current === location.key) return;
      rewindFromKey.current = location.key;
      navigate(delta);
      return;
    }
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      {
        replace: true,
        state: { ...location.state, funnel: { step: initial.step, startIndex: entryStartIndex } },
      },
    );
  }, [isReady, entryStartIndex, initial.step, location, navigate]);

  function push(nextStep: Step) {
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      {
        state: {
          ...location.state,
          funnel: { step: nextStep, startIndex },
        },
      },
    );
  }

  function go(move: number) {
    navigate(move);
  }

  return { step, isReady, history: { push, back, go } };
}
