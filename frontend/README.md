# 총총 Frontend

## 구조와 의존성 관리

`frontend/`를 pnpm workspace 루트로 사용합니다.

| 경로                                                 | 역할                                                    |
| ---------------------------------------------------- | ------------------------------------------------------- |
| [package.json](./package.json)                       | 공통 명령과 pnpm 버전, 공용 Prettier                    |
| [pnpm-workspace.yaml](./pnpm-workspace.yaml)         | 웹·모바일 workspace 설정                                |
| [pnpm-lock.yaml](./pnpm-lock.yaml)                   | 웹·모바일 의존성을 관리하는 단일 lockfile               |
| [web/](./web/)                                       | React·Webpack 웹 코드와 웹 전용 설정·의존성             |
| [mobile/](./mobile/)                                 | Expo·React Native 모바일 코드와 모바일 전용 설정·의존성 |
| [codebuild/buildspec.yml](./codebuild/buildspec.yml) | 웹 검사·빌드·S3 업로드·CloudFront 무효화                |

[.nvmrc](./.nvmrc)의 Node 버전과 루트 `package.json`의 pnpm 버전을 사용합니다.
의존성 설치는 앱별로 나누지 않고 `frontend/`에서 실행합니다.

```sh
pnpm install --frozen-lockfile
```

아래 명령은 모두 `frontend/`를 기준으로 합니다. 루트의 기존 웹 실행·검사 명령은
`web/`의 스크립트로 연결되어 있으며, 포맷 명령은 workspace 전체에 적용됩니다.
`web/`에서 실행하는 `pnpm format`과 `pnpm format:check`도 `frontend/`의 명령으로
연결됩니다. 포맷 제외 경로는 `frontend/.prettierignore`에서 관리합니다.

## 웹

```sh
pnpm start
```

웹 개발 서버는 3005 포트를 사용합니다. 로컬 환경 변수 파일은 `web/.env.local`에 둡니다.

```sh
pnpm type-check
pnpm lint
pnpm format:check
pnpm test --runInBand
```

배포용 빌드는 `pnpm build:development` 또는 `pnpm build:production`으로 실행하고,
결과물은 `web/dist/`에 생성됩니다. 이 명령은 배포 환경 변수와 Sentry 인증이 필요합니다.
환경 변수 검증 항목은 `codebuild/buildspec.yml`을 참고하세요. 로컬 환경 변수 파일은 Git에 추가하지 않습니다.

## 모바일 (Expo)

```sh
pnpm --dir mobile start
```

프로젝트 SDK 57과 호환되는 Expo Go에서 QR 코드를 스캔하거나 development build로 실행합니다.
플랫폼별 실행과 타입 검사는 다음 명령을 사용합니다.

```sh
pnpm --dir mobile android
pnpm --dir mobile ios
pnpm --dir mobile type-check
```

## Tests

### E2E

Docker Desktop을 실행한 뒤, `frontend/web/`에서 진행합니다.

1. 의존성과 테스트 브라우저 설치 (최초 한 번)

   ```bash
   pnpm install --frozen-lockfile
   pnpm exec playwright install chromium
   ```

2. 테스트용 백엔드와 PostgreSQL 실행

   ```bash
   pnpm run test:e2e:up
   ```

3. 테스트 실행

   ```bash
   pnpm run test:e2e
   ```

4. 컨테이너 종료 및 테스트 DB 삭제

   ```bash
   pnpm run test:e2e:down
   ```

첫 빌드에는 시간이 걸릴 수 있습니다. 백엔드를 수정하면 `test:e2e:up`을 다시 실행합니다.
테스트가 실패해도 컨테이너는 유지되며, PostgreSQL 컨테이너를 중지하면 테스트 DB가 삭제됩니다.

