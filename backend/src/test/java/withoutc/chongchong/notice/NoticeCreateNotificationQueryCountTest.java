package withoutc.chongchong.notice;

import static org.assertj.core.api.Assertions.assertThat;

import io.restassured.http.ContentType;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import withoutc.chongchong.auth.support.TestAuthRequest;
import withoutc.chongchong.notification.entity.WebPushSubscription;
import withoutc.chongchong.notification.repository.WebPushSubscriptionRepository;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;
import withoutc.chongchong.study.entity.StudyMemberRole;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.StudyRepository;
import withoutc.chongchong.support.TestDatabaseCleaner;
import withoutc.chongchong.support.query.SqlStatementCounter;
import withoutc.chongchong.support.query.SqlStatementCounterConfiguration;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.repository.UserRepository;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(SqlStatementCounterConfiguration.class)
class NoticeCreateNotificationQueryCountTest {

    // 활성 구독 조회 1번 + 알림 INSERT 배치 1번 + 발송 작업 INSERT 배치 1번
    private static final int NOTIFICATION_SQL_COUNT = 3;

    @Autowired private UserRepository userRepository;
    @Autowired private StudyRepository studyRepository;
    @Autowired private StudyMemberRepository studyMemberRepository;
    @Autowired private WebPushSubscriptionRepository webPushSubscriptionRepository;
    @Autowired private TestDatabaseCleaner databaseCleaner;
    @Autowired private TestAuthRequest testAuthRequest;
    @Autowired private SqlStatementCounter sqlStatementCounter;
    @Autowired private JdbcTemplate jdbcTemplate;
    @LocalServerPort private int port;

    private User leaderUser;
    private Study study;

    @BeforeEach
    void setUp() {
        databaseCleaner.clean();
        leaderUser = userRepository.save(User.create("리더", null));
        study = studyRepository.save(Study.create("자바 스터디", "설명", false));
        studyMemberRepository.save(StudyMember.create(study, leaderUser, "리더", null, StudyMemberRole.LEADER));
    }

    @AfterEach
    void tearDown() {
        databaseCleaner.clean();
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 5, 30})
    @DisplayName("공지 작성 시 알림 관련 SQL 수는 스터디원 수와 관계없이 일정하다")
    void notificationSqlCountDoesNotGrowWithMembers(int memberCount) {
        for (int i = 0; i < memberCount; i++) {
            User user = userRepository.save(User.create("멤버" + i, null));
            studyMemberRepository.save(StudyMember.create(study, user, "멤버" + i, null, StudyMemberRole.MEMBER));
            webPushSubscriptionRepository.save(WebPushSubscription.create(
                    user, "install-" + i, "https://push.example.com/" + i, "p256dh-" + i, "auth-" + i));
        }

        sqlStatementCounter.clear();
        Long noticeId = createNotice();

        long notificationSql = sqlStatementCounter.countMatching(SqlStatementCounter.touchesAnyTable(
                "notifications", "notification_deliveries", "web_push_subscriptions"));
        assertThat(notificationSql)
                .as("알림 관련 SQL: %s", sqlStatementCounter.executedSql())
                .isEqualTo(NOTIFICATION_SQL_COUNT);

        List<Map<String, Object>> deliveries = jdbcTemplate.queryForList("""
                SELECT n.recipient_id AS recipient_id, s.user_id AS subscriber_id, d.status AS status
                FROM notification_deliveries d
                JOIN notifications n ON n.id = d.notification_id
                JOIN web_push_subscriptions s ON s.id = d.web_push_subscription_id
                WHERE n.resource_type = 'NOTICE' AND n.resource_id = ?
                """, noticeId);
        assertThat(deliveries).hasSize(memberCount);
        assertThat(deliveries).allSatisfy(row -> {
            assertThat(row.get("recipient_id")).isEqualTo(row.get("subscriber_id"));
            assertThat(row.get("status")).isEqualTo("PENDING");
        });
    }

    private Long createNotice() {
        Number id = testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("{\"title\":\"새 공지\",\"content\":\"내용\"}")
                .when()
                .post("/studies/{studyId}/notices", study.getId())
                .then()
                .statusCode(201)
                .extract()
                .path("noticeId");
        return id.longValue();
    }
}
