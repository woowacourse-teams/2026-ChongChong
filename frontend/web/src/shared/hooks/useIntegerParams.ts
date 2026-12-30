import type { Params } from 'react-router';
import { useParams } from 'react-router';
import { usePreservedReference } from 'react-simplikit';
import isPositiveInteger from '../utils/isPositiveInteger';

function convertParamToNumber<K extends string>(
  params: readonly K[],
  currentParams: Readonly<Params<string>>,
) {
  const data = {} as Record<K, number>;

  for (const param of params) {
    const convertParam = Number(currentParams[param]);
    if (!isPositiveInteger(convertParam)) {
      throw new Error(`현재 '${param}'은 유효하지 않은 값을 가진 경로 파라미터 입니다`);
    }
    data[param] = convertParam;
  }
  return data;
}

export default function useIntegerParams<K extends string>(
  params: readonly K[],
): Record<K, number> {
  const currentParams = useParams();

  return usePreservedReference(convertParamToNumber(params, currentParams));
}
