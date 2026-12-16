# 총총 백엔드 에이전트 안내

이 파일은 `backend/`에서 일하는 AI 에이전트(Codex, Claude Code 등)와 사람이 함께 따르는 규칙의 요약이다.
규칙의 원문은 ADR이다. 여기와 ADR이 다르면 ADR을 따르고, 이 파일을 고치는 PR을 낸다.
ADR 목록: [docs/adr/README.md](docs/adr/README.md). ADR을 읽을 때는 머리의 `상태`·`대체`·`일부 대체 관계` 줄도 확인한다.

표시: 표시 없음 = ADR 문장 그대로. **(관례)** = ADR에는 없고 현재 코드·저장소가 따르는 방식. **(합의 필요)** = 이 파일에서 새로 제안하는 팀 규칙.
"프로젝트"·"자주 쓰는 명령" 절은 규칙이 아니라 저장소 사실(`build.gradle`, CI 설정)이다.

이 파일은 팀 공용이다. 개인 선호(답변 언어, 건드리지 않을 영역 등)는 저장소가 아니라 각자의 전역 설정(Codex `~/.codex/AGENTS.md`, Claude Code `~/.claude/CLAUDE.md`)에 둔다.
`backend/AGENTS.override.md`는 만들지 않는다. Codex는 디렉터리마다 override와 AGENTS.md 중 하나만 읽으므로 팀 규칙이 빠진다.
Codex는 Git 루트부터 실행한 디렉터리까지의 AGENTS.md만 읽는다. 백엔드 작업은 `backend/`에서 실행한다.

## 프로젝트

- Java 25, Spring Boot 4.1, Gradle(wrapper), JPA + Flyway, PostgreSQL 16. 기본 패키지 `withoutc.chongchong`.
- (관례) 기본 브랜치는 `dev`다(`main` 아님). 기능 PR의 diff 기준은 `origin/dev`.
- (관례) 브랜치 이름 `be/<작업성격>/[<이슈번호>-]<작업명>`(kebab-case), PR 대상은 `dev`. `.github/scripts/validate-branch-policy.sh`가 검사한다.

## 자주 쓰는 명령 (`backend/`에서)

| 목적 | 명령 |
|---|---|
| 전체 테스트 + 명세 커버리지 | `./gradlew test` (끝나면 `verifyOpenApiCoverage`가 자동 실행) |
| 일부 테스트 | `./gradlew test --tests 'withoutc.chongchong.study.*'` (이때 커버리지 검사는 건너뜀) |
| CI와 같은 검사 | `./gradlew test bootJar -Pci` (Docker 필요: PostgreSQL 테스트) |
| 명세 검사(CI `API documentation` job과 같음) | `cd docs/openapi && npm ci && npm test && npm run lint && npm run bundle && npm run build` |

- Docker가 없으면 PostgreSQL 테스트는 건너뛴다(`disabledWithoutDocker`). CI에서는 돈다. "로컬 통과"라고 쓸 때 Docker 유무를 함께 적는다.
- 아래 규칙 중 일부는 ArchUnit(`src/test/java/withoutc/chongchong/architecture/AdrArchitectureTest.java`)이 `./gradlew test`에서 검사한다.
- 공용 스킬: `adr-review`(ADR 기준 리뷰), `pr-body`(PR 본문 초안). 원본은 `.agents/skills/<이름>/SKILL.md`이고 `.claude/skills/<이름>`은 그 폴더의 심볼릭 링크다. 고칠 때는 원본만 고친다.

## 구조 ([ADR-0002](docs/adr/0002-organize-packages-by-domain.md))

- 최상위는 도메인(`assignment`, `auth`, `comment`, `file`, `notice`, `notification`, `study`, `user`) + `global`.
- 도메인 안에는 필요한 하위 패키지만 만든다. (관례) 이름은 `controller`, `controller.dto`, `service`, `entity`, `repository`, `repository.projection`, `policy`, `exception`.
  (ADR-0002 예시 트리는 `domain`이지만 실제 코드는 모두 `entity`다.)
- `global`에는 도메인 규칙·엔티티·유스케이스를 두지 않는다. 두 도메인이 쓴다는 이유만으로 `global`로 옮기지 않는다.
- 리마인더처럼 공지·과제에 딸린 개념은 소유 도메인에 둔다.

## 레이어 규칙

- DTO([ADR-0005](docs/adr/0005-transfer-data-across-layer-boundaries.md)): HTTP 요청·응답은 전용 Request/Response DTO. Controller와 서비스 경계에서는 DTO를 그대로 써도 된다.
  Request DTO를 Repository까지 넘기지 않는다. 엔티티를 API 응답으로 반환하지 않는다. 변환을 위해 엔티티가 웹 DTO에 의존하지 않는다.
