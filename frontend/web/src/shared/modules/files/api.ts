import api from '../../../client';
import { ApiError, handleError } from '../../api/error';
import { uploadUrlSchema } from './responseSchemas';
import { getFileContentType } from './validation';
import { z } from 'zod';

// Provisional contract agreed with backend; the endpoint must be deployed for draft previews.
export async function getFileImageUrl(fileId: number, signal?: AbortSignal) {
  const data = await api
    .get(`/files/${fileId}/image-url`, {
      signal,
      retry: 0,
      timeout: 5000,
    })
    .json();
  return z
    .object({
      fileId: z.literal(fileId),
      imageUrl: z.url(),
      expiresAt: z.iso.datetime({ offset: true }),
    })
    .parse(data);
}

export class AttachmentUploadError extends Error {
  constructor(
    public readonly stage: 'presign' | 'upload' | 'complete',
    cause: Error,
  ) {
    super(cause.message, { cause });
  }
}

export async function uploadAttachment(file: File): Promise<number> {
  let stage: AttachmentUploadError['stage'] = 'presign';
  try {
    const contentType = getFileContentType(file);
    const data: unknown = await api
      .post('/files/presigned-url', {
        json: { originalFileName: file.name, contentType, size: file.size },
      })
      .json();
    const { fileId, uploadUrl } = uploadUrlSchema.parse(data);
    // 서명 URL에는 앱 인증 헤더와 쿠키를 전달하지 않는다.
    stage = 'upload';
    const uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType, 'If-None-Match': '*' },
      credentials: 'omit',
      body: file,
    });
    if (!uploaded.ok) throw new Error('파일 전송에 실패했습니다.');
    stage = 'complete';
    const completed = await api.post(`/files/${fileId}/complete`);
    if (completed.status !== 204) throw new Error('업로드 완료 응답이 올바르지 않습니다.');
    return fileId;
  } catch (error) {
    throw new AttachmentUploadError(
      stage,
      handleError(error, {
        mappers: [ApiError],
        fallback: new Error('파일 업로드에 실패했어요. 삭제 후 다시 선택해주세요.', {
          cause: error,
        }),
      }),
    );
  }
}
