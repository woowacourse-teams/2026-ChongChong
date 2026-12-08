import type { Attachment } from '../../modules/files/types';

async function fetchAttachment(attachment: Attachment) {
  if (!attachment.downloadUrl) {
    throw new Error('다운로드 URL이 없는 파일입니다.');
  }
  const response = await fetch(attachment.downloadUrl);
  if (!response.ok) {
    throw new Error(`파일 요청 실패: ${response.status}`);
  }

  const blob = await response.blob();

  return blob;
}

export async function shareAttachment(attachment: Attachment) {
  const blob = await fetchAttachment(attachment);
  const file = new File([blob], attachment.originalFileName, {
    type: attachment.contentType,
  });
  await navigator.share({ files: [file] });
}