- 응답 조립([ADR-0027](docs/adr/0027-separate-study-response-assembly-from-persistence-types.md)): 스터디 응답 DTO는 다른 도메인의 엔티티·Projection을 직접 참조하지 않는다. 서비스가 값으로 바꿔 넘긴다.
- Projection([ADR-0015](docs/adr/0015-use-records-for-read-projections.md)): `repository.projection` 패키지의 record, 이름 `*Projection`. JPQL로 만들 때는 생성자 표현식을 쓴다.
- 서비스와 권한([ADR-0026](docs/adr/0026-separate-application-service-and-access-policy-responsibilities.md)):
  서비스는 트랜잭션·조회·Policy 호출·도메인 행위·저장 순서를 조율한다. 리소스는 가능하면 `getByIdAndStudyIdOrThrow`처럼 범위를 포함해 조회한다.
  역할·소유권을 조합하는 권한 판단은 `XxxAccessPolicy`의 `requireCanXxx` 메서드에 둔다. Policy는 무상태이고 Repository·HTTP·트랜잭션에 의존하지 않으며 `AuthException`을 던진다.
  예외: 스터디 리더 검사는 `StudyAccessPolicy`가 `StudyMemberException(NOT_STUDY_LEADER)`를 던진다([ADR-0068](docs/adr/0068-keep-not-study-leader-code-in-study-access-policy.md)).
  현재는 Command/Query 서비스를 나누지 않는다. ADR-0026의 재검토 조건(의존성·트랜잭션 요구가 갈라짐 등)이 생기면 다시 논의한다.
- 불변식([ADR-0025](docs/adr/0025-own-stable-invariants-in-domain-model.md)): 모든 생성·변경 경로에서 지킬 규칙은 엔티티의 생성자·정적 팩터리·변경 메서드가 검증하고, 실패는 도메인 `BusinessException` + `ErrorCode`로 던진다.
  예외: `User.name`은 생성 255자, 사용자 수정 8자로 다르다([ADR-0046](docs/adr/0046-separate-user-name-edit-limit-from-social-initialization.md)).
  권한 판별은 상수 쪽에서 비교한다(`LEADER.equals(role)`). 테스트도 `protected` 기본 생성자나 reflection으로 엔티티를 만들지 않는다.
- 예외·오류 응답([ADR-0004](docs/adr/0004-standardize-error-response.md), [ADR-0006](docs/adr/0006-design-common-exception-types.md)): 도메인 예외는 `BusinessException` 상속, 오류 코드는 `ErrorCode` 구현 enum에 문자열로 명시한다.
  도메인 오류는 `{DOMAIN}_{REASON}`, 도메인에 속하지 않는 공통 오류는 `CommonErrorCode`의 `INVALID_INPUT_VALUE`처럼 도메인 이름 없이 쓴다.
- 시간([ADR-0013](docs/adr/0013-unify-application-time-source.md)): 현재 시각은 주입한 `Clock`으로 얻는다. `LocalDateTime.now()`처럼 시스템 시계를 직접 쓰지 않는다.
- 트랜잭션: OSIV는 꺼져 있다([ADR-0065](docs/adr/0065-disable-open-session-in-view.md)). 지연 로딩과 DTO 변환은 트랜잭션 안에서 끝낸다.
  파일 업로드 완료는 S3 확인을 DB 트랜잭션 밖에서 하고, 마지막 쓰기에서 파일 행을 잠그고 다시 확인한다([ADR-0054](docs/adr/0054-separate-upload-verification-from-database-transactions.md)). 이 경로를 바꾸면 ADR-0054를 먼저 읽는다.
  카카오 로그인 Provider 호출은 DB 트랜잭션 밖에서 끝내고 성공한 `SocialUserInfo`만 넘긴다. 연결·응답 제한(기본 2초·3초)은 양수 설정으로 강제한다([ADR-0021](docs/adr/0021-establish-kakao-authorization-code-adapter-boundary.md)).
  S3 호출은 재시도 포함 5초로 제한한다([ADR-0071](docs/adr/0071-limit-s3-call-time-with-retries.md)).
- 이름([ADR-0012](docs/adr/0012-standardize-backend-code-conventions.md)): DTO 팩터리 `from`/`of`/`forXxx`, Controller 파라미터는 인증 정보 → Path → Query → Body 순서,
  본문 없는 수정·삭제 성공은 204, Spring Data Repository에는 `@Repository`를 붙이지 않고, 없을 수 있는 조회는 `Optional`.

## API 명세 우선 ([ADR-0028](docs/adr/0028-adopt-spec-first-api-contracts.md))

- API를 추가·변경하면 구현보다 먼저 `docs/openapi/paths/`, `docs/openapi/components/`의 YAML을 고친다. 구현과 명세는 같은 PR에 넣는다.
- HTTP 인수 테스트의 정상 요청·응답은 명세 스키마로 자동 검증된다. 명세에 없는 endpoint, 성공 테스트가 없는 operation이 있으면 `verifyOpenApiCoverage`가 실패한다.
  단, `x-backend.status`가 `todo`·`in-progress`인 선등록 API는 매핑·성공 호출 필수 대상에서 빠진다. 구현·테스트를 추가할 때 상태를 갱신한다.
