package withoutc.chongchong.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noMethods;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaModifier;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import jakarta.persistence.Entity;
import org.springframework.data.repository.Repository;
import org.springframework.transaction.annotation.Transactional;

// 도입 1단계: origin/dev 03d5da4e 기준 위반 0건인 규칙만 둔다.
// 위반이 남은 규칙은 아래 "2단계"에 주석으로 두고, 고친 뒤 하나씩 켠다.
// 범위: 백엔드 전체(알림 패키지 포함).
// 표시: [ADR] ADR 문장 그대로, [강화] ADR보다 넓게 잡은 근사 규칙(팀 합의 필요).
@AnalyzeClasses(packages = "withoutc.chongchong", importOptions = ImportOption.DoNotIncludeTests.class)
class AdrArchitectureTest {

    private static final String ROOT = "withoutc.chongchong";

    // [ADR] ADR-0002 global은 특정 도메인의 규칙·엔티티·유스케이스를 포함하지 않는다.
    @ArchTest
    static final ArchRule global은_도메인에_의존하지_않는다 = noClasses()
            .that().resideInAPackage(ROOT + ".global..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    ROOT + ".assignment..", ROOT + ".auth..", ROOT + ".comment..", ROOT + ".file..",
                    ROOT + ".notice..", ROOT + ".notification..", ROOT + ".study..", ROOT + ".user.."
            )
            .because("ADR-0002: global은 특정 도메인의 규칙, 엔티티 또는 유스케이스를 포함하지 않는다");

    // [ADR] ADR-0005 도메인 객체와 영속성 Entity를 API 응답으로 직접 반환하지 않는다.
    @ArchTest
    static final ArchRule controller는_엔티티를_반환하지_않는다 = methods()
            .that().areDeclaredInClassesThat().resideInAPackage("..controller")
            .and().arePublic()
            .should(notReturnEntity())
            .because("ADR-0005: 도메인 객체와 영속성 Entity를 API 응답으로 직접 반환하지 않는다");

    // [강화] ADR-0005는 Request DTO 전달만 금지한다. 이 규칙은 Response 등 controller.dto 전체 의존을 막는다.
    @ArchTest
    static final ArchRule repository는_웹_DTO에_의존하지_않는다 = noClasses()
            .that().resideInAPackage("..repository..")
            .should().dependOnClassesThat().resideInAPackage("..controller.dto..")
            .because("ADR-0005: Request DTO를 Repository까지 전달하지 않는다");

    // [ADR] ADR-0005 변환을 위해 도메인 객체가 웹 DTO에 의존하지 않게 한다.
    @ArchTest
    static final ArchRule entity는_웹_계층에_의존하지_않는다 = noClasses()
            .that().resideInAPackage("..entity..")
            .should().dependOnClassesThat().resideInAPackage("..controller..")
            .because("ADR-0005: 변환을 위해 도메인 객체가 웹 DTO에 의존하지 않게 한다");

    // [ADR] ADR-0027 Study 응답 DTO는 sibling 도메인의 영속 타입을 직접 참조하지 않는다.
    @ArchTest
    static final ArchRule study_응답_DTO는_다른_도메인_영속_타입을_모른다 = noClasses()
            .that().resideInAPackage(ROOT + ".study.controller.dto..")
            .should().dependOnClassesThat(DescribedPredicate.describe(
                    "다른 도메인의 @Entity 또는 Projection",
                    c -> isPersistenceType(c) && !c.getPackageName().startsWith(ROOT + ".study")
            ))
            .because("ADR-0027: Study 응답 DTO는 sibling 도메인의 영속 타입을 직접 참조하지 않는다");

