# Architecture Decision Records

[← 프로젝트 소개와 문서 목록](../../../README.md)

Architecture Decision Record(ADR)는 백엔드에 영향을 주는 중요한 기술적 결정을 배경 및 근거와 함께 기록한다.
ADR은 코드가 무엇을 하는지만 설명하지 않고, 당시 어떤 대안을 검토했고 왜 현재 방식을 선택했는지 남기는 것을 목적으로 한다.

## 문서 규칙

- ADR은 `backend/docs/adr`에 저장한다.
- 파일명은 `NNNN-kebab-case-title.md` 형식을 사용한다.
- 번호는 네 자리 일련번호이며, 기존 번호를 재사용하지 않는다.
- 하나의 ADR에는 함께 승인하거나 철회할 수 있는 하나의 결정만 기록한다.
- 새 ADR은 [템플릿](template.md)을 복사하여 작성하고 아래 목록에 추가한다.
- 기존 결정을 바꿀 때는 기존 문서의 결론을 고치지 않고 새 ADR을 작성하며 두 문서에 대체 관계를 표시한다.
- 오탈자나 의미를 바꾸지 않는 설명 보완은 승인된 ADR에서도 수정할 수 있다.

## ADR 목록

### 최근 ADR

| 번호 | 제목 |
| --- | --- |
| [0072](0072-exit-backend-on-heap-exhaustion-and-keep-restart-policy.md) | 백엔드 재시작 정책은 그대로 두고, 힙이 부족하면 JVM을 종료한다 |
| [0070](0070-limit-assignment-lock-wait-on-submission.md) | 과제 제출의 과제 행 잠금 대기를 3초로 제한한다 |
| [0067](0067-fit-graceful-shutdown-within-docker-stop-timeout.md) | 앱 종료에 걸리는 시간을 docker stop 대기 시간 안으로 줄인다 |
| [0066](0066-fix-assignment-list-order-with-first-page-time.md) | 과제 목록 무한 스크롤의 정렬 기준 시각을 첫 페이지 조회 시각으로 고정한다 |
| [0065](0065-disable-open-session-in-view.md) | OSIV를 끄고 DB 연결을 트랜잭션이 끝날 때 반납한다 |
| [0063](0063-protect-first-notice-read-at-with-row-lock.md) | 공지 최초 읽음 시각을 수신자 행 잠금으로 보존한다 |
| [0062](0062-aggregate-leader-list-progress-in-query.md) | 리더 공지·과제 목록의 진행 상황을 집계 쿼리로 조회한다 |
| [0061](0061-clean-up-orphan-files-with-mark-and-sweep.md) | 고아 파일을 표시 후 수거 방식의 배치로 정리한다 (초안) |
| [0060](0060-preserve-database-compatibility-for-application-rollback.md) | 앱 롤백 시 DB를 유지하고 이전 앱과 호환되게 마이그레이션한다 |
| [0059](0059-query-calendar-events-from-current-content.md) | 캘린더는 원본 콘텐츠의 현재 상태를 월간 이벤트로 조회한다 |
| [0058](0058-preserve-study-profile-images-with-home-inheritance.md) | 홈 프로필 이미지 변경을 모든 참여 스터디 조회에 함께 반영한다 |
| [0057](0057-reference-comment-resources-by-type-and-id.md) | 댓글 원문을 resourceType과 resourceId로 참조한다 |
| [0056](0056-issue-notice-image-urls-after-access-check.md) | 공지 첨부 조회 URL은 조회 권한 확인 후 발급한다 |
| [0055](0055-connect-completed-files-to-notices.md) | 공지 첨부는 업로드 완료 파일의 연결로 처리한다 |
| [0054](0054-separate-upload-verification-from-database-transactions.md) | 업로드 검증의 S3 호출과 DB 트랜잭션을 분리한다 |
| [0051](0051-allow-multiple-auth-sessions-per-user.md)                                    | 사용자당 여러 인증 세션을 허용한다 |
| [0045](0045-delete-notifications-with-resources.md)                                    | 자원 삭제 시 관련 인앱 알림을 삭제한다 |
| [0046](0046-separate-user-name-edit-limit-from-social-initialization.md)                 | 사용자 이름 수정 제한을 소셜 프로필 초기화 제한과 구분한다 |
| [0047](0047-sync-home-name-to-current-study-memberships.md)                               | 홈 이름 변경을 현재 참여 스터디의 멤버 이름에 동기화한다 |
| [0048](0048-expire-study-invite-tokens-after-three-days.md)                                | 스터디 초대 토큰에 3일 만료를 적용한다 |
| [0049](0049-record-push-clicks-on-deliveries.md)                                           | NotificationDelivery에 최초 푸시 클릭 시각을 기록한다 |
| [0050](0050-authenticate-push-click-recording-with-signed-capability-tokens.md)            | 서명된 단기 토큰으로 푸시 클릭 기록을 인증한다 |

