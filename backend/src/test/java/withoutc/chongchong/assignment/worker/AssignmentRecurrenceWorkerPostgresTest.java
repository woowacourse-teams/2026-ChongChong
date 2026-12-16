package withoutc.chongchong.assignment.worker;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import withoutc.chongchong.assignment.controller.dto.AssignmentRecurrenceCreateRequest;
import withoutc.chongchong.assignment.entity.SubmissionTarget;
import withoutc.chongchong.assignment.entity.SubmissionVisibility;
import withoutc.chongchong.assignment.service.AssignmentRecurrenceService;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;
import withoutc.chongchong.study.entity.StudyMemberRole;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.StudyRepository;
import withoutc.chongchong.support.PostgresContainerTest;
import withoutc.chongchong.support.TestDatabaseCleaner;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.repository.UserRepository;

// 무결성 위반은 제약 이름으로 나누므로, H2와 이름 형식이 다른 운영 DB의 실제 제약으로 확인한다.
class AssignmentRecurrenceWorkerPostgresTest extends PostgresContainerTest {

    private static final Clock CLOCK = Clock.system(ZoneId.of("Asia/Seoul"));
    private static final String FAILING_TITLE = "고장 난 규칙";

    @Autowired
    private AssignmentRecurrenceWorker worker;

    @Autowired
    private AssignmentRecurrenceService recurrenceService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StudyRepository studyRepository;

    @Autowired
    private StudyMemberRepository studyMemberRepository;

    @Autowired
    private TestDatabaseCleaner databaseCleaner;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User leaderUser;
    private Study study;
    private LocalDateTime firstCloseAt;

    @BeforeEach
    void setUp() {
        databaseCleaner.clean();
        leaderUser = userRepository.save(User.create("리더", null));
        User memberUser = userRepository.save(User.create("스터디원", null));
        study = studyRepository.save(Study.create("자바 스터디", "설명", false));
        studyMemberRepository.save(StudyMember.create(study, leaderUser, "리더", null, StudyMemberRole.LEADER));
        studyMemberRepository.save(StudyMember.create(study, memberUser, "스터디원", null, StudyMemberRole.MEMBER));
        firstCloseAt = LocalDateTime.now(CLOCK).plusDays(2).withHour(23).withMinute(59)
                .truncatedTo(ChronoUnit.MINUTES);
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.execute("ALTER TABLE assignments DROP CONSTRAINT IF EXISTS ck_test_reject_failing_title");
        databaseCleaner.clean();
    }

    @Test
    @DisplayName("같은 회차가 이미 있어 회차 유니크 제약에 걸리면 새로 만들지 않고 다음 차례로 넘어간다")
    void skipExistingOccurrence() {
        Long recurrenceId = createRecurrence("알고리즘 풀이", firstCloseAt);
        makeDue(recurrenceId, LocalDateTime.now(CLOCK).minusMinutes(1));
        LocalDate nextOccurrenceDate = firstCloseAt.toLocalDate().plusWeeks(1);
        jdbcTemplate.update("""
                INSERT INTO assignments (title, content, submission_method, close_at, submission_target,
                    submission_visibility, study_id, recurrence_id, occurrence_date, created_at, updated_at)
                VALUES ('이미 있는 회차', '내용', '', ?, 'MEMBERS_ONLY', 'LEADER_ONLY', ?, ?, ?, ?, ?)
                """, nextOccurrenceDate.atTime(23, 59), study.getId(), recurrenceId, nextOccurrenceDate,
                LocalDateTime.now(CLOCK), LocalDateTime.now(CLOCK));

        worker.process();

        assertThat(countAssignments(recurrenceId)).isEqualTo(2);
        LocalDateTime existingCloseAt = firstCloseAt.plusWeeks(1);
        Map<String, Object> schedule = schedule(recurrenceId);
        assertThat(((Timestamp) schedule.get("next_publish_at")).toLocalDateTime()).isEqualTo(existingCloseAt);
        assertThat(schedule.get("next_occurrence_date").toString())
                .isEqualTo(existingCloseAt.toLocalDate().plusWeeks(1).toString());
    }

    @Test
    @DisplayName("회차 유니크 제약이 아닌 무결성 위반은 재시도 대기 시간만큼 미루고 다음 규칙을 처리한다")
    void postponeOtherIntegrityViolation() {
        Long failingId = createRecurrence(FAILING_TITLE, firstCloseAt);
        Long normalId = createRecurrence("알고리즘 풀이", firstCloseAt.plusDays(1));
        LocalDateTime before = LocalDateTime.now(CLOCK);
        makeDue(failingId, before.minusMinutes(2));
        makeDue(normalId, before.minusMinutes(1));
        // 첫 회차는 이미 만들어졌으므로 새로 만드는 회차만 거부한다.
        jdbcTemplate.execute("ALTER TABLE assignments ADD CONSTRAINT ck_test_reject_failing_title "
                + "CHECK (title <> '" + FAILING_TITLE + "') NOT VALID");

        worker.process();

        assertThat(countAssignments(failingId)).isOne();
        Map<String, Object> failingSchedule = schedule(failingId);
        assertThat(((Timestamp) failingSchedule.get("next_publish_at")).toLocalDateTime())
                .isBetween(before.plusMinutes(10), LocalDateTime.now(CLOCK).plusMinutes(10));
        assertThat(failingSchedule.get("next_occurrence_date").toString())
                .isEqualTo(firstCloseAt.toLocalDate().plusWeeks(1).toString());
        assertThat(countAssignments(normalId)).isEqualTo(2);
    }

    private Long createRecurrence(String title, LocalDateTime closeAt) {
        AssignmentRecurrenceCreateRequest request = new AssignmentRecurrenceCreateRequest(title,
                "이번 주 문제를 풀어요.", "링크 제출", SubmissionTarget.MEMBERS_ONLY, SubmissionVisibility.LEADER_ONLY,
                closeAt, 1, null, null);
        return recurrenceService.create(leaderUser.getId(), study.getId(), request).recurrenceId();
    }

    // 첫 회차 마감을 기다리지 않도록 다음 생성 시각만 과거로 옮긴다.
    private void makeDue(Long recurrenceId, LocalDateTime nextPublishAt) {
        jdbcTemplate.update("UPDATE assignment_recurrences SET next_publish_at = ? WHERE id = ?",
                nextPublishAt, recurrenceId);
    }

    private Map<String, Object> schedule(Long recurrenceId) {
        return jdbcTemplate.queryForMap(
                "SELECT next_publish_at, next_occurrence_date FROM assignment_recurrences WHERE id = ?",
                recurrenceId);
    }

    private int countAssignments(Long recurrenceId) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM assignments WHERE recurrence_id = ?",
                Integer.class, recurrenceId);
    }
}
