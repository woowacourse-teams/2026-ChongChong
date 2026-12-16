package withoutc.chongchong.assignment.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import withoutc.chongchong.global.exception.code.ErrorCode;

@Getter
@RequiredArgsConstructor
public enum AssignmentErrorCode implements ErrorCode {

    INVALID_SUBMITTER_IDS(HttpStatus.BAD_REQUEST, "INVALID_SUBMITTER_IDS", "제출할 스터디원을 한 명 이상 선택해 주세요."),

    INVALID_SUBMITTER_CHOICE(HttpStatus.BAD_REQUEST, "INVALID_SUBMITTER_CHOICE", "제출 대상 범위와 멤버 선택 중 하나만 보내 주세요."),

    INVALID_ASSIGNMENT(HttpStatus.BAD_REQUEST, "INVALID_ASSIGNMENT", "과제의 필수 정보가 올바르지 않습니다."),

    INVALID_TITLE(HttpStatus.BAD_REQUEST, "INVALID_TITLE", "과제 제목이 올바르지 않습니다."),

    INVALID_CONTENT(HttpStatus.BAD_REQUEST, "INVALID_CONTENT", "과제 내용이 올바르지 않습니다."),

    INVALID_LINK(HttpStatus.BAD_REQUEST, "INVALID_LINK", "과제 링크가 올바르지 않습니다."),

    INVALID_SUBMISSION_METHOD(HttpStatus.BAD_REQUEST, "INVALID_SUBMISSION_METHOD", "제출 방법이 올바르지 않습니다."),

    INVALID_CLOSE_AT(HttpStatus.BAD_REQUEST, "INVALID_CLOSE_AT", "과제 마감 시각이 올바르지 않습니다."),

    INVALID_REMIND_AT(HttpStatus.BAD_REQUEST, "INVALID_REMIND_AT", "리마인드 시각이 올바르지 않습니다."),

    INVALID_RECURRENCE_INTERVAL(HttpStatus.BAD_REQUEST, "INVALID_RECURRENCE_INTERVAL", "반복 간격은 1주에서 4주 사이여야 합니다."),

    ASSIGNMENT_SUBMISSION_BUSY(HttpStatus.SERVICE_UNAVAILABLE, "ASSIGNMENT_SUBMISSION_BUSY",
            "다른 요청을 처리하는 중이에요. 잠시 후 다시 시도해 주세요."),

    ASSIGNMENT_SUBMISSION_NOT_FOUND(HttpStatus.NOT_FOUND, "ASSIGNMENT_SUBMISSION_NOT_FOUND", "존재하지 않는 제출물입니다."),

    ASSIGNMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "ASSIGNMENT_NOT_FOUND", "존재하지 않는 과제입니다."),

    ASSIGNMENT_RECURRENCE_NOT_FOUND(HttpStatus.NOT_FOUND, "ASSIGNMENT_RECURRENCE_NOT_FOUND", "존재하지 않는 반복 과제입니다."),

    EMPTY_SUBMISSION(HttpStatus.BAD_REQUEST, "EMPTY_SUBMISSION", "내용, 링크 또는 첨부파일을 제출해 주세요."),

    INVALID_ATTACHMENT_IDS(HttpStatus.BAD_REQUEST, "INVALID_ATTACHMENT_IDS", "첨부파일 식별자가 올바르지 않습니다."),

    ATTACHMENT_LIMIT_EXCEEDED(HttpStatus.BAD_REQUEST, "ATTACHMENT_LIMIT_EXCEEDED", "첨부파일 개수 제한을 초과했습니다."),

    INVALID_ATTACHMENT_TYPE(HttpStatus.BAD_REQUEST, "INVALID_ATTACHMENT_TYPE", "허용되지 않은 첨부파일 형식입니다."),

    INVALID_ATTACHMENT_SIZE(HttpStatus.BAD_REQUEST, "INVALID_ATTACHMENT_SIZE", "첨부파일 크기가 올바르지 않습니다."),

    INVALID_ATTACHMENT(HttpStatus.BAD_REQUEST, "INVALID_ATTACHMENT", "첨부 대상과 파일 및 표시 순서가 올바르지 않습니다.");


    private final HttpStatus httpStatus;
    private final String code;
    private final String message;
}