### 이전 ADR
| 번호                                                                            | 제목                                        |
|-------------------------------------------------------------------------------| ------------------------------------------- |
| [0001](0001-adopt-architecture-decision-records.md)                           | Architecture Decision Record를 도입한다     |
| [0002](0002-organize-packages-by-domain.md)                                   | 도메인 중심으로 패키지를 구성한다           |
| [0003](0003-define-backend-test-strategy.md)                                  | 백엔드 테스트 범위와 역할을 정의한다        |
| [0004](0004-standardize-error-response.md)                                    | 에러 응답과 에러 코드 형식을 통일한다       |
| [0005](0005-transfer-data-across-layer-boundaries.md)                         | 레이어 경계에서 전용 데이터 객체를 사용한다 |
| [0006](0006-design-common-exception-types.md)                                 | 공통 예외 처리 타입의 책임을 분리한다       |
| [0007](0007-establish-access-token-authentication-boundary.md)                | Access Token 인증 경계를 구성한다 |
| [0008](0008-establish-auth-token-and-session-lifecycle.md)                    | 인증 토큰 발급과 세션 생명주기를 정의한다 |
| [0009](0009-establish-provider-independent-social-login-boundary.md)          | 제공자 독립 소셜 로그인 경계를 구성한다 |
| [0010](0010-choose-per-study-count-queries-for-my-study-list.md)              | 내 스터디 목록에서 스터디별 집계 쿼리를 사용한다 |
| [0011](0011-explicitly-delete-study-dependencies.md)                          | 스터디 삭제 시 하위 데이터를 서비스에서 명시적으로 삭제한다 |
| [0012](0012-standardize-backend-code-conventions.md)                          | 백엔드 코드의 이름과 생성 형식을 통일한다 |
| [0013](0013-unify-application-time-source.md)                                 | 애플리케이션 기준 시각을 Clock으로 통일한다 |
| [0014](0014-introduce-cursor-page-request.md)                                 | 커서 페이지 요청을 값 객체로 관리한다 |
| [0015](0015-use-records-for-read-projections.md)                              | 조회 Projection을 record로 정의한다 |
| [0016](0016-establish-backend-ci-cd-pipeline.md)                              | AWS 관리형 서비스로 백엔드 CI/CD 파이프라인을 구성한다 |
| [0017](0017-use-personal-aws-account-for-temporary-development-deployment.md) | 개인 AWS 계정에 임시 개발 배포 환경을 구성한다 |
| [0018](0018-define-rn-social-login-http-contract.md)                          | RN 소셜 로그인 HTTP 계약을 정의한다 |
| [0019](0019-defer-notice-read-concurrency-strategy.md)                        | 공지 읽음 시각의 동시성 보장 방식을 후속 결정으로 유보한다 (0063으로 대체) |
| [0020](0020-establish-web-authentication-token-boundary.md)                   | 웹 인증 토큰 전달 경계를 구성한다 |
| [0021](0021-establish-kakao-authorization-code-adapter-boundary.md)           | Kakao Authorization Code Adapter 경계를 구성한다 |
| [0022](0022-explicitly-delete-study-member-dependencies.md)                   | 스터디 멤버 제거 시 종속 데이터를 명시적으로 삭제한다 |
| [0023](0023-introduce-openapi-api-documentation.md)                           | OpenAPI 기반 API 문서화를 도입한다 |
| [0024](0024-use-database-cascades-for-hard-delete.md)                         | 하드 삭제 시 데이터베이스 외래 키 CASCADE로 종속 데이터를 삭제한다 |
| [0025](0025-own-stable-invariants-in-domain-model.md)                         | 모든 생성 경로에서 성립할 불변식은 도메인 모델이 보호한다 |
| [0026](0026-separate-application-service-and-access-policy-responsibilities.md) | 애플리케이션 서비스와 접근 정책의 책임을 분리한다 |
| [0027](0027-separate-study-response-assembly-from-persistence-types.md)         | 스터디 조회 응답 조립과 영속 타입 의존을 분리한다   |
| [0028](0028-adopt-spec-first-api-contracts.md)                                  | 명세 우선 API 계약을 채택한다 |
| [0029](0029-protect-study-membership-limits-with-row-locks.md)                  | 스터디 멤버십 상한을 행 잠금과 트랜잭션으로 보호한다 |
| [0030](0030-manage-push-tokens-by-installation.md)                              | 설치 단위 upsert와 활성 상태로 푸시 토큰을 관리한다 |
| [0031](0031-run-postgresql-specific-tests-with-testcontainers.md)               | Testcontainers PostgreSQL로 데이터베이스 특화 테스트를 실행하고 CI에서 Docker를 확인한다 |
| [0032](0032-use-submitted-at-as-assignment-submission-state.md)                  | 제출 시각을 과제 제출 상태의 단일 기준으로 사용한다 |
| [0033](0033-create-logical-reminder-notifications.md)                            | 리마인드 시각에 논리 알림을 생성하고 발송·동시성 전략은 후속으로 결정한다 |
| [0034](0034-delete-user-account-in-one-transaction.md)                             | 사용자 탈퇴를 단일 트랜잭션에서 검증하고 삭제한다 |
| [0035](0035-detect-notification-events-in-backend-and-separate-channel-delivery.md) | 수동 알림 검증 방식 검토 및 선택 |
| [0036](0036-provide-user-id-in-login-response.md)                                    | 로그인 응답에 사용자 식별자를 제공한다 |
| [0037](0037-manage-browser-web-push-subscriptions.md)                                 | 브라우저 Web Push 구독을 endpoint 단위로 관리한다 |
| [0038](0038-separate-logical-notifications-and-web-push-delivery.md)                   | 논리 알림과 Web Push 전달을 NotificationDelivery 파이프라인으로 분리한다 |
| [0039](0039-use-fixed-length-keyed-study-invite-tokens.md)                             | 고정 길이 키 기반 스터디 초대 토큰을 사용한다 |
| [0040](0040-manage-web-push-subscriptions-by-installation.md)                           | 브라우저 Web Push 구독에 설치 식별자를 사용한다 |
| [0041](0041-collect-structured-backend-logs-with-cloudwatch.md)                         | 백엔드 구조화 로그를 CloudWatch Logs로 수집한다 |
| [0042](0042-expose-backend-http-metrics-for-prometheus.md)                              | 백엔드 HTTP 메트릭을 Prometheus 형식으로 노출한다 |
| [0043](0043-collect-http-metrics-with-adot-and-amp.md)                                  | ADOT으로 HTTP 메트릭을 수집해 AMP에 저장한다 |
| [0044](0044-collect-http-metrics-with-adot-and-cloudwatch.md)                           | ADOT으로 HTTP 메트릭을 수집해 CloudWatch에 저장한다 |
| [0052](0052-use-presigned-urls-for-file-uploads.md)                             | 첨부파일 업로드에 S3 Presigned URL을 사용한다 |
| [0053](0053-stage-notice-attachments-before-storage-verification.md) | 공지 첨부를 실제 업로드 검증과 분리해 단계적으로 구현한다 |
