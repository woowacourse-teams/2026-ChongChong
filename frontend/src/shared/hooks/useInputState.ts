import { useState, ChangeEventHandler, useCallback } from 'react';

type InputLikeElement = HTMLInputElement | HTMLTextAreaElement;

// react-simplikit 1.0.0 버전 업데이트시 마이그레이션 합니다.
export function useInputState(
  initialValue: string | (() => string) = '',
  transformValue: (value: string, prevValue: string) => string = echo,
) {
  const [value, setValue] = useState(initialValue);

  const handleValueChange: ChangeEventHandler<InputLikeElement> = useCallback(
    ({ target: { value } }) => {
      setValue((prevValue) => transformValue(value, prevValue));
    },
    [transformValue],
  );

  return [value, handleValueChange] as const;
}

function echo(v: string) {
  return v;
}
