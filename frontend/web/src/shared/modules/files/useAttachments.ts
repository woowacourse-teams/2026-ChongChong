import { useEffect, useRef, useState } from 'react';
import type { Attachment, AttachmentItem } from './types';
import { usePostHog } from '@posthog/react';
import { AttachmentUploadError, getFileImageUrl, uploadAttachment } from './api';
import { getFileContentType, validateAttachments } from './validation';

interface Options {
  initialAttachments?: Attachment[];
  initialFileIds?: number[];
  kind: 'image' | 'file';
  contentType: 'notice' | 'assignment' | 'submission';
  mode: 'create' | 'edit';
}

export function useAttachments({
  initialAttachments = [],
  initialFileIds,
  kind,
  contentType,
  mode,
}: Options) {
  const posthog = usePostHog();
  const context = { content_type: contentType, mode, attachment_kind: kind };
  const [restoredFileIds] = useState(() => initialFileIds ?? []);
  const [items, setItems] = useState<AttachmentItem[]>(() =>
    initialFileIds
      ? initialFileIds.map((fileId, index) => ({
          id: `existing-${fileId}`,
          name: `저장된 ${kind === 'image' ? '이미지' : '파일'} ${index + 1}`,
          fileId,
          status: 'completed',
        }))
      : [...initialAttachments]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((file) => ({
            id: `existing-${file.fileId}`,
            name: file.originalFileName,
            imageUrl: file.imageUrl ?? undefined,
            fileId: file.fileId,
            status: 'completed',
          })),
  );
  const [error, setError] = useState<string>();
  // 연속 선택과 비동기 응답에도 가장 최근 목록을 기준으로 개수와 삭제를 처리한다.
  const currentItems = useRef(items);
  const nextId = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (kind !== 'image' || !restoredFileIds.length) return;
    let cancelled = false;

    restoredFileIds.forEach((fileId) => {
      void getFileImageUrl(fileId).then(
        ({ imageUrl }) => {
          if (cancelled) return;
          // 조회 도중 삭제한 파일을 다시 추가하거나 새로 업로드한 파일을 덮어쓰지 않는다.
          currentItems.current = currentItems.current.map((item) =>
            item.id === `existing-${fileId}` ? { ...item, imageUrl } : item,
          );
          setItems(currentItems.current);
        },
        () => {
          if (cancelled || !currentItems.current.some((item) => item.id === `existing-${fileId}`))
            return;
          // 미리보기 조회 실패는 업로드 실패가 아니므로 완료된 ID는 보존한다.
          setError('저장된 이미지의 미리보기를 불러오지 못했어요. 새로고침해 다시 시도해주세요.');
        },
      );
    });

    return () => {
      cancelled = true;
    };
  }, [kind, restoredFileIds]);

  function updateItems(next: AttachmentItem[]) {
    currentItems.current = next;
    setItems(next);
  }

  function updateItem(id: string, next: AttachmentItem) {
    if (!mounted.current) return;
    // 삭제한 행은 다시 추가하지 않는다.
    updateItems(currentItems.current.map((item) => (item.id === id ? next : item)));
  }

  function addFiles(files: File[]) {
    if (!files.length) return;
    const invalid = validateAttachments(files, currentItems.current.length, kind);
    setError(invalid?.message);
    if (invalid) {
      posthog?.capture('attachment_validation_failed', {
        ...context,
        reason: invalid.reason,
        selected_count: files.length,
        existing_count: currentItems.current.length,
      });
      return;
    }

    const added = files.map((file): AttachmentItem => ({
      id: `new-${nextId.current++}`,
      name: file.name,
      previewFile: ['image/jpeg', 'image/png', 'image/webp'].includes(getFileContentType(file))
        ? file
        : undefined,
      status: 'uploading',
    }));
    updateItems([...currentItems.current, ...added]);
    files.forEach((file, index) => {
      const item = added[index];
      const startedAt = performance.now();
      const properties = {
        ...context,
        upload_attempt_id: crypto.randomUUID(),
        file_size_bytes: file.size,
        mime_type: getFileContentType(file),
      };
      posthog?.capture('attachment_upload_started', properties);
      void uploadAttachment(file).then(
        (fileId) => {
          posthog?.capture('attachment_upload_completed', {
            ...properties,
            duration_ms: Math.round(performance.now() - startedAt),
          });
          updateItem(item.id, { ...item, status: 'completed', fileId });
        },
        (cause: unknown) => {
          posthog?.capture('attachment_upload_failed', {
            ...properties,
            duration_ms: Math.round(performance.now() - startedAt),
            failure_stage: cause instanceof AttachmentUploadError ? cause.stage : 'unknown',
          });
          updateItem(item.id, {
            ...item,
            status: 'error',
            message: cause instanceof Error ? cause.message : '파일 업로드에 실패했어요.',
          });
        },
      );
    });
  }

  function removeFile(id: string) {
    updateItems(currentItems.current.filter((item) => item.id !== id));
    setError(undefined);
  }

  return {
    items,
    error,
    addFiles,
    removeFile,
    isReady: items.every((item) => item.status === 'completed'),
    attachmentFileIds: items.flatMap((item) => (item.status === 'completed' ? [item.fileId] : [])),
  };
}
