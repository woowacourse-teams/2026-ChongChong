package withoutc.chongchong.assignment.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import withoutc.chongchong.assignment.controller.dto.AssignmentAttachmentResponse;
import withoutc.chongchong.file.entity.FileMetadata;
import withoutc.chongchong.file.service.FileUrlGenerator;

@Component
@RequiredArgsConstructor
public class AssignmentAttachmentResponseAssembler {

    private final FileUrlGenerator fileUrlGenerator;

    public AssignmentAttachmentResponse assemble(FileMetadata file, int sortOrder) {
        String imageUrl = fileUrlGenerator.generateImageUrl(file.getObjectKey(), file.getContentType());
        String downloadUrl = fileUrlGenerator.generateDownloadUrl(file.getObjectKey(), file.getOriginalFileName());
        return AssignmentAttachmentResponse.of(file, sortOrder, imageUrl, downloadUrl);
    }
}