    // [강화] ADR-0006 도메인 예외는 BusinessException을 상속한다. 비즈니스 예외인지를 의미가 아니라
    // exception 패키지와 *Exception 이름으로 판단하므로, 기술 예외가 생기면 거짓 경보가 날 수 있다.
    @ArchTest
    static final ArchRule 도메인_예외는_BusinessException을_상속한다 = classes()
            .that().resideInAPackage("..exception..")
            .and().haveSimpleNameEndingWith("Exception")
            .and().doNotHaveSimpleName("BusinessException")
            .should().beAssignableTo(ROOT + ".global.exception.BusinessException")
            .because("ADR-0006: BusinessException은 도메인별 비즈니스 예외의 공통 부모다");

    // [ADR] ADR-0006 도메인 에러 코드 enum도 ErrorCode를 구현한다.
    @ArchTest
    static final ArchRule 에러_코드_enum은_ErrorCode를_구현한다 = classes()
            .that().haveSimpleNameEndingWith("ErrorCode").and().areEnums()
            .should().implement(ROOT + ".global.exception.code.ErrorCode")
            .because("ADR-0006: 도메인 에러 코드 enum도 같은 ErrorCode 인터페이스를 구현한다");

    // [ADR] ADR-0013 현재 시각은 TimeConfig의 Clock으로 얻는다.
    // 아래 API 목록만 잡는 부분 검사다. 목록 밖의 시스템 시계 사용(예: Clock.systemUTC())은 잡지 않는다.
    // callMethod에 인자 타입을 주지 않았으므로 인자 없는 now()만 잡는다. now(ZoneId) 오버로드도 시스템 시계를 쓰지만 잡지 않는다.
    @ArchTest
    static final ArchRule 현재_시각은_Clock으로_얻는다 = noClasses()
            .should().callMethod(java.time.LocalDateTime.class, "now")
            .orShould().callMethod(java.time.LocalDate.class, "now")
            .orShould().callMethod(java.time.Instant.class, "now")
            .orShould().callMethod(java.time.ZonedDateTime.class, "now")
            .orShould().callMethod(java.time.OffsetDateTime.class, "now")
            .orShould().callMethod(java.time.ZoneId.class, "systemDefault")
            .orShould().callMethod(java.time.Clock.class, "systemDefaultZone")
            .orShould().callMethod(System.class, "currentTimeMillis")
            .because("ADR-0013: 현재 시각이 필요하면 TimeConfig가 제공하는 Clock을 주입받아 사용한다");

    // [ADR] ADR-0015 Projection은 repository.projection 패키지의 record다.
    @ArchTest
    static final ArchRule Projection은_record다 = classes()
            .that().haveSimpleNameEndingWith("Projection").and().areTopLevelClasses()
            .should().beRecords()
            .andShould().resideInAPackage("..repository.projection..")
            .because("ADR-0015: 읽기 전용 Projection은 repository.projection 패키지의 record로 정의한다");

