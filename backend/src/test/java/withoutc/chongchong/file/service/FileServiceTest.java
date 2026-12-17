package withoutc.chongchong.file.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.test.util.ReflectionTestUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import withoutc.chongchong.file.controller.dto.FileImageUrlResponse;
import withoutc.chongchong.file.controller.dto.PresignedUrlCreateRequest;
import withoutc.chongchong.file.controller.dto.PresignedUrlCreateResponse;
import withoutc.chongchong.file.entity.FileMetadata;
import withoutc.chongchong.file.entity.UploadPurpose;
import withoutc.chongchong.file.exception.FileErrorCode;
import withoutc.chongchong.file.exception.FileException;
import withoutc.chongchong.file.policy.FilePolicy;
import withoutc.chongchong.file.repository.FileMetaDataRepository;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.repository.UserRepository;

class FileServiceTest {

    @ParameterizedTest
    @MethodSource("uploadPurposes")
    @DisplayName("업로드 용도에 맞는 저장 경로로 URL을 발급하며 용도가 없으면 공통 경로를 유지한다")
    void createPresignedUrl(UploadPurpose uploadPurpose, String purposePrefix) {
        FileMetaDataRepository fileRepository = mock(FileMetaDataRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        User owner = User.create("사용자", null);
        when(userRepository.getByIdOrThrow(1L)).thenReturn(owner);
        when(fileRepository.save(any(FileMetadata.class))).thenAnswer(invocation -> {
            FileMetadata file = invocation.getArgument(0);
            ReflectionTestUtils.setField(file, "id", 123L);
            return file;
        });

        try (S3Presigner presigner = S3Presigner.builder()
                .region(Region.AP_NORTHEAST_2)
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create("test-access-key", "test-secret-key")))
                .build()) {
            FileUrlGenerator generator = new FileUrlGenerator(presigner);
            ReflectionTestUtils.setField(generator, "bucket", "test-upload-bucket");
            ReflectionTestUtils.setField(generator, "urlValidity", Duration.ofMinutes(3));
            FilePolicy filePolicy = new FilePolicy();
            ReflectionTestUtils.setField(filePolicy, "maxSizeBytes", 5242880L);
            FileService service = new FileService(fileRepository, userRepository, generator,
                    mock(S3FileMetadataReader.class), mock(FileUploadTransactionService.class),
                    filePolicy);
            ReflectionTestUtils.setField(service, "uploadPrefix", "chongchong/files/test/uploads/");
            Instant before = Instant.now();

            PresignedUrlCreateResponse response = service.createPresignedUrl(
                    1L, new PresignedUrlCreateRequest("과제.pdf", "application/pdf", 1024L, uploadPurpose));

            var captor = org.mockito.ArgumentCaptor.forClass(FileMetadata.class);
            org.mockito.Mockito.verify(fileRepository).save(captor.capture());
            FileMetadata saved = captor.getValue();
            String expectedPrefix = "chongchong/files/test/uploads/" + purposePrefix;
            assertThat(saved.getObjectKey()).startsWith(expectedPrefix);
            UUID.fromString(saved.getObjectKey().substring(expectedPrefix.length()));
            assertThat(saved.getOwner()).isSameAs(owner);
            assertThat(response.fileId()).isEqualTo(123L);
            URI uploadUri = URI.create(response.uploadUrl());
            assertThat(uploadUri.getPath()).isEqualTo("/" + saved.getObjectKey());
            assertThat(uploadUri.getHost()).startsWith("test-upload-bucket.");
            assertThat(uploadUri.getQuery()).contains("X-Amz-Expires=180", "X-Amz-Signature=");
            assertThat(response.expiresAt()).isBetween(before.plusSeconds(179), Instant.now().plusSeconds(181));

            var signed = generator.generateUploadUrl(saved.getObjectKey(), saved.getContentType());
            assertThat(signed.httpRequest().method().name()).isEqualTo("PUT");
            assertThat(signed.signedHeaders()).containsKey("content-type");
            assertThat(signed.signedHeaders().get("content-type")).containsExactly("application/pdf");
            assertThat(signed.signedHeaders().get("if-none-match")).containsExactly("*");
        }
    }

    @Test
    @DisplayName("이미지 조회 URL을 다시 발급하고 서명 결과의 만료 시각을 그대로 반환한다")
    void reissueImageUrl() {
        FileMetaDataRepository fileRepository = mock(FileMetaDataRepository.class);
        User owner = User.create("사용자", null);
        ReflectionTestUtils.setField(owner, "id", 1L);
        FileMetadata file = FileMetadata.create(owner, "사진.png", "uploads/image", "image/png", 1024);
        ReflectionTestUtils.setField(file, "id", 123L);
        file.completeUpload();
        when(fileRepository.getByIdOrThrow(123L)).thenReturn(file);

        try (S3Presigner presigner = S3Presigner.builder()
                .region(Region.AP_NORTHEAST_2)
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create("test-access-key", "test-secret-key")))
                .build()) {
            FileUrlGenerator generator = new FileUrlGenerator(presigner);
            ReflectionTestUtils.setField(generator, "bucket", "test-bucket");
            ReflectionTestUtils.setField(generator, "urlValidity", Duration.ofMinutes(3));
            var presigned = generator.presignImage("uploads/image", "image/png").orElseThrow();
            FileUrlGenerator serviceGenerator = mock(FileUrlGenerator.class);
            when(serviceGenerator.presignImage("uploads/image", "image/png")).thenReturn(Optional.of(presigned));
            FileService service = new FileService(fileRepository, mock(UserRepository.class), serviceGenerator,
                    mock(S3FileMetadataReader.class), mock(FileUploadTransactionService.class), new FilePolicy());

            FileImageUrlResponse response = service.reissueImageUrl(1L, 123L);

            assertThat(response.fileId()).isEqualTo(123L);
            assertThat(response.imageUrl()).isEqualTo(presigned.url().toExternalForm());
            assertThat(response.expiresAt()).isEqualTo(presigned.expiration());
        }
    }

    @Test
    @DisplayName("이미지 조회를 지원하지 않는 형식은 URL을 발급하지 않는다")
    void rejectsUnsupportedImageType() {
        FileMetaDataRepository fileRepository = mock(FileMetaDataRepository.class);
        User owner = User.create("사용자", null);
        ReflectionTestUtils.setField(owner, "id", 1L);
        FileMetadata file = FileMetadata.create(owner, "과제.pdf", "uploads/file", "application/pdf", 1024);
        file.completeUpload();
        when(fileRepository.getByIdOrThrow(123L)).thenReturn(file);
        FileUrlGenerator generator = mock(FileUrlGenerator.class);
        when(generator.presignImage("uploads/file", "application/pdf")).thenReturn(Optional.empty());
        FileService service = new FileService(fileRepository, mock(UserRepository.class), generator,
                mock(S3FileMetadataReader.class), mock(FileUploadTransactionService.class), new FilePolicy());

        assertThatThrownBy(() -> service.reissueImageUrl(1L, 123L))
                .isInstanceOfSatisfying(FileException.class, exception ->
                        assertThat(exception.getErrorCode()).isEqualTo(FileErrorCode.UNSUPPORTED_IMAGE_FILE_TYPE));
    }

    private static Stream<Arguments> uploadPurposes() {
        return Stream.of(
                Arguments.of(null, ""),
                Arguments.of(UploadPurpose.STUDY_IMAGE, "study-images/"),
                Arguments.of(UploadPurpose.NOTICE_ATTACHMENT, "notice-attachments/"),
                Arguments.of(UploadPurpose.ASSIGNMENT_ATTACHMENT, "assignment-attachments/"),
                Arguments.of(UploadPurpose.SUBMISSION_ATTACHMENT, "submission-attachments/")
        );
    }
}
