package withoutc.chongchong.assignment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

import io.restassured.http.ContentType;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import withoutc.chongchong.assignment.controller.dto.AssignmentSubmitRequest;
import withoutc.chongchong.assignment.entity.Assignment;
import withoutc.chongchong.assignment.entity.AssignmentSubmission;
import withoutc.chongchong.assignment.entity.SubmissionStatus;
import withoutc.chongchong.assignment.entity.SubmissionTarget;
import withoutc.chongchong.assignment.entity.SubmissionVisibility;
import withoutc.chongchong.assignment.repository.AssignmentRepository;
import withoutc.chongchong.assignment.repository.AssignmentSubmissionRepository;
import withoutc.chongchong.auth.support.TestAuthRequest;
import withoutc.chongchong.notification.entity.Notification;
import withoutc.chongchong.notification.entity.NotificationType;
import withoutc.chongchong.notification.entity.ResourceType;
import withoutc.chongchong.notification.repository.NotificationRepository;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;
import withoutc.chongchong.study.entity.StudyMemberRole;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.StudyRepository;
import withoutc.chongchong.support.TestDatabaseCleaner;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.repository.UserRepository;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AssignmentApiTest {

    private static final Clock CLOCK = Clock.system(ZoneId.of("Asia/Seoul"));
    private static final DateTimeFormatter REQUEST_DATE_TIME_FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StudyRepository studyRepository;

    @Autowired
    private StudyMemberRepository studyMemberRepository;

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private AssignmentSubmissionRepository assignmentSubmissionRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private TestDatabaseCleaner databaseCleaner;

    @Autowired
    private TestAuthRequest testAuthRequest;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @LocalServerPort
    private int port;

    private User leaderUser;
    private User memberUser;
    private User secondMemberUser;
    private Study study;
    private StudyMember leader;
    private StudyMember member;
    private StudyMember secondMember;
    private Assignment assignment;
    private LocalDateTime closeAt;
    private LocalDateTime remindAt;

    private void assertSubmissionStatus(Long submissionId, SubmissionStatus expected) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();
            assertThat(submission.submissionStatus(LocalDateTime.now(CLOCK))).isEqualTo(expected);
        });
    }

    @Test
    @DisplayName("제출 대상을 제외해도 기록을 보존하고 재추가 후 수정할 수 있다")
    void preserveSubmissionWhenChangingSubmitters() {
        Long submissionId = submitAssignment(memberUser, assignment, "보존할 내용", "https://example.com");
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submitterIds", List.of(secondMember.getId())))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        assertThat(assignmentSubmissionRepository.findById(submissionId)).hasValueSatisfying(saved -> {
            assertThat(saved.isAssigned()).isFalse();
            assertThat(saved.getContent()).isEqualTo("보존할 내용");
            assertThat(saved.getSubmittedAt()).isNotNull();
        });
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("content", "변경 시도"))
                .when().post("/studies/{studyId}/assignments/{assignmentId}/submissions", study.getId(), assignment.getId())
                .then().statusCode(403);
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}/submissions/my", study.getId(), assignment.getId())
                .then().statusCode(200).body("assigned", equalTo(false)).body("content", equalTo("보존할 내용"))
                .body("submissionStatus", equalTo("SUBMITTED"));
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(200)
                .body("assignments.find { it.id == %s }.submissionStatus".formatted(assignment.getId()),
                        equalTo("NOT_ASSIGNED"));
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submitterIds", List.of(member.getId(), secondMember.getId())))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        assertThat(submitAssignment(memberUser, assignment, "수정된 내용", "https://example.com")).isEqualTo(submissionId);
    }

    @Test
    @DisplayName("빈 대상과 다른 스터디의 멤버 지정을 거부하고 마감 후 변경은 허용한다")
    void validateSubmittersAndAllowChangesAfterDeadline() {
        for (List<Long> ids : List.of(List.<Long>of(), List.of(Long.MAX_VALUE), List.of(member.getId(), member.getId()))) {
            testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                    .contentType(ContentType.JSON).body(Map.of("submitterIds", ids))
                    .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                    .then().statusCode(400);
        }
        jdbcTemplate.update("UPDATE assignments SET close_at = ? WHERE id = ?", LocalDateTime.now(CLOCK).minusDays(1), assignment.getId());
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submitterIds", List.of(leader.getId())))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(200).body("submitterIds", hasSize(1));
    }

    @Test
    @DisplayName("선택한 스터디원만 과제 생성 시 할당하고 일반 멤버의 대상 변경은 거부한다")
    void createWithSelectedSubmitters() {
        Long id = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "선택 과제", "content", "내용", "submissionTarget", "MEMBERS_AND_LEADER",
                        "submissionVisibility", "ALL_STUDY_MEMBERS", "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER),
                        "submitterIds", List.of(member.getId())))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().jsonPath().getLong("assignmentId");
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(id, member.getId())).isPresent();
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(id, leader.getId())).isEmpty();
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(id, secondMember.getId())).isEmpty();
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submitterIds", List.of(secondMember.getId())))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), id)
                .then().statusCode(403);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    @DisplayName("호환용 필드 없이 대상 목록만으로 생성하며 리드 본인도 선택할 수 있다")
    void createWithSubmitterIdsOnlyTest(boolean includeLeader) {
        List<Long> submitterIds = includeLeader ? List.of(leader.getId(), member.getId()) : List.of(member.getId());
        Long id = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "선택 과제", "content", "내용",
                        "submissionVisibility", "ALL_STUDY_MEMBERS", "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER),
                        "submitterIds", submitterIds))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().jsonPath().getLong("assignmentId");
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), id)
                .then().statusCode(200).body("submitterIds", hasSize(submitterIds.size()))
                .body("submissionTarget", equalTo(includeLeader ? "MEMBERS_AND_LEADER" : "MEMBERS_ONLY"));
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(id, leader.getId()).isPresent())
                .isEqualTo(includeLeader);
    }

    @Test
    @DisplayName("과제 생성 시 제출 대상 목록과 호환용 대상 범위를 모두 생략하면 거부한다")
    void rejectCreateWithoutSubmittersTest() {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "선택 과제", "content", "내용",
                        "submissionVisibility", "ALL_STUDY_MEMBERS", "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(400).body("code", equalTo("INVALID_SUBMITTER_IDS"));
    }

    @BeforeEach
    void setUp() {
        databaseCleaner.clean();

        leaderUser = userRepository.save(User.create("리더", "https://example.com/leader.png"));
        memberUser = userRepository.save(User.create("스터디원", null));
        secondMemberUser = userRepository.save(User.create("두 번째 스터디원", null));
        study = studyRepository.save(Study.create("자바 스터디", "설명", false));
        leader = studyMemberRepository.save(
                StudyMember.create(study, leaderUser, "리더", "https://example.com/leader.png", StudyMemberRole.LEADER)
        );
        member = studyMemberRepository.save(
                StudyMember.create(study, memberUser, "스터디원", null, StudyMemberRole.MEMBER)
        );
        secondMember = studyMemberRepository.save(
                StudyMember.create(study, secondMemberUser, "두 번째 스터디원", null, StudyMemberRole.MEMBER)
        );

        closeAt = LocalDateTime.now(CLOCK).plusDays(30).truncatedTo(ChronoUnit.SECONDS);
        remindAt = closeAt.minusDays(1);
        assignment = createAssignment("기존 과제", "기존 과제 내용", "링크 제출", closeAt, remindAt);
    }

    @AfterEach
    void cleanDatabase() {
        databaseCleaner.clean();
    }

    @ParameterizedTest
    @EnumSource(value = StudyMemberRole.class, names = {"LEADER", "MEMBER"})
    @DisplayName("리더와 스터디원의 과제 목록은 각 과제의 제출물 공개 범위를 반환한다")
    void getAssignmentsWithSubmissionVisibilityTest(StudyMemberRole role) {
        Long publicAssignmentId = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "공개 과제", "content", "내용", "submissionMethod", "링크",
                        "submissionTarget", "MEMBERS_ONLY", "submissionVisibility", "ALL_STUDY_MEMBERS",
                        "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().jsonPath().getLong("assignmentId");
        Long userId = role == StudyMemberRole.LEADER ? leaderUser.getId() : memberUser.getId();

        testAuthRequest.givenAuthenticatedUser(userId).port(port)
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(200)
                .body("assignments", hasSize(2))
                .body("assignments[0].id", equalTo(publicAssignmentId.intValue()))
                .body("assignments[0].submissionVisibility", equalTo("ALL_STUDY_MEMBERS"))
                .body("assignments[1].id", equalTo(assignment.getId().intValue()))
                .body("assignments[1].submissionVisibility", equalTo("LEADER_ONLY"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", ", \"submissionMethod\": null"})
    @DisplayName("생성 시 제출 방법 필드를 생략하거나 null이면 빈 설명으로 저장한다")
    void createWithMissingSubmissionMethodTest(String methodField) {
        int assignmentId = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {"title":"과제", "content":"내용", "submissionTarget":"MEMBERS_ONLY",
                         "submissionVisibility":"LEADER_ONLY", "closeAt":"%s"%s}
                        """.formatted(closeAt.format(REQUEST_DATE_TIME_FORMATTER), methodField))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().path("assignmentId");

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{id}", study.getId(), assignmentId)
                .then().statusCode(200).body("submissionMethod", equalTo(""));
    }

    @ParameterizedTest
    @ValueSource(strings = {", \"submissionMethod\": \"\"", ", \"submissionMethod\": \"   \""})
    @DisplayName("제출 방법 없이 생성하고 조회하면 빈 설명을 반환한다")
    void createWithoutSubmissionMethodTest(String methodField) {
        int assignmentId = testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {"title":"선택 입력 과제", "content":"내용", "submissionTarget":"MEMBERS_ONLY",
                         "submissionVisibility":"LEADER_ONLY", "closeAt":"%s"%s}
                        """.formatted(closeAt.format(REQUEST_DATE_TIME_FORMATTER), methodField))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().path("assignmentId");

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{id}", study.getId(), assignmentId)
                .then().statusCode(200).body("submissionMethod", equalTo(""));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   "})
    @DisplayName("빈 설명으로 수정하면 기존 제출 방법을 지운다")
    void clearSubmissionMethodTest(String method) {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submissionMethod", method))
                .when().patch("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then().statusCode(204);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then().statusCode(200).body("submissionMethod", equalTo(""));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"submissionMethod\":null}"})
    @DisplayName("수정 시 제출 방법을 생략하거나 null이면 기존 설명을 유지한다")
    void preserveSubmissionMethodTest(String body) {
        String originalMethod = assignment.getSubmissionMethod();
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(body)
                .when().patch("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then().statusCode(204);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then().statusCode(200).body("submissionMethod", equalTo(originalMethod));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"title\":\"수정 제목\"}", "{\"title\":\"수정 제목\",\"remindAts\":null}"})
    @DisplayName("예약 목록을 생략하거나 null로 수정하면 기존 예약을 유지한다")
    void preserveRemindAtsWhenOmittedOrNull(String body) {
        String path = "/studies/{studyId}/assignments/{id}";
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(body)
                .when().patch(path, study.getId(), assignment.getId())
                .then().statusCode(204);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get(path, study.getId(), assignment.getId())
                .then().statusCode(200)
                .body("title", equalTo("수정 제목"))
                .body("remindAts", equalTo(List.of(remindAt.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"[null]", "[\"2000-01-01T00:00:00\"]"})
    @DisplayName("null 원소나 지난 예약 시각을 포함한 수정은 거부하고 제목과 기존 예약을 보존한다")
    void preserveAssignmentWhenReminderIsInvalid(String remindAts) {
        String path = "/studies/{studyId}/assignments/{id}";
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body("{\"title\":\"저장되면 안 되는 제목\",\"remindAts\":" + remindAts + "}")
                .when().patch(path, study.getId(), assignment.getId())
                .then().statusCode(400).body("code", equalTo("INVALID_INPUT_VALUE"));

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get(path, study.getId(), assignment.getId())
                .then().statusCode(200)
                .body("title", equalTo("기존 과제"))
                .body("remindAts", equalTo(List.of(remindAt.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))));
    }

    @Test
    @DisplayName("상세 예약을 유지·추가·개별 삭제하고 전체 삭제하면 빈 배열을 반환한다")
    void roundTripDetailRemindAts() {
        String path = "/studies/{studyId}/assignments/{id}";
        String original = remindAt.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        String added = remindAt.minusDays(1).format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        List<String> existing = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get(path, study.getId(), assignment.getId())
                .then().statusCode(200).body("remindAts", equalTo(List.of(original)))
                .extract().jsonPath().getList("remindAts", String.class);

        for (List<String> requested : List.of(List.of(existing.getFirst(), added), List.of(added), List.<String>of())) {
            testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                    .contentType(ContentType.JSON).body(Map.of("remindAts", requested))
                    .when().patch(path, study.getId(), assignment.getId())
                    .then().statusCode(204);

            testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                    .when().get(path, study.getId(), assignment.getId())
                    .then().statusCode(200)
                    .body("remindAts", equalTo(requested.stream().sorted().toList()));
        }
    }

    @Test
    @DisplayName("상세 응답은 처리 중·발송 완료·지난 예약을 제외한다")
    void excludeNonEditableRemindAts() {
        assignment.getReminders().getFirst().markAsSent();
        LocalDateTime now = remindAt.minusDays(10);
        assignment.addReminders(List.of(remindAt.minusDays(1)), now);
        assignment.getReminders().getLast().markAsProcessing();
        assignment.addReminders(List.of(LocalDateTime.of(2000, 1, 2, 0, 0)),
                LocalDateTime.of(2000, 1, 1, 0, 0));
        assignmentRepository.saveAndFlush(assignment);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then().statusCode(200).body("remindAts", equalTo(List.of()));
    }

    @Test
    @DisplayName("생성 시 101자 제목은 거부하고 저장하지 않는다")
    void createWithOverLengthTitleTest() {
        long originalCount = assignmentRepository.count();
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "가".repeat(101), "content", "과제 내용", "submissionMethod", "링크 제출", "closeAt",
                        closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when()
                .post("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(400)
                .body("code", equalTo("INVALID_INPUT_VALUE"));

        assertThat(assignmentRepository.count()).isEqualTo(originalCount);
    }

    @Test
    @DisplayName("수정 시 100자 제목은 저장하고 101자 제목은 거부하여 기존 제목을 유지한다")
    void updateWithTitleLengthBoundaryTest() {
        String title = "가".repeat(100);
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", title))
                .when()
                .patch("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then()
                .statusCode(204);

        assertThat(assignmentRepository.findById(assignment.getId()).orElseThrow().getTitle())
                .isEqualTo(title);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "가".repeat(101)))
                .when()
                .patch("/studies/{studyId}/assignments/{id}", study.getId(), assignment.getId())
                .then()
                .statusCode(400)
                .body("code", equalTo("INVALID_INPUT_VALUE"));

        assertThat(assignmentRepository.findById(assignment.getId()).orElseThrow().getTitle())
                .isEqualTo(title);
    }

    @Test
    @DisplayName("과제 생성 요청은 201과 assignmentId를 반환하고 스터디원별 제출 정보와 리마인더를 저장한다")
    void createAssignmentTest() {
        String maxLengthTitle = "가".repeat(100);
        LocalDateTime newCloseAt = closeAt.plusDays(10);
        LocalDateTime newRemindAt = newCloseAt.minusDays(1);

        Long createdAssignmentId = testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "title": "%s",
                          "content": "새 과제 내용",
                          "submissionMethod": "텍스트 제출",
                          "submissionTarget": "MEMBERS_ONLY",
                          "submissionVisibility": "LEADER_ONLY",
                          "closeAt": "%s",
                          "remindAts": ["%s"]
                        }
                        """.formatted(
                        maxLengthTitle,
                        newCloseAt.format(REQUEST_DATE_TIME_FORMATTER),
                        newRemindAt.format(REQUEST_DATE_TIME_FORMATTER)
                ))
                .when()
                .post("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(201)
                .body("assignmentId", notNullValue())
                .extract()
                .jsonPath()
                .getLong("assignmentId");

        assertThat(countRows("assignment_submissions", createdAssignmentId)).isEqualTo(2);
        assertThat(countRows("assignment_reminders", createdAssignmentId)).isEqualTo(1);

        List<Notification> memberNotifications = notificationRepository
                .findAllByRecipientIdOrderByCreatedAtDesc(memberUser.getId());
        List<Notification> secondMemberNotifications = notificationRepository
                .findAllByRecipientIdOrderByCreatedAtDesc(secondMemberUser.getId());
        assertThat(memberNotifications).hasSize(1);
        assertThat(secondMemberNotifications).hasSize(1);
        assertThat(memberNotifications).allSatisfy(notification -> {
            assertThat(notification.getType()).isEqualTo(NotificationType.NEW);
            assertThat(notification.getResourceId()).isEqualTo(createdAssignmentId);
            assertThat(notification.getResourceType()).isEqualTo(ResourceType.ASSIGNMENT);
            assertThat(notification.getTitle()).isEqualTo("[자바 스터디] 새 과제");
            assertThat(notification.getBody()).isEqualTo(maxLengthTitle);
            assertThat(notification.getDeepLink())
                    .isEqualTo("/studies/%d/assignments/%d".formatted(study.getId(), createdAssignmentId));
        });
    }

    @Test
    @DisplayName("스터디원이 과제 상세를 조회하면 클라이언트 계약 필드를 반환한다")
    void getAssignmentDetailTest() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("id", equalTo(assignment.getId().intValue()))
                .body("title", equalTo("기존 과제"))
                .body("content", equalTo("기존 과제 내용"))
                .body("submissionMethod", equalTo("링크 제출"))
                .body("closeAt", equalTo(closeAt.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)));
    }

    @Test
    @DisplayName("리더가 과제 목록을 조회하면 제출 인원과 리마인드 정보를 반환한다")
    void getAssignmentsByLeaderTest() {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("hasNext", equalTo(false))
                .body("nextCursor", nullValue())
                .body("assignments", hasSize(1))
                .body("assignments[0].id", equalTo(assignment.getId().intValue()))
                .body("assignments[0].submissionMethod", equalTo("링크 제출"))
                .body("assignments[0].memberCount", equalTo(2))
                .body("assignments[0].completeCount", equalTo(0))
                .body("assignments[0].remindAt", equalTo(remindAt.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
                .body("assignments[0].isComplete", equalTo(false));
    }

    @Test
    @DisplayName("스터디원이 과제 목록을 조회하면 자신의 제출 여부만 반환한다")
    void getAssignmentsByMemberTest() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("assignments[0].id", equalTo(assignment.getId().intValue()))
                .body("assignments[0].submissionMethod", equalTo("링크 제출"))
                .body("assignments[0].submissionStatus", equalTo("NOT_SUBMITTED"))
                .body("assignments[0]", not(hasKey("isComplete")))
                .body("assignments[0]", not(hasKey("memberCount")))
                .body("assignments[0]", not(hasKey("completeCount")))
                .body("assignments[0]", not(hasKey("remindAt")));
    }

    @Test
    @DisplayName("신규 가입자는 이전 과제를 미해당 상태로 조회하며 제출 대상으로 추가되지 않는다")
    void getPreviousAssignmentsByNewMemberTest() {
        User newUser = userRepository.save(User.create("신규 회원", null));
        StudyMember newMember = studyMemberRepository.save(
                StudyMember.create(study, newUser, "신규 회원", null, StudyMemberRole.MEMBER)
        );
        long submissionCount = assignmentSubmissionRepository.count();

        testAuthRequest.givenAuthenticatedUser(newUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("assignments", hasSize(1))
                .body("assignments[0].id", equalTo(assignment.getId().intValue()))
                .body("assignments[0].submissionStatus", equalTo("NOT_ASSIGNED"))
                .body("assignments[0]", not(hasKey("isComplete")));

        testAuthRequest.givenAuthenticatedUser(newUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/my",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("submissionStatus", equalTo("NOT_ASSIGNED"))
                .body("$", not(hasKey("submissionId")));

        assertThat(assignmentSubmissionRepository.count()).isEqualTo(submissionCount);
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(
                assignment.getId(), newMember.getId())).isEmpty();
    }

    @Test
    @DisplayName("과제 목록을 size만큼 조회하면 다음 페이지를 위한 cursor를 반환한다")
    void getAssignmentsWithCursorTest() {
        Assignment middleAssignment = createAssignment(
                "두 번째 과제", "두 번째 내용", "텍스트 제출", closeAt.plusDays(1), null
        );
        Assignment latestAssignment = createAssignment(
                "세 번째 과제", "세 번째 내용", "파일 제출", closeAt.plusDays(2), null
        );

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .queryParam("sort", "LATEST")
                .queryParam("size", 2)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("hasNext", equalTo(true))
                .body("nextCursor", equalTo(middleAssignment.getId().intValue()))
                .body("assignments", hasSize(2))
                .body("assignments[0].id", equalTo(latestAssignment.getId().intValue()))
                .body("assignments[1].id", equalTo(middleAssignment.getId().intValue()));

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .queryParam("cursor", middleAssignment.getId())
                .queryParam("sort", "LATEST")
                .queryParam("size", 2)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("hasNext", equalTo(false))
                .body("nextCursor", nullValue())
                .body("assignments", hasSize(1))
                .body("assignments[0].id", equalTo(assignment.getId().intValue()));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3})
    @DisplayName("마감순은 마감 전·후와 같은 마감 시각 경계를 넘어 빠짐없이 이어 조회한다")
    void getAssignmentsByDeadline(int size) {
        Assignment near = createAssignment("가까운 마감", "내용", null, closeAt.minusDays(10), null);
        Assignment sameDeadline = createAssignment("같은 마감", "내용", null, closeAt.minusDays(10), null);
        Assignment expired = createAssignment("마감됨", "내용", null, closeAt, null);
        jdbcTemplate.update("UPDATE assignments SET close_at = ? WHERE id = ?",
                LocalDateTime.now(CLOCK).minusDays(1), expired.getId());
        assertSortedPages(leaderUser, "DEADLINE", size,
                List.of(sameDeadline.getId(), near.getId(), assignment.getId(), expired.getId()));
        assertSortedPages(leaderUser, null, size,
                List.of(sameDeadline.getId(), near.getId(), assignment.getId(), expired.getId()));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3})
    @DisplayName("미제출순은 본인의 대상 과제만 우선하며 제출·대상 제외·미배정 과제도 이어 조회한다")
    void getAssignmentsByUnsubmitted(int size) {
        Assignment missing = createAssignment("마감 후 미제출", "내용", null, closeAt, null);
        jdbcTemplate.update("UPDATE assignments SET close_at = ? WHERE id = ?",
                LocalDateTime.now(CLOCK).minusDays(1), missing.getId());
        Assignment submitted = createAssignment("제출 완료", "내용", null, closeAt, null);
        submitAssignment(memberUser, submitted, "완료", null);
        Assignment unassigned = createAssignment("대상 제외", "내용", null, closeAt, null);
        jdbcTemplate.update("UPDATE assignment_submissions SET assigned = false WHERE assignment_id = ? AND member_id = ?",
                unassigned.getId(), member.getId());
        Assignment notAssigned = assignmentRepository.saveAndFlush(Assignment.create(
                study, "미배정", "내용", null, SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY, closeAt, LocalDateTime.now(CLOCK)));
        assertSortedPages(memberUser, "UNSUBMITTED", size,
                List.of(missing.getId(), assignment.getId(), notAssigned.getId(), unassigned.getId(), submitted.getId()));
        assertSortedPages(secondMemberUser, "UNSUBMITTED", size,
                List.of(unassigned.getId(), submitted.getId(), missing.getId(), assignment.getId(), notAssigned.getId()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"DEADLINE", "UNSUBMITTED"})
    @DisplayName("없는 과제와 다른 스터디의 과제를 정렬 커서로 사용하면 404를 반환한다")
    void rejectUnavailableSortCursor(String sort) {
        Study otherStudy = studyRepository.save(Study.create("다른 스터디", "설명", false));
        Assignment other = assignmentRepository.saveAndFlush(Assignment.create(
                otherStudy, "다른 과제", "내용", null, SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY, closeAt, LocalDateTime.now(CLOCK)));
        for (Long cursor : List.of(other.getId(), Long.MAX_VALUE)) {
            testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                    .queryParam("sort", sort).queryParam("cursor", cursor)
                    .when().get("/studies/{studyId}/assignments", study.getId())
                    .then().statusCode(404);
        }
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .queryParam("sort", sort)
                .when().get("/studies/{studyId}/assignments", otherStudy.getId())
                .then().statusCode(403);
    }

    @Test
    @DisplayName("마감순 다음 페이지는 페이지 사이에 마감된 과제가 있어도 첫 페이지 조회 시각 기준으로 이어 조회한다")
    void getDeadlinePageAsOfFirstPage() {
        LocalDateTime asOf = LocalDateTime.now(CLOCK).minusMinutes(2);
        Assignment closedAfterAsOf = createAssignment("첫 조회 후 마감", "내용", null, closeAt, null);
        Assignment expired = createAssignment("첫 조회 전 마감", "내용", null, closeAt, null);
        jdbcTemplate.update("UPDATE assignments SET close_at = ? WHERE id = ?",
                asOf.plusMinutes(1), closedAfterAsOf.getId());
        jdbcTemplate.update("UPDATE assignments SET close_at = ? WHERE id = ?",
                asOf.minusDays(1), expired.getId());

        assertThat(getAssignmentIds(memberUser, "DEADLINE", closedAfterAsOf.getId(), asOf))
                .containsExactly(assignment.getId(), expired.getId());
        assertThat(getAssignmentIds(memberUser, "DEADLINE", assignment.getId(), asOf))
                .containsExactly(expired.getId());
    }

    @Test
    @DisplayName("미제출순 다음 페이지는 페이지 사이에 제출한 과제가 있어도 첫 페이지 조회 시각 기준으로 이어 조회한다")
    void getUnsubmittedPageAsOfFirstPage() {
        LocalDateTime asOf = LocalDateTime.now(CLOCK).minusMinutes(1);
        Assignment submittedAfterAsOf = createAssignment("첫 조회 후 제출", "내용", null, closeAt, null);
        Assignment submittedBeforeAsOf = createAssignment("첫 조회 전 제출", "내용", null, closeAt, null);
        submitAssignment(memberUser, submittedBeforeAsOf, "완료", null);
        jdbcTemplate.update("UPDATE assignment_submissions SET submitted_at = ? WHERE assignment_id = ? AND member_id = ?",
                asOf.minusDays(1), submittedBeforeAsOf.getId(), member.getId());
        submitAssignment(memberUser, submittedAfterAsOf, "완료", null);

        assertThat(getAssignmentIds(memberUser, "UNSUBMITTED", submittedAfterAsOf.getId(), asOf))
                .containsExactly(assignment.getId(), submittedBeforeAsOf.getId());
        assertThat(getAssignmentIds(memberUser, "UNSUBMITTED", assignment.getId(), asOf))
                .containsExactly(submittedBeforeAsOf.getId());
    }

    @Test
    @DisplayName("첫 페이지는 조회 시각을 asOf로 반환하고 다음 페이지는 요청한 asOf를 그대로 반환한다")
    void returnAsOf() {
        LocalDateTime before = LocalDateTime.now(CLOCK);
        LocalDateTime ignoredAsOf = before.minusDays(1);
        String firstPageAsOf = testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .queryParam("asOf", ignoredAsOf.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(200).extract().jsonPath().getString("asOf");
        assertThat(LocalDateTime.parse(firstPageAsOf)).isAfterOrEqualTo(before);

        LocalDateTime asOf = before.minusMinutes(1);
        String nextPageAsOf = testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .queryParam("cursor", assignment.getId()).queryParam("asOf", asOf.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(200).extract().jsonPath().getString("asOf");
        assertThat(LocalDateTime.parse(nextPageAsOf)).isEqualTo(asOf);
    }

    @Test
    @DisplayName("미래 시각을 asOf로 보내면 400으로 거부한다")
    void rejectFutureAsOf() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .queryParam("cursor", assignment.getId())
                .queryParam("asOf", LocalDateTime.now(CLOCK).plusMinutes(1)
                        .format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(400);
    }

    private List<Long> getAssignmentIds(User user, String sort, Long cursor, LocalDateTime asOf) {
        return testAuthRequest.givenAuthenticatedUser(user.getId()).port(port)
                .queryParam("sort", sort).queryParam("cursor", cursor).queryParam("asOf", asOf.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(200).extract().jsonPath().getList("assignments.id", Long.class);
    }

    @Test
    @DisplayName("지원하지 않는 과제 정렬 값은 400으로 거부한다")
    void rejectInvalidAssignmentSort() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .queryParam("sort", "INVALID")
                .when().get("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(400);
    }

    private void assertSortedPages(User user, String sort, int size, List<Long> expectedIds) {
        Long cursor = null;
        for (int offset = 0; offset < expectedIds.size(); offset += size) {
            var request = testAuthRequest.givenAuthenticatedUser(user.getId()).port(port)
                    .queryParam("size", size);
            if (sort != null) {
                request.queryParam("sort", sort);
            }
            if (cursor != null) {
                request.queryParam("cursor", cursor);
            }
            var response = request.when().get("/studies/{studyId}/assignments", study.getId())
                    .then().statusCode(200).extract().jsonPath();
            int end = Math.min(offset + size, expectedIds.size());
            assertThat(response.getList("assignments.id", Long.class))
                    .containsExactlyElementsOf(expectedIds.subList(offset, end));
            assertThat(response.getBoolean("hasNext")).isEqualTo(end < expectedIds.size());
            cursor = response.getObject("nextCursor", Long.class);
            assertThat(cursor).isEqualTo(end < expectedIds.size() ? expectedIds.get(end - 1) : null);
        }
    }

    @Test
    @DisplayName("리더가 JSON으로 과제 수정 요청을 보내면 모든 수정 필드와 대기 리마인더를 변경한다")
    void updateAssignmentTest() {
        LocalDateTime newCloseAt = closeAt.plusDays(10);
        LocalDateTime newRemindAt = newCloseAt.minusDays(2);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "title": "수정 과제",
                          "content": "수정 과제 내용",
                          "submissionMethod": "텍스트 제출",
                          "submissionTarget": "MEMBERS_ONLY",
                          "submissionVisibility": "LEADER_ONLY",
                          "closeAt": "%s",
                          "remindAts": ["%s"]
                        }
                        """.formatted(
                        newCloseAt.format(REQUEST_DATE_TIME_FORMATTER),
                        newRemindAt.format(REQUEST_DATE_TIME_FORMATTER)
                ))
                .when()
                .patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then()
                .statusCode(204);

        AssignmentRow savedAssignment = jdbcTemplate.queryForObject(
                """
                        SELECT title, content, submission_method, close_at
                        FROM assignments
                        WHERE id = ?
                        """,
                (resultSet, rowNumber) -> new AssignmentRow(
                        resultSet.getString("title"),
                        resultSet.getString("content"),
                        resultSet.getString("submission_method"),
                        resultSet.getTimestamp("close_at").toLocalDateTime()
                ),
                assignment.getId()
        );
        LocalDateTime savedRemindAt = jdbcTemplate.queryForObject(
                "SELECT remind_at FROM assignment_reminders WHERE assignment_id = ? AND status = 'PENDING'",
                LocalDateTime.class,
                assignment.getId()
        );

        assertThat(savedAssignment).isEqualTo(
                new AssignmentRow("수정 과제", "수정 과제 내용", "텍스트 제출", newCloseAt)
        );
        assertThat(savedRemindAt).isEqualTo(newRemindAt);
        assertThat(countRows("assignment_reminders", assignment.getId())).isEqualTo(1);
    }

    @Test
    @DisplayName("리더가 과제를 삭제하면 과제와 제출물 알림을 지우고 다른 과제 알림은 유지한다")
    void deleteAssignmentTest() {
        Assignment otherAssignment = createAssignment("다른 과제", "내용", "링크 제출", closeAt, null);
        Long retainedSubmissionId = submitAssignment(
                memberUser, otherAssignment, "다른 과제 제출", "https://example.com/other"
        );
        submitAssignment(memberUser, assignment, "제출 내용", "https://example.com/first");
        submitAssignment(secondMemberUser, assignment, "제출 내용", "https://example.com/second");
        notificationRepository.saveAndFlush(Notification.create(
                memberUser, "과제 알림", "내용", NotificationType.NEW,
                assignment.getId(), ResourceType.ASSIGNMENT,
                "/studies/%d/assignments/%d".formatted(study.getId(), assignment.getId())
        ));
        assertThat(notificationRepository.count()).isEqualTo(4);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .delete("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then()
                .statusCode(204);

        assertThat(countRows("assignments", assignment.getId())).isZero();
        assertThat(countRows("assignment_submissions", assignment.getId())).isZero();
        assertThat(countRows("assignment_reminders", assignment.getId())).isZero();
        assertThat(notificationRepository.findAll()).singleElement().satisfies(notification -> {
            assertThat(notification.getResourceType()).isEqualTo(ResourceType.ASSIGNMENT_SUBMISSION);
            assertThat(notification.getResourceId()).isEqualTo(retainedSubmissionId);
        });

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then()
                .statusCode(404)
                .body("code", equalTo("ASSIGNMENT_NOT_FOUND"));
    }

    @Test
    @DisplayName("스터디원은 과제를 수정할 수 없다")
    void updateAssignmentByMemberTest() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "title": "권한 없는 수정"
                        }
                        """)
                .when()
                .patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then()
                .statusCode(403)
                .body("code", equalTo("ACCESS_DENIED"));
    }

    @Test
    @DisplayName("다른 스터디의 과제를 상세 조회하면 존재하지 않는 과제로 응답한다")
    void getAssignmentDetailFromOtherStudyTest() {
        Study otherStudy = studyRepository.save(Study.create("다른 스터디", "설명", false));
        StudyMember otherLeader = studyMemberRepository.save(
                StudyMember.create(otherStudy, leaderUser, "다른 스터디 리더", null, StudyMemberRole.LEADER)
        );
        Assignment otherAssignment = assignmentRepository.saveAndFlush(
                Assignment.create(
                        otherStudy,
                        "다른 과제",
                        "다른 과제 내용",
                        "링크 제출",
                        SubmissionTarget.MEMBERS_ONLY,
                        SubmissionVisibility.LEADER_ONLY,
                        closeAt,
                        LocalDateTime.now(CLOCK)
                )
        );

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), otherAssignment.getId())
                .then()
                .statusCode(404)
                .body("code", equalTo("ASSIGNMENT_NOT_FOUND"));
    }

    @Test
    @DisplayName("스터디에 참여하지 않은 사용자는 과제 목록을 조회할 수 없다")
    void getAssignmentsByNonParticipantTest() {
        User outsider = userRepository.saveAndFlush(User.create("외부 사용자", null));

        testAuthRequest.givenAuthenticatedUser(outsider.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(403)
                .body("code", equalTo("STUDY_ACCESS_DENIED"));
    }

    @Test
    @DisplayName("과제 생성 요청의 제목이 공백이면 검증 오류를 반환한다")
    void createAssignmentWithBlankTitleTest() {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "title": " ",
                          "content": "과제 내용",
                          "submissionMethod": "링크 제출",
                          "submissionTarget": "MEMBERS_ONLY",
                          "submissionVisibility": "LEADER_ONLY",
                          "closeAt": "%s",
                          "remindAts": []
                        }
                        """.formatted(closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when()
                .post("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(400)
                .body("code", equalTo("INVALID_INPUT_VALUE"))
                .body("errors.field", hasItem("title"));
    }

    @Test
    @DisplayName("스터디원의 제출 정보가 없는 과제도 미해당 상태로 목록에 포함한다")
    void getAssignmentsWithoutSubmissionTest() {
        jdbcTemplate.update(
                "DELETE FROM assignment_submissions WHERE assignment_id = ? AND member_id = ?",
                assignment.getId(),
                member.getId()
        );

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments", study.getId())
                .then()
                .statusCode(200)
                .body("assignments", hasSize(1))
                .body("assignments[0].id", equalTo(assignment.getId().intValue()))
                .body("assignments[0].submissionStatus", equalTo("NOT_ASSIGNED"));
    }

    @Test
    @DisplayName("스터디원은 과제를 제출할 수 있다")
    void submitAssignmentTest() {
        Long submissionId = submitAssignment(
                memberUser, assignment, "제출 내용", "https://submission.example.com"
        );

        AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();
        assertSubmissionStatus(submission.getId(), SubmissionStatus.SUBMITTED);
        assertThat(submission.getContent()).isEqualTo("제출 내용");
        assertThat(submission.getLink()).isEqualTo("https://submission.example.com");

        List<Notification> notifications = notificationRepository
                .findAllByRecipientIdOrderByCreatedAtDesc(leader.getUser().getId());
        assertThat(notifications).hasSize(1);
        Notification notification = notifications.getFirst();
        assertThat(notification.getType()).isEqualTo(NotificationType.NEW);
        assertThat(notification.getResourceId()).isEqualTo(submissionId);
        assertThat(notification.getResourceType()).isEqualTo(ResourceType.ASSIGNMENT_SUBMISSION);
        assertThat(notification.getTitle()).isEqualTo("[자바 스터디] 새 제출물");
        assertThat(notification.getBody()).isEqualTo("스터디원 스터디원이 과제를 제출했어요");
        assertThat(notification.getDeepLink()).isEqualTo(
                "/studies/%d/assignments/%d/submissions/%d".formatted(study.getId(), assignment.getId(), submissionId)
        );
    }

    @Test
    @DisplayName("이미 제출한 과제를 다시 제출해도 추가 제출 알림을 전송하지 않는다")
    void resubmitAssignmentDoesNotSendNotificationTest() {
        submitAssignment(memberUser, assignment, "첫 번째 제출", "https://first.example.com");
        long notificationCount = notificationRepository.count();

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest("수정 제출", "https://updated.example.com"))
                .when()
                .post("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(201);

        assertThat(notificationRepository.count()).isEqualTo(notificationCount);
    }

    @Test
    @DisplayName("스터디원은 자신이 제출한 과제 제출 정보를 조회할 수 있다")
    void getMySubmissionDetailTest() {
        Long submissionId = submitAssignment(
                memberUser, assignment, "제출 내용", "https://submission.example.com"
        );
        AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/my",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("submissionId", equalTo(submissionId.intValue()))
                .body("submissionStatus", equalTo("SUBMITTED"))
                .body("createdAt", equalTo(submission.getSubmittedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
                .body("content", equalTo("제출 내용"))
                .body("link", equalTo("https://submission.example.com"));
    }

    @Test
    @DisplayName("스터디원이 과제를 제출하지 않았다면 미제출 상태를 반환한다")
    void getMySubmissionDetailBeforeSubmitTest() {
        Long submissionId = assignmentSubmissionRepository
                .findByAssignmentIdAndMemberId(assignment.getId(), member.getId())
                .orElseThrow()
                .getId();

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/my",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("submissionId", equalTo(submissionId.intValue()))
                .body("submissionStatus", equalTo("NOT_SUBMITTED"))
                .body("createdAt", nullValue())
                .body("content", nullValue())
                .body("link", nullValue());
    }

    @Test
    @DisplayName("리더에게 제출 행이 없다면 미해당 상태를 반환한다")
    void getMySubmissionDetailByLeaderTest() {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/my",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("submissionStatus", equalTo("NOT_ASSIGNED"))
                .body("$", not(hasKey("submissionId")));
    }

    @Test
    @DisplayName("요청 경로의 스터디와 과제의 소속 스터디가 다르면 제출할 수 없다")
    void submitAssignmentFromOtherStudyTest() {
        Study otherStudy = studyRepository.save(Study.create("다른 스터디", "설명", false));
        StudyMember otherLeader = studyMemberRepository.save(
                StudyMember.create(otherStudy, leaderUser, "다른 스터디 리더", null, StudyMemberRole.LEADER)
        );
        StudyMember otherMember = studyMemberRepository.save(
                StudyMember.create(otherStudy, memberUser, "다른 스터디원", null, StudyMemberRole.MEMBER)
        );
        Assignment otherAssignment = Assignment.create(
                otherStudy,
                "다른 과제",
                "다른 과제 내용",
                "링크 제출",
                SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY,
                closeAt,
                LocalDateTime.now(CLOCK)
        );
        otherAssignment.initializeSubmissions(List.of(otherMember));
        assignmentRepository.saveAndFlush(otherAssignment);

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest("잘못된 제출", null))
                .when()
                .post("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), otherAssignment.getId())
                .then()
                .statusCode(404)
                .body("code", equalTo("ASSIGNMENT_NOT_FOUND"));

        AssignmentSubmission otherSubmission = assignmentSubmissionRepository
                .findByAssignmentIdAndMemberId(otherAssignment.getId(), otherMember.getId())
                .orElseThrow();
        assertSubmissionStatus(otherSubmission.getId(), SubmissionStatus.NOT_SUBMITTED);
        assertThat(otherSubmission.getContent()).isNull();
    }

    @Test
    @DisplayName("스터디원은 자신의 과제 제출물을 수정할 수 있다")
    void updateSubmissionTest() {
        Long submissionId = submitAssignment(memberUser, assignment, "기존 제출 내용", "https://old.example.com");

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest("수정 제출 내용", "https://new.example.com"))
                .when()
                .patch("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then()
                .statusCode(204);

        AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();
        assertThat(submission.getContent()).isEqualTo("수정 제출 내용");
        assertThat(submission.getLink()).isEqualTo("https://new.example.com");
    }

    @Test
    @DisplayName("스터디원은 다른 스터디원의 제출물을 수정할 수 없다")
    void updateOtherMembersSubmissionTest() {
        Long submissionId = submitAssignment(memberUser, assignment, "기존 제출 내용", null);

        testAuthRequest.givenAuthenticatedUser(secondMemberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest("권한 없는 수정", null))
                .when()
                .patch("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then()
                .statusCode(403)
                .body("code", equalTo("ACCESS_DENIED"));

        AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();
        assertThat(submission.getContent()).isEqualTo("기존 제출 내용");
    }

    @Test
    @DisplayName("URL의 과제와 제출물의 과제가 다르면 제출물을 수정할 수 없다")
    void updateSubmissionWithDifferentAssignmentPathTest() {
        Assignment otherAssignment = createAssignment(
                "다른 과제", "다른 과제 내용", "링크 제출", closeAt.plusDays(1), null
        );
        Long submissionId = submitAssignment(memberUser, otherAssignment, "다른 과제 제출 내용", null);

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest("잘못된 수정", null))
                .when()
                .patch("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then()
                .statusCode(404)
                .body("code", equalTo("ASSIGNMENT_SUBMISSION_NOT_FOUND"));

        AssignmentSubmission submission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();
        assertThat(submission.getContent()).isEqualTo("다른 과제 제출 내용");
    }

    @Test
    @DisplayName("스터디원은 자신의 제출물 상세를 조회할 수 있다")
    void getSubmissionDetailTest() {
        Long submissionId = submitAssignment(
                memberUser, assignment, "제출 상세 내용", "https://submission.example.com"
        );
        AssignmentSubmission savedSubmission = assignmentSubmissionRepository.findById(submissionId)
                .orElseThrow();

        testAuthRequest.givenAuthenticatedUser(memberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then()
                .statusCode(200)
                .body("id", equalTo(submissionId.intValue()))
                .body("name", equalTo(member.getName()))
                .body("createdAt",
                        equalTo(savedSubmission.getSubmittedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
                .body("content", equalTo("제출 상세 내용"))
                .body("link", equalTo("https://submission.example.com"));
    }

    @Test
    @DisplayName("스터디원은 다른 스터디원의 제출물 상세를 조회할 수 없다")
    void getOtherMembersSubmissionDetailTest() {
        Long submissionId = submitAssignment(memberUser, assignment, "제출 상세 내용", null);

        testAuthRequest.givenAuthenticatedUser(secondMemberUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then()
                .statusCode(403)
                .body("code", equalTo("ACCESS_DENIED"));
    }

    @Test
    @DisplayName("리더도 URL의 과제와 제출물의 과제가 다르면 상세를 조회할 수 없다")
    void getSubmissionDetailWithDifferentAssignmentPathTest() {
        Assignment otherAssignment = createAssignment(
                "다른 과제", "다른 과제 내용", "링크 제출", closeAt.plusDays(1), null
        );
        Long submissionId = submitAssignment(memberUser, assignment, "제출 내용", null);

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), otherAssignment.getId(), submissionId)
                .then()
                .statusCode(404)
                .body("code", equalTo("ASSIGNMENT_SUBMISSION_NOT_FOUND"));
    }

    @Test
    @DisplayName("리더가 제출물 목록을 조회하면 제출 완료된 내역만 반환한다")
    void getSubmissionListTest() {
        Long submissionId = submitAssignment(memberUser, assignment, "제출 내용", null);
        AssignmentSubmission savedSubmission = assignmentSubmissionRepository.findById(submissionId)
                .orElseThrow();

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("submissions", hasSize(1))
                .body("submissions[0].id", equalTo(submissionId.intValue()))
                .body("submissions[0].name", equalTo(member.getName()))
                .body("submissions[0].submissionStatus", equalTo("SUBMITTED"))
                .body("submissions[0].createdAt",
                        equalTo(savedSubmission.getSubmittedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)));
    }

    @Test
    @DisplayName("리더가 제출 현황을 조회하면 완료 및 미완료 인원과 개수를 반환한다")
    void getAssignmentSubmissionStatusTest() {
        Long submissionId = submitAssignment(memberUser, assignment, "제출 내용", null);
        AssignmentSubmission savedSubmission = assignmentSubmissionRepository.findById(submissionId).orElseThrow();

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .when()
                .get("/studies/{studyId}/assignments/{assignmentId}/status", study.getId(), assignment.getId())
                .then()
                .statusCode(200)
                .body("id", equalTo(assignment.getId().intValue()))
                .body("memberCount", equalTo(2))
                .body("completeCount", equalTo(1))
                .body("incompleteCount", equalTo(1))
                .body("completeMembers", hasSize(1))
                .body("completeMembers[0].id", equalTo(member.getId().intValue()))
                .body("completeMembers[0].submittedAt",
                        equalTo(savedSubmission.getSubmittedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
                .body("incompleteMembers", hasSize(1))
                .body("incompleteMembers[0].id", equalTo(secondMember.getId().intValue()))
                .body("incompleteMembers[0].lastRemindAt", nullValue());
    }

    @ParameterizedTest
    @EnumSource(SubmissionTarget.class)
    @DisplayName("과제 생성 시 선택한 제출 대상과 리더 포함 여부를 저장하고 상세 조회로 반환한다")
    void createWithSubmissionTargetTest(SubmissionTarget target) {
        Long assignmentId = testAuthRequest.givenAuthenticatedUser(leaderUser.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "대상 선택 과제", "content", "내용", "submissionMethod", "링크 제출",
                        "submissionTarget", target.name(), "submissionVisibility", "LEADER_ONLY",
                        "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when()
                .post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201)
                .extract().jsonPath().getLong("assignmentId");

        int expectedLeaderCount = target == SubmissionTarget.MEMBERS_AND_LEADER ? 1 : 0;
        assertThat(countRows("assignment_submissions", assignmentId)).isEqualTo(2 + expectedLeaderCount);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = ? AND member_id = ?",
                Integer.class, assignmentId, leader.getId())).isEqualTo(expectedLeaderCount);
        if (target == SubmissionTarget.MEMBERS_AND_LEADER) {
            assertThat(notificationRepository.findAllByRecipientIdOrderByCreatedAtDesc(leaderUser.getId()))
                    .noneMatch(notification -> notification.getResourceId().equals(assignmentId)
                            && notification.getResourceType() == ResourceType.ASSIGNMENT);
        }
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignmentId)
                .then().statusCode(200).body("submissionTarget", equalTo(target.name()));
    }

    @Test
    @DisplayName("리더 제외와 재포함 시 제출물을 보존한다")
    void changeLeaderParticipationTest() {
        updateSubmissionTarget(SubmissionTarget.MEMBERS_AND_LEADER);
        Long submissionId = submitAssignment(leaderUser, assignment, "리더의 제출 내용", "https://example.com");

        updateSubmissionTarget(SubmissionTarget.MEMBERS_AND_LEADER);
        assertThat(countRows("assignment_submissions", assignment.getId())).isEqualTo(3);
        assertThat(assignmentSubmissionRepository.findById(submissionId)).hasValueSatisfying(submission -> {
            assertThat(submission.getContent()).isEqualTo("리더의 제출 내용");
            assertSubmissionStatus(submission.getId(), SubmissionStatus.SUBMITTED);
        });

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("title", "제목만 변경"))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        assertThat(assignmentSubmissionRepository.existsById(submissionId)).isTrue();
        assertThat(assignmentRepository.findById(assignment.getId())).hasValueSatisfying(saved ->
                assertThat(saved.getSubmissionTarget()).isEqualTo(SubmissionTarget.MEMBERS_AND_LEADER));

        updateSubmissionTarget(SubmissionTarget.MEMBERS_ONLY);
        assertThat(assignmentSubmissionRepository.findById(submissionId)).hasValueSatisfying(
                saved -> assertThat(saved.isAssigned()).isFalse());
        assertThat(countRows("assignment_submissions", assignment.getId())).isEqualTo(3);

        updateSubmissionTarget(SubmissionTarget.MEMBERS_AND_LEADER);
        assertThat(countRows("assignment_submissions", assignment.getId())).isEqualTo(3);
        assertThat(jdbcTemplate.queryForObject(
                """
                        SELECT COUNT(*) FROM assignment_submissions
                        WHERE assignment_id = ? AND member_id = ? AND id <> ?
                          AND content IS NULL AND link IS NULL AND submitted_at IS NULL
                        """, Integer.class, assignment.getId(), leader.getId(), submissionId)).isZero();
        assertThat(assignmentSubmissionRepository.findById(submissionId)).hasValueSatisfying(saved -> {
            assertThat(saved.isAssigned()).isTrue();
            assertThat(saved.getContent()).isEqualTo("리더의 제출 내용");
        });
    }

    @ParameterizedTest
    @EnumSource(SubmissionVisibility.class)
    @DisplayName("생성한 공개 범위를 저장하고 상세 응답에 반환한다")
    void createWithSubmissionVisibilityTest(SubmissionVisibility visibility) {
        Long id = testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "공개 설정 과제", "content", "내용", "submissionMethod", "링크",
                        "submissionTarget", "MEMBERS_ONLY", "submissionVisibility", visibility.name(),
                        "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(201).extract().jsonPath().getLong("assignmentId");

        assertThat(assignmentRepository.findById(id)).hasValueSatisfying(saved ->
                assertThat(saved.getSubmissionVisibility()).isEqualTo(visibility));
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), id)
                .then().statusCode(200).body("submissionVisibility", equalTo(visibility.name()));
    }

    @Test
    @DisplayName("생성 요청에 공개 범위가 없으면 저장하지 않는다")
    void rejectCreateWithoutVisibilityTest() {
        long count = assignmentRepository.count();
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("title", "과제", "content", "내용", "submissionMethod", "링크",
                        "submissionTarget", "MEMBERS_ONLY",
                        "closeAt", closeAt.format(REQUEST_DATE_TIME_FORMATTER)))
                .when().post("/studies/{studyId}/assignments", study.getId())
                .then().statusCode(400).body("errors.field", hasItem("submissionVisibility"));
        assertThat(assignmentRepository.count()).isEqualTo(count);
    }

    @Test
    @DisplayName("공개 전환은 미제출 멤버의 열람을 허용하고 비공개 전환은 다시 차단한다")
    void changeVisibilityUpdatesReadPermissionsTest() {
        Long id = submitAssignment(memberUser, assignment, "공유할 내용", null);
        assertSubmissionReadStatus(secondMemberUser, id, 403);
        assertSubmissionListStatus(secondMemberUser, 403);

        updateSubmissionVisibility(SubmissionVisibility.ALL_STUDY_MEMBERS);
        assertSubmissionReadStatus(secondMemberUser, id, 200);
        testAuthRequest.givenAuthenticatedUser(secondMemberUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), assignment.getId())
                .then().statusCode(200).body("submissions", hasSize(1))
                .body("submissions[0].id", equalTo(id.intValue()));

        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("title", "제목만 변경"))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        assertSubmissionReadStatus(secondMemberUser, id, 200);
        assertThat(assignmentRepository.findById(assignment.getId())).hasValueSatisfying(saved ->
                assertThat(saved.getSubmissionVisibility()).isEqualTo(SubmissionVisibility.ALL_STUDY_MEMBERS));

        updateSubmissionVisibility(SubmissionVisibility.LEADER_ONLY);
        assertSubmissionReadStatus(secondMemberUser, id, 403);
        assertSubmissionListStatus(secondMemberUser, 403);
        assertSubmissionReadStatus(memberUser, id, 200);
        assertSubmissionReadStatus(leaderUser, id, 200);
    }

    @Test
    @DisplayName("공개 과제라도 수정 API로 저장한 미제출 내용은 리더와 본인에게만 노출한다")
    void hideUnsubmittedContentFromOtherMembersTest() {
        updateSubmissionVisibility(SubmissionVisibility.ALL_STUDY_MEMBERS);
        Long id = assignmentSubmissionRepository
                .findByAssignmentIdAndMemberId(assignment.getId(), member.getId()).orElseThrow().getId();
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .contentType(ContentType.JSON).body(new AssignmentSubmitRequest("미제출 내용", null))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), id)
                .then().statusCode(204);

        assertThat(assignmentSubmissionRepository.findById(id)).hasValueSatisfying(saved -> {
            assertThat(saved.getSubmittedAt()).isNull();
            assertThat(saved.getContent()).isEqualTo("미제출 내용");
        });
        assertSubmissionReadStatus(secondMemberUser, id, 403);
        assertSubmissionReadStatus(memberUser, id, 200);
        assertSubmissionReadStatus(leaderUser, id, 200);
        testAuthRequest.givenAuthenticatedUser(secondMemberUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), assignment.getId())
                .then().statusCode(200).body("submissions", hasSize(0));
    }

    @Test
    @DisplayName("공개 과제라도 리더와 다른 멤버는 타인의 제출물을 수정할 수 없다")
    void publicSubmissionDoesNotGrantWritePermissionTest() {
        updateSubmissionVisibility(SubmissionVisibility.ALL_STUDY_MEMBERS);
        Long id = submitAssignment(memberUser, assignment, "원본", null);
        for (User actor : List.of(leaderUser, secondMemberUser)) {
            testAuthRequest.givenAuthenticatedUser(actor.getId()).port(port)
                    .contentType(ContentType.JSON).body(new AssignmentSubmitRequest("변조", null))
                    .when().patch("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                            study.getId(), assignment.getId(), id)
                    .then().statusCode(403).body("code", equalTo("ACCESS_DENIED"));
        }
        assertThat(assignmentSubmissionRepository.findById(id)).hasValueSatisfying(saved ->
                assertThat(saved.getContent()).isEqualTo("원본"));
    }

    @Test
    @DisplayName("공개 과제의 제출물도 비회원은 조회할 수 없고 제출 행이 없는 신규 멤버는 조회할 수 있다")
    void publicSubmissionRequiresStudyMembershipTest() {
        updateSubmissionVisibility(SubmissionVisibility.ALL_STUDY_MEMBERS);
        Long id = submitAssignment(memberUser, assignment, "공유 내용", null);
        User newcomer = userRepository.save(User.create("신규 사용자", null));
        assertSubmissionReadStatus(newcomer, id, 403);
        assertSubmissionListStatus(newcomer, 403);

        StudyMember newMember = studyMemberRepository.save(
                StudyMember.create(study, newcomer, "신규 멤버", null, StudyMemberRole.MEMBER));
        assertThat(assignmentSubmissionRepository.findByAssignmentIdAndMemberId(assignment.getId(), newMember.getId()))
                .isEmpty();
        assertSubmissionReadStatus(newcomer, id, 200);
        assertSubmissionListStatus(newcomer, 200);
    }

    @Test
    @DisplayName("일반 멤버는 과제의 공개 범위를 변경할 수 없다")
    void rejectVisibilityUpdateByMemberTest() {
        testAuthRequest.givenAuthenticatedUser(memberUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submissionVisibility", "ALL_STUDY_MEMBERS"))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(403).body("code", equalTo("ACCESS_DENIED"));
        assertThat(assignmentRepository.findById(assignment.getId())).hasValueSatisfying(saved ->
                assertThat(saved.getSubmissionVisibility()).isEqualTo(SubmissionVisibility.LEADER_ONLY));
    }

    private void updateSubmissionVisibility(SubmissionVisibility visibility) {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submissionVisibility", visibility.name()))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(200).body("submissionVisibility", equalTo(visibility.name()));
    }

    private void assertSubmissionReadStatus(User actor, Long submissionId, int status) {
        testAuthRequest.givenAuthenticatedUser(actor.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}",
                        study.getId(), assignment.getId(), submissionId)
                .then().statusCode(status);
    }

    private void assertSubmissionListStatus(User actor, int status) {
        testAuthRequest.givenAuthenticatedUser(actor.getId()).port(port)
                .when().get("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), assignment.getId())
                .then().statusCode(status);
    }

    private void updateSubmissionTarget(SubmissionTarget target) {
        testAuthRequest.givenAuthenticatedUser(leaderUser.getId()).port(port)
                .contentType(ContentType.JSON).body(Map.of("submissionTarget", target.name()))
                .when().patch("/studies/{studyId}/assignments/{assignmentId}", study.getId(), assignment.getId())
                .then().statusCode(204);
    }

    private Long submitAssignment(User submitter, Assignment targetAssignment, String content, String link) {
        return testAuthRequest.givenAuthenticatedUser(submitter.getId())
                .port(port)
                .contentType(ContentType.JSON)
                .body(new AssignmentSubmitRequest(content, link))
                .when()
                .post("/studies/{studyId}/assignments/{assignmentId}/submissions",
                        study.getId(), targetAssignment.getId())
                .then()
                .statusCode(201)
                .body("submissionId", notNullValue())
                .extract()
                .jsonPath()
                .getLong("submissionId");
    }

    private Assignment createAssignment(String title, String content, String submissionMethod,
                                        LocalDateTime assignmentCloseAt, LocalDateTime assignmentRemindAt) {
        LocalDateTime now = LocalDateTime.now(CLOCK);
        Assignment newAssignment = Assignment.create(
                study,
                title,
                content,
                submissionMethod,
                SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY,
                assignmentCloseAt,
                now
        );
        newAssignment.initializeSubmissions(List.of(member, secondMember));
        if (assignmentRemindAt != null) {
            newAssignment.addReminders(List.of(assignmentRemindAt), now);
        }
        return assignmentRepository.saveAndFlush(newAssignment);
    }

    private int countRows(String tableName, Long assignmentId) {
        String foreignKey = tableName.equals("assignments") ? "id" : "assignment_id";
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM " + tableName + " WHERE " + foreignKey + " = ?",
                Integer.class,
                assignmentId
        );
    }

    private record AssignmentRow(
            String title,
            String content,
            String submissionMethod,
            LocalDateTime closeAt
    ) {
    }
}