    // [ADR] ADR-0026 Policy는 Repository, HTTP 요청·응답과 트랜잭션에 의존하지 않는다.
    // 트랜잭션은 클래스·메서드의 @Transactional과 트랜잭션 API(org.springframework.transaction, jakarta.transaction)
    // 의존을 모두 잡는다.
    // [강화] "..repository.." 패키지 전체를 막으므로 repository.projection의 record(값)를 인자로 받는 것도 막는다.
    // ADR은 "판정에 필요한 값을 전달받아 결정한다"고 하므로 Projection 값을 받는 것은 허용된다. 좁히려면
    // "..repository.."를 Repository 인터페이스 의존(아래 areAssignableTo)만 남기고 지운다. 팀이 정한다.
    @ArchTest
    static final ArchRule AccessPolicy는_인프라에_의존하지_않는다 = noClasses()
            .that().haveSimpleNameEndingWith("AccessPolicy")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..repository..", "jakarta.servlet..", "org.springframework.transaction..", "jakarta.transaction.."
            )
            .orShould().dependOnClassesThat().areAssignableTo(Repository.class)
            .orShould().beAnnotatedWith(Transactional.class)
            .orShould().beAnnotatedWith(jakarta.transaction.Transactional.class)
            .because("ADR-0026: Policy는 Repository, HTTP 요청·응답과 트랜잭션에 의존하지 않는다");

    // [ADR] ADR-0026 Policy는 트랜잭션에 의존하지 않는다(메서드에 붙은 @Transactional).
    @ArchTest
    static final ArchRule AccessPolicy_메서드는_트랜잭션을_선언하지_않는다 = noMethods()
            .that().areDeclaredInClassesThat().haveSimpleNameEndingWith("AccessPolicy")
            .should().beAnnotatedWith(Transactional.class)
            .orShould().beAnnotatedWith(jakarta.transaction.Transactional.class)
            .because("ADR-0026: Policy는 트랜잭션에 의존하지 않는다");

    // [ADR] ADR-0026 Policy는 상태를 갖지 않는다.
    @ArchTest
    static final ArchRule AccessPolicy는_상태가_없다 = classes()
            .that().haveSimpleNameEndingWith("AccessPolicy")
            .should(haveNoInstanceFields())
            .because("ADR-0026: Policy는 상태를 갖지 않는다");

    // [강화] ADR-0026 권한 판단은 Policy가 담당한다. 서비스가 AuthException을 직접 만드는 것을 금지해 근사한다.
    // 인증 자체를 다루는 auth 서비스는 뺀다.
    @ArchTest
    static final ArchRule 서비스는_AuthException을_직접_만들지_않는다 = noClasses()
            .that().resideInAPackage("..service..")
            .and().resideOutsideOfPackage(ROOT + ".auth..")
            .should().callConstructorWhere(DescribedPredicate.describe(
                    "new AuthException(..)",
                    call -> call.getTargetOwner().getName().equals(ROOT + ".auth.exception.AuthException")
            ))
            .because("ADR-0026: 사용자 역할·리소스·소유권을 조합한 권한 판단은 AccessPolicy가 담당한다");

    // 2단계(고친 뒤 켤 규칙, 03d5da4e 기준 위반 수)
    // - [ADR] ADR-0012 Spring Data Repository에 @Repository 금지: 5건
    // - [ADR] ADR-0015 repository.projection 안 타입 이름은 *Projection: 1건(AssignmentRecurrenceCandidate)
    // - [ADR] ADR-0025 entity에서 IllegalArgumentException·IllegalStateException 금지: 10건(auth 8, notice 1, file 1)
    // - [ADR] ADR-0031 PostgresContainerTest를 상속한 테스트의 @DirtiesContext 금지(테스트 대상 import):
    //   T1a 위반 후보 1건(FileApiTest, AFTER_CLASS).
    //   T1b 공유 기반 밖 2건(UserWithdrawalMultiSessionPostgresAcceptanceTest, 알림 NotificationDeliveryPostgresRepositoryTest)은
    //   검토 후보로 따로 본다(알림은 범위 밖).

    private static boolean isPersistenceType(JavaClass c) {
        return c.getPackageName().startsWith(ROOT)
                && (c.isAnnotatedWith(Entity.class) || c.getPackageName().contains(".repository.projection"));
    }

    private static ArchCondition<JavaMethod> notReturnEntity() {
        return new ArchCondition<>("@Entity를 반환하지 않는다") {
            @Override
            public void check(JavaMethod method, ConditionEvents events) {
                boolean returnsEntity = method.getReturnType().getAllInvolvedRawTypes().stream()
                        .anyMatch(type -> type.isAnnotatedWith(Entity.class));
                if (returnsEntity) {
                    events.add(SimpleConditionEvent.violated(method, method.getFullName() + "이(가) 엔티티를 반환한다"));
                }
            }
        };
    }

    private static ArchCondition<JavaClass> haveNoInstanceFields() {
        return new ArchCondition<>("인스턴스 필드가 없다") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                javaClass.getFields().stream()
                        .filter(field -> !field.getModifiers().contains(JavaModifier.STATIC))
                        .forEach(field -> events.add(SimpleConditionEvent.violated(field, field.getFullName())));
            }
        };
    }
}
