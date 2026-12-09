import isPositiveInteger from '../isPositiveInteger';

describe('isPositiveInteger 테스트', () => {
  test.each([1, 2, 100])('양의 정수면 true를 반환한다', (value) => {
    expect(isPositiveInteger(value)).toBe(true);
  });

  test.each([0, -0])('0이면 false를 반환한다', (value) => {
    expect(isPositiveInteger(value)).toBe(false);
  });

  test.each([-1, -100])('음의 정수면 false를 반환한다', (value) => {
    expect(isPositiveInteger(value)).toBe(false);
  });

  test.each([0.5, 1.5, -1.5])('소수이면 false를 반환한다', (value) => {
    expect(isPositiveInteger(value)).toBe(false);
  });

  test.each([NaN, Infinity, -Infinity])('%s이면 false를 반환한다', (value) => {
    expect(isPositiveInteger(value)).toBe(false);
  });
});
