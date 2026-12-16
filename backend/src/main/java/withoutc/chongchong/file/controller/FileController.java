package withoutc.chongchong.file.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import withoutc.chongchong.auth.security.AuthenticatedUser;
import withoutc.chongchong.file.controller.dto.FileImageUrlResponse;
import withoutc.chongchong.file.controller.dto.PresignedUrlCreateRequest;
import withoutc.chongchong.file.controller.dto.PresignedUrlCreateResponse;
import withoutc.chongchong.file.service.FileService;

@RestController
@RequiredArgsConstructor
@RequestMapping("/files")
public class FileController {

    private final FileService fileService;

    @PostMapping("/{fileId}/complete")
    public ResponseEntity<Void> completeUpload(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long fileId
    ) {
        fileService.completeUpload(currentUser.id(), fileId);

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/presigned-url")
    public ResponseEntity<PresignedUrlCreateResponse> createPresignedUrl(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody PresignedUrlCreateRequest request
    ) {
        PresignedUrlCreateResponse response = fileService.createPresignedUrl(currentUser.id(), request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{fileId}/image-url")
    public ResponseEntity<FileImageUrlResponse> reissueImageUrl(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long fileId
    ) {
        FileImageUrlResponse response = fileService.reissueImageUrl(currentUser.id(), fileId);

        return ResponseEntity.ok(response);
    }
}
