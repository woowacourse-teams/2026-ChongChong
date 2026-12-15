# E2E 테스트

Playwright + 실제 로컬 백엔드를 사용한다. MSW와 API 응답 가로채기를 사용하지 않는다.
기본 `page`는 비로그인 상태에서 시작한다. `authenticatedPage`를 사용하는 테스트만
독립된 계정과 실제 인증 세션을 발급받는다.

## Docker Compose로 시작하기 (권장)

Docker Compose v2와 프로젝트의 Node/pnpm 환경이 필요하다.
Java와 PostgreSQL은 컨테이너 안에서 준비되므로 로컬 설치나 백엔드 `.env`는 필요 없다.
프론트와 Playwright는 로컬에서 실행한다 (Node 22.15 이상).

아래 명령은 `frontend/web`에서 실행한다.

```bash
# 최초 한 번
pnpm install
pnpm test:e2e:install

# PostgreSQL과 E2E 백엔드 빌드·실행, healthcheck 통과까지 대기
pnpm test:e2e:up

# 실제 백엔드에 연결해서 실행
pnpm test:e2e:docker
# 스터디 생성만 실행
pnpm test:e2e:docker src/features/study/e2e.test.ts
# Playwright UI
pnpm test:e2e:docker --ui

# 사용이 끝나면 컨테이너와 테스트 DB 정리
pnpm test:e2e:down
```

저장소 루트에서 직접 실행해도 된다.

```bash
docker compose -f deploy/config/docker-compose.e2e.yml up --build --wait --wait-timeout 180
docker compose -f deploy/config/docker-compose.e2e.yml logs --tail=100 backend
docker compose -f deploy/config/docker-compose.e2e.yml down --volumes
```

- PostgreSQL은 외부 포트를 열지 않고 Compose 내부에서만 사용한다.
- 백엔드는 `127.0.0.1:8080`에 노출된다. 실행 전에 8080 포트를 사용하는 다른 백엔드를 종료한다.
- `test:e2e:docker`는 `E2E_API_URL`을 명시하므로 기존 `.env.e2e.local` 설정보다 우선한다.
- DB healthcheck 통과 후 백엔드가 시작하며, Flyway가 테이블을 준비한다.
  `up --wait`는 백엔드 healthcheck까지 통과해야 성공한다.
- DB는 임시 메모리 파일시스템에 저장된다. PostgreSQL 컨테이너를 중지하면 데이터가 사라진다.
  같은 컨테이너를 계속 실행하는 동안에는 각 테스트 픽스처가 자신이 만든 데이터를 정리한다.
- 첫 빌드는 JDK 이미지와 Gradle 의존성을 내려받아 시간이 걸린다. 이후 빌드는 캐시를 사용한다.
  백엔드를 수정하면 `pnpm test:e2e:up`으로 다시 빌드한다.
- 중간에 테스트가 실패해도 디버깅을 위해 컨테이너는 유지한다. 마친 뒤 `test:e2e:down`을 실행한다.

Compose의 키와 비밀번호는 공개된 테스트 전용 값이다. 실제 카카오 로그인, S3 파일 업로드,
외부 푸시 수신까지 구성한 환경은 아니다. 현재 비인증 smoke와 이미지 없는 스터디 생성 테스트를
실행할 수 있으며, 외부 서비스가 필요한 테스트를 추가할 때 해당 의존성을 별도로 준비한다.

E2E 백엔드는 `bootE2eJar`로 `build/e2e-libs/app-e2e.jar`에 따로 빌드한다.
일반 배포용 `bootJar`와 `backend/Dockerfile`에는 테스트용 로그인 API가 포함되지 않는다.
Docker 빌드 컨텍스트에도 개발자의 `.env`나 자격 증명을 포함하지 않는다.
배포용 Dockerfile은 기존 `backend/.dockerignore`를 사용하고, E2E 빌드는
`backend/Dockerfile.e2e.dockerignore`를 별도로 사용한다.

## 직접 실행하는 백엔드 사용

이미 준비된 테스트 전용 PostgreSQL과 백엔드 설정을 사용하려면 `backend`에서
기존 필수 환경변수(`DB_URL`, JWT, AWS, 카카오 설정 등)를 제공하고 실행한다.

```bash
AUTH_WEB_REFRESH_COOKIE_SECURE=false \
FRONTEND_BASE_URL=http://localhost:3105 \
FRONTEND_ALLOWED_ORIGINS=http://localhost:3105 \
./gradlew bootE2e
```

`bootE2e`는 `local,e2e` 프로필과 `127.0.0.1` 바인딩을 설정한다.
이 명령 자체가 DB나 필수 환경설정을 준비하지는 않는다.
HTTP 환경에서 secure=false는 local 프로필에서만 허용된다.

`frontend/web`에서 백엔드 origin을 지정하고 실행한다.

```bash
E2E_API_URL=http://localhost:8080 pnpm test:e2e
```

또는 `.env.e2e.example`을 `.env.e2e.local`로 복사해 설정한다.
`E2E_API_URL`에는 `/api`를 붙이지 않는다. localhost, 127.0.0.1, ::1의 HTTP(S) origin만 허용한다.
셸 환경변수가 파일보다 우선하며 `.env.local`과 `.env.production`은 읽지 않는다.

## 실행 동작과 결과 확인