- `x-allow-empty-body`: ADR-0028은 `getMySubmissionDetail` 200에만 둔다고 적었지만, 현재 명세에는 사용처가 없다(#348에서 제거, 테스트 지원 코드만 남음). (합의 필요) 새로 쓰려면 먼저 팀에 묻는다.

## 테스트 ([ADR-0003](docs/adr/0003-define-backend-test-strategy.md), [ADR-0031](docs/adr/0031-run-postgresql-specific-tests-with-testcontainers.md))

- 도메인·서비스는 단위 테스트(서비스는 Repository를 mock). 모든 공개 API는 대표 성공 인수 테스트를 최소 하나.
  Repository·Controller 단위 테스트는 기본으로 만들지 않는다. 같은 규칙을 여러 수준에서 중복 검증하지 않는다.
- 기본 DB는 H2(PostgreSQL 모드). upsert, 잠금, 제약, 동시성처럼 PostgreSQL에서만 확인되는 동작은
  `support/PostgresContainerTest`(API는 `PostgresApiTest`)를 상속해 검증한다.
- 공유 컨테이너 테스트에는 클래스별 `@Container`·`@DirtiesContext(AFTER_CLASS)`를 쓰지 않고, 병렬로 돌리지 않는다.
  DB 정리는 `TestDatabaseCleaner`가 테스트 시작 전에 하므로 `@AfterEach`에서 DB를 다시 정리하지 않는다(Fake 상태 정리는 각 테스트 책임).
  마이그레이션·스키마를 바꾸는 테스트는 독립 컨테이너를 쓴다.
- 시간 경계 테스트는 고정 `Clock`을 주입한다([ADR-0013](docs/adr/0013-unify-application-time-source.md)).
- (관례) 운영 코드에 DB 제품명(H2) 분기를 넣지 않는다. ADR-0031이 아니라 ADR-0070이 근거로 든 선례(#288 → #299)다.

## 마이그레이션 ([ADR-0060](docs/adr/0060-preserve-database-compatibility-for-application-rollback.md))

- 위치: `src/main/resources/db/migration/V{n}__*.sql`, Java 마이그레이션은 `src/main/java/db/migration/`.
  (관례) 번호는 현재 가장 큰 번호 + 1. (합의 필요) 다른 열린 PR과 번호가 겹치는지 확인한다.
- 이미 적용한 마이그레이션은 고치지 않는다. DB 수정은 새 버전으로 한다. (합의 필요) `dev`에 병합된 마이그레이션 파일도 고치거나 지우지 않는다.
- 새 마이그레이션은 공존하는 이전 앱과 롤백 대상 릴리스가 읽고 쓸 수 있어야 한다(배포 실패 시 앱만 롤백, DB 유지).
  삭제·이름 변경·타입·제약 변경·저장 값 의미 변경은 추가 → 공존 → 사용 종료 → 삭제로 나눈다. 추가 변경도 DEFAULT·NOT NULL·이전 앱 INSERT를 확인한다.
- 관련 변화가 있으면 대상 이전 릴리스(SHA)를 적고, 실제 PostgreSQL에서 새 앱의 쓰기 이후 이전 앱의 주요 읽기·쓰기를 확인한다.
  재배포 복귀를 지원한다면 이전 앱의 기동·Flyway 검증도 한다. 검증된 릴리스 조합만 구버전 복귀 대상으로 승인한다.
  호환되지 않거나 검증하지 못한 변경은 자동 롤백 대상이 아니다. 별도 배포·복구 계획을 세운다.
- PR 본문에 스키마·쿼리·제약·저장 값·데이터 변환·워커 변화 여부와 검증 명령·결과(또는 확인하지 못한 범위)를 적는다. health UP·Flyway 성공만으로 대신하지 않는다.

## 하지 말 것

- 승인된 ADR의 결론을 고치지 않는다(새 ADR을 쓰고 대체 관계 표시). 오탈자·설명 보완만 허용.
- (합의 필요) ADR과 다른 구조를 "관례"나 일반론으로 새로 만들지 않는다. ADR에 없는 결정이 필요하면 사람에게 묻고, 결정되면 ADR로 남긴다.
- (합의 필요) `.env`, 키, 토큰을 커밋하거나 로그·테스트 fixture에 넣지 않는다.
- (합의 필요) `frontend/`, `deploy/`, `.github/workflows/`는 백엔드 작업 중에 묻지 않고 고치지 않는다.
- (합의 필요) 테스트를 지우거나 `@Disabled`로 통과시키지 않는다. 실패하면 실패한 그대로 보고한다.
- (합의 필요) 포매터가 없으니 건드리지 않은 코드의 줄바꿈·import 순서를 바꾸지 않는다(diff를 작게 유지).
