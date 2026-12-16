package withoutc.chongchong.assignment.controller.dto;

import java.time.LocalDateTime;
import java.util.List;
import withoutc.chongchong.assignment.entity.AssignmentSubmission;
import withoutc.chongchong.assignment.entity.SubmissionStatus;

public record SubmissionListResponse(
        List<SubmissionSummary> submissions
) {
    public static SubmissionListResponse from(List<SubmissionSummary> submissions) {
        return new SubmissionListResponse(submissions);
    }

    public record SubmissionSummary(
            Long id,
            String name,
            String profileImage,
            SubmissionStatus submissionStatus,
            LocalDateTime createdAt
    ) {
        public static SubmissionSummary of(LocalDateTime now, AssignmentSubmission submission,
                                           String profileImageUrl) {
            return new SubmissionSummary(
                    submission.getId(),
                    submission.getMember().getName(),
                    profileImageUrl,
                    submission.submissionStatus(now),
                    submission.getSubmittedAt()
            );
        }
    }
}
