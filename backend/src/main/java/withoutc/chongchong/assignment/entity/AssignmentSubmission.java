package withoutc.chongchong.assignment.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import withoutc.chongchong.assignment.exception.AssignmentErrorCode;
import withoutc.chongchong.assignment.exception.AssignmentException;
import withoutc.chongchong.file.entity.FileMetadata;
import withoutc.chongchong.global.persistence.BaseEntity;
import withoutc.chongchong.study.entity.StudyMember;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(
        name = "assignment_submissions",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_assignment_submissions_assignment_member",
                columnNames = {"assignment_id", "member_id"}
        )
)
public class AssignmentSubmission extends BaseEntity {

    private static final int MAX_CONTENT_LENGTH = 10000;
    private static final int MAX_LINK_LENGTH = 10000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id", nullable = false)
    private StudyMember member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assignment_id", nullable = false)
    private Assignment assignment;

    @Column(nullable = true, columnDefinition = "TEXT")
    private String content;

    @Column(nullable = true, columnDefinition = "TEXT")
    private String link;

    @Column(nullable = false)
    private boolean assigned = true;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @OneToMany(mappedBy = "submission", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private final List<SubmissionAttachment> attachments = new ArrayList<>();

    public static AssignmentSubmission create(StudyMember member, Assignment assignment) {
        return new AssignmentSubmission(member, assignment, null, null, null);
    }

    public void assign() {
        assigned = true;
    }

    public void unassign() {
        assigned = false;
    }

    public void addAttachments(List<FileMetadata> files) {
        for (int i = 0; i < files.size(); i++) {
            attachments.add(SubmissionAttachment.create(this, files.get(i), i));
        }
    }

    public void clearAttachments() {
        attachments.clear();
    }

    public void submit(String content, String link, LocalDateTime now) {
        validateContent(content);
        validateLink(link);

        this.content = content;
        this.link = link;
        if (submittedAt == null) {
            this.submittedAt = now.truncatedTo(ChronoUnit.MICROS);
        }
    }

    public void update(String content, String link) {
        validateContent(content);
        validateLink(link);

        if (content != null) {
            this.content = content;
        }

        if (link != null) {
            this.link = link;
        }
    }

    public SubmissionStatus submissionStatus(LocalDateTime now) {
        return SubmissionStatus.from(submittedAt, assignment.getCloseAt(), now);
    }

    // 과제 목록은 제출 대상이 아니면 제출 기록이 있어도 NOT_ASSIGNED로 보여 준다.
    public SubmissionStatus submissionStatusForList(LocalDateTime now) {
        if (!assigned) {
            return SubmissionStatus.NOT_ASSIGNED;
        }
        return submissionStatus(now);
    }

    // 본인 제출 조회는 대상에서 빠졌어도 제출 기록이 있으면 제출 상태를 보여 준다.
    public SubmissionStatus submissionStatusForSubmitter(LocalDateTime now) {
        if (!assigned && !isSubmitted()) {
            return SubmissionStatus.NOT_ASSIGNED;
        }
        return submissionStatus(now);
    }

    private AssignmentSubmission(StudyMember member, Assignment assignment, String content, String link,
                                 LocalDateTime submittedAt) {
        this.member = member;
        this.assignment = assignment;
        this.content = content;
        this.link = link;
        this.submittedAt = submittedAt;
    }

    public boolean isOwnedBy(StudyMember member) {
        if (this.member == null || member == null) {
            return false;
        }

        Long ownerId = this.member.getId();
        return ownerId != null && ownerId.equals(member.getId());
    }

    public boolean isSubmitted() {
        return submittedAt != null;
    }

    private void validateContent(String content) {
        if (content != null && content.length() > MAX_CONTENT_LENGTH) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_CONTENT);
        }
    }

    private void validateLink(String link) {
        if (link != null && link.length() > MAX_LINK_LENGTH) {
            throw new AssignmentException(AssignmentErrorCode.INVALID_LINK);
        }
    }
}
