# E2E 테스트

Playwright + 실제 로컬 백엔드를 사용한다. MSW와 API 응답 가로채기를 사용하지 않는다.
현재 인증은 연결하지 않았으며 모든 테스트는 비로그인 상태에서 시작한다.

## 시작하기

아래 명령은 `frontend/web`에서 실행한다. 프로젝트의 Node/pnpm 환경을 사용한다
(환경 파일 로딩에는 Node 22.15 이상이 필요하다).

```bash
pnpm install
pnpm test:e2e:install
cp .env.e2e.example .env.e2e.local
```

백엔드와 필요한 DB/의존 서비스를 먼저 실행한다. E2E는 백엔드를 자동 실행하거나 DB를 초기화하지 않는다.
백엔드의 기존 실행 환경에 다음 값을 적용한다. 기존 필수 설정값은 유지한다.

```dotenv
SPRING_PROFILES_ACTIVE=local
AUTH_WEB_REFRESH_COOKIE_SECURE=false
FRONTEND_BASE_URL=http://localhost:3105
FRONTEND_ALLOWED_ORIGINS=http://localhost:3105
```

HTTP 로컬 환경에서 CSRF/refresh 쿠키를 사용할 수 있도록 `local` 프로필과
`AUTH_WEB_REFRESH_COOKIE_SECURE=false`를 함께 설정한다. 백엔드는 local 이외 프로필에서
secure=false를 허용하지 않는다. 다른 프론트도 함께 사용한다면 allowed origins에 기존 origin도 포함한다.
개인 개발 데이터와 분리된 테스트용 DB를 권장한다.

`.env.e2e.local`의 `E2E_API_URL`은 기본 `http://localhost:8080`이다.
`/api`를 붙이지 않는다. localhost, 127.0.0.1, ::1의 HTTP(S) origin만 허용한다.
셸 환경변수가 파일보다 우선하며 `.env.local`과 `.env.production`은 읽지 않는다.

```bash
pnpm test:e2e                     # 전체 실행
pnpm test:e2e:ui                  # UI에서 테스트 선택/재실행
pnpm test:e2e:debug               # 단계별 디버깅
pnpm exec playwright test --list # 수집된 테스트 확인 (서버 불필요)
pnpm exec playwright test -g '보호 페이지'
pnpm test:e2e:report              # HTML 결과 보기
pnpm type-check:e2e
```

Playwright가 `http://localhost:3105`에 전용 Webpack 서버를 띄우고 종료한다.
3105 포트가 사용 중이면 실패하므로 다른 서버를 종료한 뒤 실행한다.
기존 3005 개발 서버는 재사용하지 않는다. 프론트는 3105의 `/api`로 요청하며
Webpack이 실제 백엔드로 전달한다. 동일 origin이므로 브라우저와 API 픽스처의 쿠키 host를 맞추기 쉽다.
`global-setup.ts`가 백엔드의 `/actuator/health` 응답과 `status: UP`을 확인한다.
백엔드가 꺼져 있으면 skip/성공으로 처리하지 않고 원인을 포함한 오류를 낸다.

초기 실행 브라우저는 Chromium 하나다. 필요하면 config의 projects에 Firefox/WebKit을 추가하고
해당 브라우저를 설치한다. CI에서도 백엔드 준비 후 `pnpm exec playwright install --with-deps chromium`,
`pnpm test:e2e` 순서로 실행한다. 현재 CI 워크플로는 추가하지 않았다.

## 파일 역할

```text
playwright.config.ts          실행 정책, 브라우저, 전용 서버, 실패 결과
webpack.e2e.js                E2E 번들/프록시, MSW와 분석 전송 비활성화
e2e/
  env.ts                     환경 파일 로딩과 로컬 API 주소 검증
  global-setup.ts             실제 백엔드 상태 확인
  tsconfig.json              Jest 전역 타입과 분리된 타입 검사
  fixtures/
    test.ts                  모든 spec의 공용 import 진입점
    api.fixture.ts           테스트별 독립 API 컨텍스트 생성/해제
  specs/
    smoke.spec.ts            비인증 화면, 실제 CSRF, 보호 경로 진입 예제
```

업무별 테스트가 늘면 `specs/study/`, `specs/assignment/`처럼 나눈다.
여러 테스트에서 사용하는 준비/정리 수명주기는 `fixtures/`에 둔다.
한 spec에서만 필요한 픽스처는 그 spec 옆에 두고 재사용될 때 공용으로 올린다.
순수 요청 함수는 필요할 때 `helpers/`, 입력 데이터 생성 함수는 `data/`,
반복되는 화면 조작은 `pages/`에 둔다. 사용하지 않는 빈 추상화는 미리 만들지 않는다.

## 테스트 작성

