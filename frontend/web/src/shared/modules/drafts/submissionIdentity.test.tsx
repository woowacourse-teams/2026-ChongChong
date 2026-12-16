import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../config';
import { createWrapper } from '../../../test/render';
import { server } from '../../../mocks/msw-node';
import { setAccessToken, clearAccessToken } from '../../../features/login/accessToken';
import useEditAssignment from '../../../features/assignment/hooks/useEditAssignment';
import { createDraftKey, draftStorage } from './storage';

test('제출 중 대상이 바뀌어도 응답은 제출 당시 초안만 삭제한다', async () => {
  localStorage.clear();
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '1' }))}.signature`);
  const first = createDraftKey('1', { studyId: 2, kind: 'assignment', mode: 'edit', targetId: 3 });
  const second = createDraftKey('1', { studyId: 2, kind: 'assignment', mode: 'edit', targetId: 4 });
  draftStorage.write(first, { values: { title: '제출 대상' }, attachments: [] });
  draftStorage.write(second, { values: { title: '다른 과제' }, attachments: [] });
  let finish = () => {};
  let requested = false;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.patch(`${API_URL}/studies/2/assignments/3`, async () => {
      requested = true;
      await pending;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { result, rerender, unmount } = renderHook(
    ({ assignmentId }) => useEditAssignment({ studyId: 2, assignmentId }),
    { initialProps: { assignmentId: 3 }, wrapper: createWrapper() },
  );
  act(() => result.current.mutate({ title: '제출 대상' }));
  await waitFor(() => expect(requested).toBe(true));
  rerender({ assignmentId: 4 });
  await act(async () => {
    finish();
    await pending;
  });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(localStorage.getItem(second)).toContain('다른 과제');
  expect(localStorage.getItem(first)).toBeNull();
  unmount();
  clearAccessToken();
});