UI 모드, 브라우저 표시, 디버깅 등 자세한 실행 방법은
[Playwright 공식 실행 가이드](https://playwright.dev/docs/running-tests)를 참고하세요.
`pnpm test:e2e` 뒤에 실행 옵션을 추가하면 됩니다.

테스트 작성 시 다음 규칙을 따라주세요.

- 도메인 폴더인 `web/src/features/` 아래에 `e2e.test.ts`로 작성합니다. Jest에서는 제외됩니다.
- 공용 설정과 픽스처는 [web/src/test/e2e/](./web/src/test/e2e/)에 둡니다.
- 인증이 필요한 테스트는 [auth.fixture.ts](./web/src/test/e2e/fixtures/auth.fixture.ts)의 `test`와
  `authenticatedPage`를 사용합니다. `expect`는 `@playwright/test`에서 가져옵니다.
  픽스처가 테스트마다 계정/세션을 생성하고 종료 시 리드인 스터디와 계정을 정리합니다.
- 사용자 동작은 UI로 수행하고 `getByRole`, `getByLabel`로 요소를 찾습니다.
  API 호출에는 기본 `request`를, 브라우저와 쿠키를 공유할 때는 `page.request`를 사용합니다.

## Storybook

`.nvmrc`의 Node 버전과 `package.json`의 pnpm 버전을 사용합니다.
`frontend/`에서 아래 명령을 실행합니다. 백엔드·로그인·서비스 환경 변수는 필요하지 않습니다.

```sh
pnpm install --frozen-lockfile
pnpm storybook
```

개발 서버는 한 터미널에서만 실행합니다. 6006 포트 사용 중 오류가 나면 기존 서버를
`Ctrl+C`로 종료한 뒤 다시 실행합니다. HMR 업데이트 파일 오류로 새로고침이 반복되면
개발 서버를 재시작한 뒤 브라우저 페이지를 새로고침합니다.

```sh
pnpm build-storybook
```

정적 결과는 `web/storybook-static/`에 생성됩니다. 정적 HTTP 서버로 해당 폴더를 제공하면
브라우저에서 확인할 수 있습니다. 서비스 `web/dist/`와 분리하며 Git에는 추가하지 않습니다.

설정은 `web/.storybook/`, 스토리는 `web/src/`의 대상 옆에 `<Component>.stories.tsx`로 둡니다.
기존 `Button.stories.tsx`처럼 CSF 객체 형식의 `Meta`·`StoryObj`, 기본 `args`,
속성 설명과 `argTypes`를 작성합니다. `tags: ['autodocs']`로 Docs를 생성합니다.
전역 스타일·폰트는 공통 preview 설정을 사용하고 서비스 진입점은 import하지 않습니다.

## 이미지 최적화

배포 빌드(`build:development`, `build:production`)에서 사용하는 PNG는 무손실 압축하고,
SVG는 벡터와 `viewBox`를 유지하며 최적화합니다. SVG 내부의 Base64 PNG도
기존 포맷을 유지하며 무손실 압축합니다. 원본 파일은 수정하지 않습니다.

WebP 변환이나 크기 조절이 필요하면 import에 크기를 지정합니다. 로컬 서버에서도 동작합니다.

```tsx
// 40px로 표시할 아이콘을 3배 해상도로 생성합니다.
import logo from './header-icon.svg?width=120&as=webp';
import photo from './photo.png?width=600&as=webp';
```

생성 파일은 Webpack이 빌드 결과에 포함하므로 직접 만들거나 저장소에 추가하지 않습니다.
`width`는 실제 표시 너비의 2~3배로 지정하고, 같은 원본도 화면별로 다른 크기를 사용할 수 있습니다.
일반 SVG import는 벡터로 유지됩니다. 로컬에서는 일반 PNG/SVG 압축을 생략하여 개발 속도를 유지합니다.

이미지 변환 설정은 `web/webpack.common.js`, 구현은 `web/scripts/images.mjs`에서 관리합니다.
변경 후 웹 빌드 결과의 이미지 크기·투명도·화질을 확인합니다.

## 릴리스 절차

웹 배포 담당자를 위한 릴리스 절차입니다.
버전은 웹 변경을 기준으로 결정합니다.
아래는 `1.0.0`에서 버그 수정 버전 `1.0.1`을 배포하는 예시입니다.

1. [CHANGELOG.md](./CHANGELOG.md)의 `[Unreleased]` 내용을 `[1.0.1] - YYYY-MM-DD` 항목으로 확정합니다.
2. 변경 기록 맨 위에 새로운 `[Unreleased]` 섹션을 추가합니다.
3. [web/package.json](./web/package.json)의 `version`을 `1.0.1`로 변경하고, 위 변경 사항을 포함한 PR을 작성해 `dev`에 병합합니다.
4. `dev → prod` PR을 병합하고 배포합니다. **배포 성공과 주요 기능의 정상 동작을 확인합니다.**
5. 배포 시스템에서 **실제로 배포한 커밋 SHA**를 확인하고, 해당 커밋에 `frontend-v1.0.1` 태그를 생성합니다.
6. GitHub Release에서 해당 태그를 선택하고 제목을 `Frontend v1.0.1`로 작성합니다. CHANGELOG의 해당 버전 내용만 복사하고, 운영 배포 시각과 커밋 해시를 함께 기록해 게시합니다.

릴리스 준비 이후 FE 변경이 추가되었다면, `prod` 병합 전에 버전과 CHANGELOG를 다시 확인합니다.