```typescript
import { test, expect } from '../fixtures/test';

test('로그인 화면이 열린다', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '카카오로 계속하기' })).toBeVisible();
});

test('CSRF 토큰을 발급받는다', async ({ api }) => {
  const response = await api.get('auth/csrf');
  expect(response.status()).toBe(200);
});
```

- spec은 `@playwright/test` 대신 공용 `fixtures/test`에서 test와 expect를 가져온다.
- `page`/`context`는 Playwright의 테스트별 격리를 그대로 사용한다.
- `api`는 `/api/`를 baseURL로 사용한다. **`auth/csrf`처럼 선행 `/` 없이** 요청한다.
  `/auth/csrf`를 전달하면 URL 규칙상 `/api/`가 빠진다.
- `api` 쿠키는 브라우저와 독립적이다. 브라우저 쿠키 공유가 필요하면 `page.request`를 쓰고
  `/api/auth/csrf`처럼 전체 경로를 전달한다. 쿠키 공유만으로 메모리 access token까지 공유되지는 않는다.
- `use()` 앞에 준비를, `finally`에 해제를 둔다. API context dispose는 연결/메모리 해제이며 DB 데이터 삭제가 아니다.
- 사용자 동작은 UI에서 수행하고 결과를 검증한다. API는 준비/정리와 필요한 서버 상태 검증에 쓴다.
- `getByRole`, `getByLabel`과 자동 재시도 assertion을 우선한다. 고정 sleep과 테스트 실행 순서에 의존하지 않는다.
- 현재 worker=1/retries=0이다. 데이터 격리가 준비되면 병렬 실행을 늘린다.
  순차 실행도 이전 테스트의 데이터에 의존해도 된다는 의미는 아니다.

## 인증 픽스처 연결 계획 (아직 구현하지 않음)

현재 앱은 메모리 access token과 HttpOnly refresh cookie를 사용한다.
보호 페이지 진입 시 CSRF 발급 → refresh 요청으로 세션을 복원한다.
`storageState`에는 메모리 access token이 저장되지 않으며,
refresh token이 회전하므로 같은 state 파일을 여러 테스트에 반복 복제하는 방식은 사용하지 않는다.

백엔드 팀과 다음을 합의한 뒤 `fixtures/auth.fixture.ts`를 구현한다.

1. local/test 환경에서 독립된 테스트 계정·세션을 발급하는 수단과 요청/응답 계약.
2. CSRF, refresh 쿠키, 실제 토큰 갱신 경로를 유지하는 로그인 방법.
3. 테스트 계정과 생성 데이터의 정리 수단 및 소유권.

인증이 필요한 spec만 명시적으로 인증 픽스처를 선택하게 한다. 기본 `page`를 전역 로그인 상태로 바꾸지 않는다.
계정 확보는 필요하면 worker scope로 하되, 브라우저와 세션은 test scope로 격리한다.
동일 계정의 서버 상태를 변경하는 테스트는 계정까지 분리하거나 데이터를 명확히 격리한다.
로그아웃·세션 만료 테스트는 자신만의 세션을 사용한다.
공용 진입점 `fixtures/test.ts`에서 픽스처를 합성해 기존 spec의 import를 유지한다.
인증 상태 파일이 필요해지면 git에서 제외한 `e2e/.auth/`에 둔다.

카카오 로그인 자체 검증과 로그인 이후 업무 흐름 검증은 분리한다.
이번 구성은 수동 로그인 저장/자동 카카오 로그인/인증 우회를 구현하지 않는다.

## 데이터와 결과물

향후 `fixtures/study.fixture.ts` 등에서 테스트마다 고유한 이름으로 자원을 생성하고,
반환받은 ID를 보관해 `finally`에서 자신이 만든 자원만 역순으로 삭제한다.
정리 실패도 보고하며 재시도/중단으로 남은 데이터를 처리하는 별도 정책을 정한다.
공용 DB 전체 삭제나 다른 테스트 데이터 재사용은 하지 않는다.

실패한 실행의 trace/스크린샷은 `test-results/`, HTML 리포트는 `playwright-report/`에 저장한다.
두 폴더와 인증 파일은 git에서 제외한다. trace에는 API 응답 등 민감한 데이터가 포함될 수 있으므로
테스트 전용 계정을 사용하고 공유 전 확인한다.
E2E spec은 Jest 수집에서 제외된다. 앱 타입 검사는 `pnpm type-check`,
E2E 타입 검사는 `pnpm type-check:e2e`로 각각 실행한다.

## 참고

- [Playwright fixtures](https://playwright.dev/docs/test-fixtures)
- [Web server](https://playwright.dev/docs/test-webserver)
- [Authentication](https://playwright.dev/docs/auth)
