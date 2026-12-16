package withoutc.chongchong.assignment.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import withoutc.chongchong.assignment.exception.AssignmentErrorCode;
import withoutc.chongchong.assignment.exception.AssignmentException;
import withoutc.chongchong.file.entity.FileMetadata;
import withoutc.chongchong.global.persistence.BaseEntity;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;

@Entity
@Table(
        name = "assignments",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_assignments_recurrence_occurrence",
                columnNames = {"recurrence_id", "occurrence_date"}
        )
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Assignment extends BaseEntity {

    private static final int MAX_TITLE_LENGTH = 100;
    private static final int MAX_CONTENT_LENGTH = 10000;
    private static final int MAX_SUBMISSION_METHOD_LENGTH = 10000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "study_id", nullable = false)
    private Study study;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "submission_method", columnDefinition = "TEXT")
    private String submissionMethod;

    @Enumerated(EnumType.STRING)
    @Column(name = "submission_target", nullable = false)
    private SubmissionTarget submissionTarget;

    @Enumerated(EnumType.STRING)
    @Column(name = "submission_visibility", nullable = false)
    private SubmissionVisibility submissionVisibility;

    @Column(name = "close_at", nullable = false)
    private LocalDateTime closeAt;

    @Column(name = "recurrence_id")
    private Long recurrenceId;

    @Column(name = "occurrence_date")
    private LocalDate occurrenceDate;

    @OneToMany(mappedBy = "assignment", cascade = CascadeType.ALL, orphanRemoval = true)
    private final List<AssignmentReminder> reminders = new ArrayList<>();

    @OneToMany(mappedBy = "assignment", cascade = CascadeType.ALL, orphanRemoval = true)
    private final List<AssignmentSubmission> submissions = new ArrayList<>();

    @OneToMany(mappedBy = "assignment", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private final List<AssignmentAttachment> attachments = new ArrayList<>();

    public static Assignment create(Study study, String title, String content, String submissionMethod,
                                    SubmissionTarget submissionTarget, SubmissionVisibility submissionVisibility,
                                    LocalDateTime closeAt, LocalDateTime now) {
        Assignment assignment = new Assignment(study, title, content, submissionMethod, submissionTarget,
                submissionVisibility, closeAt, now);
        assignment.validateSubmissionTarget();
        return assignment;
    }

    // 직접 고른 제출 대상으로 만들 때는 submissionTarget을 비워 두고, 제출 대상을 정한 뒤 범위가 정해졌는지 확인한다.
    public static Assignment create(Study study, String title, String content, String submissionMethod,
                                    SubmissionTarget submissionTarget, SubmissionVisibility submissionVisibility,
                                    LocalDateTime closeAt, LocalDateTime now, List<StudyMember> submitters) {
        Assignment assignment = new Assignment(study, title, content, submissionMethod, submissionTarget,
                submissionVisibility, closeAt, now);
        assignment.replaceSubmitters(submitters);
        assignment.validateSubmissionTarget();
        return assignment;
    }

    public void linkRecurrence(Long recurrenceId) {
        this.recurrenceId = recurrenceId;
        this.occurrenceDate = closeAt.toLocalDate();
    }

    public void addAttachments(List<FileMetadata> files) {
        for (int i = 0; i < files.size(); i++) {
            attachments.add(AssignmentAttachment.create(this, files.get(i), i));
        }
    }

    public void clearAttachments() {
        attachments.clear();
    }

    private Assignment(Study study, String title, String content, String submissionMethod,
                       SubmissionTarget submissionTarget, SubmissionVisibility submissionVisibility,
                       LocalDateTime closeAt, LocalDateTime now) {
        validateRequiredValues(study, submissionVisibility);
        validateTitle(title);
        validateContent(content);
        validateSubmissionMethod(submissionMethod);
        validateCloseAt(closeAt, now);

        this.study = study;
        this.title = title;
        this.content = content;
        this.submissionMethod = normalizeSubmissionMethod(submissionMethod);
        this.submissionTarget = submissionTarget;
        this.submissionVisibility = submissionVisibility;
        this.closeAt = closeAt;
    }

    public void update(StudyMember leader, String title, String content, String submissionMethod,
                       SubmissionTarget submissionTarget, SubmissionVisibility submissionVisibility,
                       LocalDateTime closeAt, List<LocalDateTime> remindAts, LocalDateTime now) {
        if (title != null) {
            validateTitle(title);
            this.title = title;
        }
        if (content != null) {
            validateContent(content);
            this.content = content;
        }
        if (submissionMethod != null) {
            validateSubmissionMethod(submissionMethod);
            this.submissionMethod = normalizeSubmissionMethod(submissionMethod);
        }

        if (submissionTarget != null) {
            updateSubmissionTarget(leader, submissionTarget);
        }

        if (submissionVisibility != null) {
            this.submissionVisibility = submissionVisibility;
        }

        if (closeAt != null) {
            validateCloseAt(closeAt, now);
            this.closeAt = closeAt;
        }

        if (remindAts != null) {
            replacePendingReminders(remindAts, now);
        }
    }

    public boolean visibleToAllStudyMembers() {
        return SubmissionVisibility.ALL_STUDY_MEMBERS.equals(submissionVisibility);
    }

    public List<LocalDateTime> getPendingRemindAts(LocalDateTime now) {
        return reminders.stream()
                .filter(AssignmentReminder::isPending)
                .map(AssignmentReminder::getRemindAt)
                .filter(remindAt -> remindAt.isAfter(now))
                .sorted()
                .toList();
    }

    public LocalDateTime getNextRemindAt() {
        return reminders.stream().filter(AssignmentReminder::isPending).map(AssignmentReminder::getRemindAt)
                .min(LocalDateTime::compareTo).orElse(null);
    }

    public void initializeSubmissions(List<StudyMember> members) {
        Set<Long> submissionMemberIds = submissions.stream()
                .map(submission -> submission.getMember().getId())
                .collect(Collectors.toCollection(HashSet::new));

        members.stream()
                .filter(member -> member.getId() != null)
                .filter(member -> submissionMemberIds.add(member.getId()))
                .map(member -> AssignmentSubmission.create(member, this))
                .forEach(this.submissions::add);
    }

    public void replaceSubmitters(List<StudyMember> members) {
        if (members.isEmpty() || members.stream().anyMatch(member -> member == null || member.getId() == null)) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_SUBMITTER_IDS);
        }
        Set<Long> memberIds = members.stream().map(StudyMember::getId).collect(Collectors.toSet());
        submissions.stream().filter(submission -> !memberIds.contains(submission.getMember().getId()))
                .forEach(AssignmentSubmission::unassign);
        assignSubmitters(members, memberIds);
        if (members.stream().anyMatch(StudyMember::isLeader)) {
            submissionTarget = SubmissionTarget.MEMBERS_AND_LEADER;
        } else {
            submissionTarget = SubmissionTarget.MEMBERS_ONLY;
        }
    }

    public List<Long> getSubmitterIds() {
        return submissions.stream().filter(AssignmentSubmission::isAssigned)
                .map(submission -> submission.getMember().getId()).toList();
    }

    public void addReminders(List<LocalDateTime> remindAts, LocalDateTime now) {
        if (remindAts == null) {
            return;
        }

        remindAts.stream()
                .distinct()
                .map(remindAt -> AssignmentReminder.create(this, remindAt, now))
                .forEach(this.reminders::add);
    }

    private void updateSubmissionTarget(StudyMember leader, SubmissionTarget submissionTarget) {
        List<StudyMember> members = submissions.stream()
                .filter(AssignmentSubmission::isAssigned)
                .map(AssignmentSubmission::getMember)
                .filter(member -> submissionTarget.requiresLeaderSubmission() || !member.isLeader())
                .collect(Collectors.toCollection(ArrayList::new));
        if (submissionTarget.requiresLeaderSubmission()) {
            members.add(leader);
        }
        replaceSubmitters(members);
    }

    private void assignSubmitters(List<StudyMember> members, Set<Long> memberIds) {
        submissions.stream().filter(submission -> memberIds.contains(submission.getMember().getId()))
                .forEach(AssignmentSubmission::assign);
        initializeSubmissions(members);
    }

    private static void validateRequiredValues(Study study, SubmissionVisibility submissionVisibility) {
        if (study == null || submissionVisibility == null) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_ASSIGNMENT);
        }
    }

    private void validateSubmissionTarget() {
        if (submissionTarget == null) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_SUBMITTER_IDS);
        }
    }

    static void validateTitle(String title) {
        if (title == null || title.isBlank() || title.length() > MAX_TITLE_LENGTH) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_TITLE);
        }
    }

    static void validateContent(String content) {
        if (content == null || content.isBlank() || content.length() > MAX_CONTENT_LENGTH) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_CONTENT);
        }
    }

    static void validateSubmissionMethod(String submissionMethod) {
        if (submissionMethod != null && submissionMethod.length() > MAX_SUBMISSION_METHOD_LENGTH) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_SUBMISSION_METHOD);
        }
    }

    static String normalizeSubmissionMethod(String submissionMethod) {
        if (submissionMethod == null || submissionMethod.isBlank()) {
            return "";
        }
        return submissionMethod;
    }

    private static void validateCloseAt(LocalDateTime closeAt, LocalDateTime now) {
        if (closeAt == null || !closeAt.isAfter(now)) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_CLOSE_AT);
        }
    }

    private void replacePendingReminders(List<LocalDateTime> remindAts, LocalDateTime now) {
        if (remindAts.stream().anyMatch(Objects::isNull)) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_REMIND_AT);
        }

        List<AssignmentReminder> newReminders = remindAts.stream().distinct()
                .map(remindAt -> AssignmentReminder.create(this, remindAt, now)).toList();

        reminders.removeIf(AssignmentReminder::isPending);
        reminders.addAll(newReminders);
    }
}