Playwright가 `http://localhost:3105`에 전용 Webpack 서버를 띄우고 종료한다.
3105 포트가 사용 중이면 실패한다. 프론트는 3105의 `/api`로 요청하고
Webpack이 선택한 실제 백엔드로 전달한다. 브라우저와 API 픽스처의 쿠키 host가 같아진다.
`global-setup.ts`는 백엔드 `/actuator/health`의 `status: UP`을 확인한다.
백엔드가 꺼져 있으면 skip이 아닌 오류로 처리한다.

```bash
pnpm test:e2e --list # 서버 없이 테스트 목록 확인
pnpm test:e2e:report             # HTML 결과 보기
pnpm type-check:e2e
```

초기 실행 브라우저는 Chromium 하나다. CI에서도 Compose를 준비한 뒤
`pnpm exec playwright install --with-deps chromium`, `pnpm test:e2e:docker` 순서로 실행한다.
CI 워크플로는 아직 추가하지 않았다.

## 파일 역할

```text
webpack.e2e.js                E2E 번들/프록시, MSW와 분석 전송 비활성화
src/
  features/
    login/e2e.test.ts         비인증 화면, CSRF, 보호 경로 인증 검증
    study/e2e.test.ts         스터디 생성, 리드 권한, 새로고침 후 유지 검증
  test/e2e/
    playwright.config.ts     실행 정책, 브라우저, 도메인별 E2E 수집
    env.ts                   환경 파일 로딩과 로컬 API 주소 검증
    global-setup.ts           실제 백엔드 상태 확인
    tsconfig.json            Jest 전역 타입과 분리된 타입 검사
    fixtures/
      test.ts                모든 E2E 테스트의 공용 import 진입점
      api.fixture.ts         테스트별 독립 API 컨텍스트 생성/해제
      auth.fixture.ts        테스트별 계정·세션 발급과 데이터 정리
```

도메인별 E2E 테스트는 `src/features/<도메인>/e2e.test.ts`에 작성한다.
Playwright는 이 파일명만 수집하고 Jest는 해당 파일을 제외한다.
공용 준비/정리 수명주기는 `src/test/e2e/fixtures/`에 둔다.
한 도메인에서만 필요한 도우미는 해당 도메인에 두고, 재사용될 때 공용으로 옮긴다.
공용 요청 함수나 입력 데이터 생성 함수도 필요해질 때 `src/test/e2e/` 아래에 추가한다.

## 테스트 작성

```typescript
import { test, expect } from '../../test/e2e/fixtures/test';

test('로그인 화면이 열린다', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '카카오로 계속하기' })).toBeVisible();
});

test('CSRF 토큰을 발급받는다', async ({ api }) => {
  const response = await api.get('auth/csrf');
  expect(response.status()).toBe(200);
});
```

- spec은 `@playwright/test` 대신 공용 `src/test/e2e/fixtures/test`에서 test와 expect를 가져온다.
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

## 인증 픽스처

```typescript
import { test, expect } from '../../test/e2e/fixtures/test';

test('로그인 이후 기능', async ({ authenticatedPage: page }) => {
  await page.goto('/studies');
  await expect(page).toHaveURL('/studies');
});
```

`authenticatedPage`는 test scope다. 기본 `page`나 기존 `api`를 로그인 상태로 바꾸지 않는다.

1. `page.request`로 `/api/auth/csrf`를 호출해 브라우저와 CSRF 쿠키를 공유한다.
2. CSRF 헤더와 함께 `POST /api/auth/e2e/session`을 호출한다. 백엔드는 매번 새 계정을
   만들고 기존 `AuthTokenService.issue()`와 쿠키 발급 로직으로 실제 세션을 발급한다.
   기존 사용자 ID를 받아 다른 계정으로 로그인하는 기능은 제공하지 않는다.
3. 앱의 보호 페이지 진입 시 기존 CSRF → refresh 흐름으로 메모리 access token을 채운다.
   픽스처는 브라우저에 access token을 직접 주입하지 않는다.
4. `finally`에서 이 계정이 리드인 스터디를 조회·삭제하고 회원 탈퇴 API로 계정과 세션을
   정리한다. 생성 직후 UI 검증이 실패해도 서버에서 스터디를 찾아 정리하며, 정리 실패는
   테스트 실패로 보고한다. 정리에는 세션 발급 응답의 access token을 사용한다.

테스트용 API는 별도 소스 세트에 있으며 `local`과 `e2e` 프로필이 모두 필요하다.
`prod`/`production` 프로필에서는 활성화되지 않는다. CSRF와 CORS 검증은 유지한다.
응답 형식은 기존 refresh 응답과 동일하며 HttpOnly refresh 쿠키를 설정한다.

현재 앱은 메모리 access token과 HttpOnly refresh cookie를 사용한다.
`storageState`에는 메모리 access token이 저장되지 않으며, refresh token이 회전하므로
같은 인증 상태 파일을 여러 테스트에서 재사용하지 않는다. 계정도 테스트별로 분리한다.

카카오 로그인 자체 검증과 로그인 이후 업무 흐름 검증은 분리한다.
이 픽스처는 카카오 OAuth만 생략하며, 실제 백엔드의 인증·인가와 refresh를 사용한다.
인증 응답을 MSW나 Playwright route로 대체하지 않는다.

현재 정리 범위는 해당 계정이 리드인 스터디와 계정·세션이다. 파일 업로드 등 외부 자원을
추가하는 테스트는 해당 자원의 정리를 별도로 준비해야 한다. 프로세스를 강제 종료하면
정리가 실행되지 않을 수 있으므로, 남은 데이터는 실행별 전용 DB를 폐기해 처리한다.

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
