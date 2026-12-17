package withoutc.chongchong.file.policy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import withoutc.chongchong.file.entity.FileUploadStatus;
import withoutc.chongchong.file.exception.FileErrorCode;
import withoutc.chongchong.file.exception.FileException;

class FilePolicyTest {

    private final FilePolicy policy = new FilePolicy();

    @Test
    @DisplayName("본인이 업로드를 완료한 파일은 이미지 조회 URL을 발급할 수 있다")
    void allowsImageUrlForOwnedCompletedFile() {
        assertThatCode(() -> policy.validateImageUrlIssuance(1L, 1L, FileUploadStatus.COMPLETED))
                .doesNotThrowAnyException();
    }

    @ParameterizedTest
    @EnumSource(FileUploadStatus.class)
    @DisplayName("다른 사용자의 파일은 상태와 관계없이 소유하지 않은 파일로 거절한다")
    void rejectsImageUrlForOtherOwnerRegardlessOfStatus(FileUploadStatus status) {
        assertImageUrlRejected(2L, status, FileErrorCode.FILE_NOT_OWNED);
    }

    @ParameterizedTest
    @EnumSource(FileUploadStatus.class)
    @DisplayName("소유자가 탈퇴한 파일은 상태와 관계없이 소유하지 않은 파일로 거절한다")
    void rejectsImageUrlForWithdrawnOwnerRegardlessOfStatus(FileUploadStatus status) {
        assertImageUrlRejected(null, status, FileErrorCode.FILE_NOT_OWNED);
    }

    @Test
    @DisplayName("업로드가 완료되지 않은 파일은 이미지 조회 URL을 발급하지 않는다")
    void rejectsImageUrlForPendingFile() {
        assertImageUrlRejected(1L, FileUploadStatus.PENDING, FileErrorCode.FILE_UPLOAD_NOT_COMPLETED);
    }

    @Test
    @DisplayName("본인의 삭제 예정 파일은 없는 파일로 거절한다")
    void rejectsImageUrlForDeletingFile() {
        assertImageUrlRejected(1L, FileUploadStatus.DELETE_PENDING, FileErrorCode.FILE_NOT_FOUND);
    }

    private void assertImageUrlRejected(Long ownerId, FileUploadStatus status, FileErrorCode errorCode) {
        assertThatThrownBy(() -> policy.validateImageUrlIssuance(1L, ownerId, status))
                .isInstanceOfSatisfying(FileException.class, exception ->
                        assertThat(exception.getErrorCode()).isEqualTo(errorCode));
    }
}
