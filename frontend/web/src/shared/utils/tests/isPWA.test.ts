import { isPWA } from '../isPWA';

function mockMatchMedia(isStandalone: boolean) {
  // jsdom은 matchMedia를 구현하지 않아 현재 표시 모드를 직접 설정한다.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: query === '(display-mode: standalone)' && isStandalone,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }),
  });
}

describe('isPWA 테스트', () => {
  const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  beforeEach(() => {
    mockMatchMedia(false);
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({} as Navigator);
  });

  afterEach(() => {
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', originalMatchMedia);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  test('navigator.standalone이 true이면 true를 반환한다', () => {
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({ standalone: true } as Navigator);

    expect(isPWA()).toBe(true);
  });

  test('navigator.standalone이 false이면 false를 반환한다', () => {
    jest.spyOn(window, 'navigator', 'get').mockReturnValue({ standalone: false } as Navigator);

    expect(isPWA()).toBe(false);
  });

  test('navigator.standalone 속성이 없으면 false를 반환한다', () => {
    expect(isPWA()).toBe(false);
  });

  test('standalone 표시 모드이면 true를 반환한다', () => {
    mockMatchMedia(true);

    expect(isPWA()).toBe(true);
  });

  test('standalone 표시 모드가 아니면 false를 반환한다', () => {
    mockMatchMedia(false);

    expect(isPWA()).toBe(false);
  });
});
