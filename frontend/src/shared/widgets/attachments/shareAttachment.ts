import type { Attachment } from '../../modules/files/types';

export async function shareAttachment(attachment: Attachment) {
  if (!attachment.downloadUrl) return;
  const response = await fetch(attachment.downloadUrl);
  if (!response.ok) throw new Error(`파일 요청 실패: ${response.status}`);
  const blob = await response.blob();
  const file = new File([blob], attachment.originalFileName, {
    type: attachment.contentType,
  });
  await navigator.share({ files: [file] });
}
