package withoutc.chongchong.file.controller.dto;

import java.time.Instant;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

public record FileImageUrlResponse(
        Long fileId,
        String imageUrl,
        Instant expiresAt
) {
    public static FileImageUrlResponse from(Long fileId, PresignedGetObjectRequest presignedRequest) {
        return new FileImageUrlResponse(
                fileId, presignedRequest.url().toExternalForm(), presignedRequest.expiration());
    }
}
