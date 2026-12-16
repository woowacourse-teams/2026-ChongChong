package withoutc.chongchong.assignment.controller.dto;

import java.time.LocalDateTime;
import java.util.List;
import withoutc.chongchong.assignment.entity.AssignmentSubmission;

public record SubmissionDetailResponse(
        Long id,
        String name,
        String profileImage,
        LocalDateTime createdAt,
        String content,
        String link,
        List<AssignmentAttachmentResponse> attachments
) {
    public static SubmissionDetailResponse of(AssignmentSubmission submission, String profileImageUrl,
                                              List<AssignmentAttachmentResponse> attachments) {
        return new SubmissionDetailResponse(
                submission.getId(),
                submission.getMember().getName(),
                profileImageUrl,
                submission.getSubmittedAt(),
                submission.getContent(),
                submission.getLink(),
                attachments
        );
    }
}
