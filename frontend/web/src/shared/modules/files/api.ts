import api from '../../../client';
import { ApiError, handleError } from '../../api/error';
import { fileImageUrlSchema, uploadUrlSchema } from './responseSchemas';
import { getFileContentType } from './validation';

export class AttachmentUploadError extends Error {
  constructor(
    public readonly stage: 'presign' | 'upload' | 'complete',
    cause: Error,
  ) {
    super(cause.message, { cause });
  }
}

export async function getFileImageUrl(fileId: number) {
  try {
    const data: unknown = await api.get(`/files/${fileId}/image-url`).json();
    const result = fileImageUrlSchema.parse(data);
    if (result.fileId !== fileId) throw new Error('요청한 파일과 응답의 ID가 다릅니다.');
    return result;
  } catch (error) {
    throw handleError(error, {
      mappers: [ApiError],
      fallback: new Error('저장된 이미지의 미리보기를 불러오지 못했어요.', { cause: error }),
    });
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
