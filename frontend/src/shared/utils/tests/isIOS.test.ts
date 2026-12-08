import { isIOS } from '../isIOS';

describe('isIOS 테스트', () => {
  test.each(['iPhone', 'iPad', 'iPod'])('%s인 경우 true를 반환한다', (device) => {
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({
      userAgent: `Mozilla/5.0 (${device}; CPU OS 18_0 like Mac OS X)`,
      platform: device,
      maxTouchPoints: 5,
    } as Navigator);

    expect(isIOS()).toBe(true);
  });

  test.each([2, 5])('데스크톱 사이트 모드 iPad인 경우 true를 반환한다', (maxTouchPoints) => {
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
      platform: 'MacIntel',
      maxTouchPoints,
    } as Navigator);

    expect(isIOS()).toBe(true);
  });

  test.each([1, 5])('안드로이드 기기는 false를 반환한다', (maxTouchPoints) => {
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
      platform: 'Linux armv8l',
      maxTouchPoints,
    } as Navigator);

    expect(isIOS()).toBe(false);
  });

  test.each([0, 1])(
    '동시 터치 수가 1 이하인 MacIntel 기기는 false를 반환한다',
    (maxTouchPoints) => {
      jest.spyOn(window, 'navigator', 'get').mockReturnValue({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
        platform: 'MacIntel',
        maxTouchPoints,
      } as Navigator);

      expect(isIOS()).toBe(false);
    },
  );
});
