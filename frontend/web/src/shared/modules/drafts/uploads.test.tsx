import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../config';
import { server } from '../../../mocks/msw-node';
import { setAccessToken, clearAccessToken } from '../../../features/login/accessToken';
import AssignmentSubmissionForm from '../../../features/assignment/components/AssignmentSubmissionForm';
import { ToastProvider } from '../../providers/ToastProvider';
import { createDraftKey } from './storage';

test('업로드 완료 파일의 메타데이터만 즉시 저장하고 제거도 반영한다', async () => {
  localStorage.clear();
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '1' }))}.signature`);
  const scope = { studyId: 2, kind: 'submission', mode: 'create', targetId: 3 } as const;
  const key = createDraftKey('1', scope);
  let finish = () => {};
  let started = false;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.post(`${API_URL}/files/presigned-url`, () =>
      HttpResponse.json({
        fileId: 42,
        uploadUrl: 'https://uploads.chongchong.test/test-upload',
        expiresAt: '2099-01-01T00:00:00Z',
      }),
    ),
    http.put('https://uploads.chongchong.test/test-upload', async () => {
      started = true;
      await pending;
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(`${API_URL}/files/42/complete`, () => new HttpResponse(null, { status: 204 })),
  );
  const view = render(
    <ToastProvider>
      <AssignmentSubmissionForm draftScope={scope} onSubmit={jest.fn()} />
    </ToastProvider>,
  );
  const file = new File(['file bytes'], 'answer.pdf', { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText('파일 업로드'), { target: { files: [file] } });
  await waitFor(() => expect(started).toBe(true));
  fireEvent.blur(screen.getByLabelText('파일 업로드'));
  expect(localStorage.getItem(key)).toBeNull();
  await act(async () => {
    finish();
    await pending;
  });
  await waitFor(() => expect(localStorage.getItem(key)).toContain('answer.pdf'));
  const saved = JSON.parse(localStorage.getItem(key)!);
  expect(saved.attachments).toEqual([
    {
      fileId: 42,
      originalFileName: 'answer.pdf',
      contentType: 'application/pdf',
      size: 10,
      sortOrder: 0,
    },
  ]);
  expect(localStorage.getItem(key)).not.toContain('file bytes');
  expect(localStorage.getItem(key)).not.toContain('uploadUrl');
  fireEvent.click(screen.getByRole('button', { name: 'answer.pdf 삭제' }));
  expect(JSON.parse(localStorage.getItem(key)!).attachments).toEqual([]);
  view.unmount();
  clearAccessToken();
});
