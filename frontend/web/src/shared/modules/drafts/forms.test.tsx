import { act, fireEvent, render, screen } from '@testing-library/react';
import { setAccessToken, clearAccessToken } from '../../../features/login/accessToken';
import NoticeForm from '../../../features/notice/components/NoticeForm';
import AssignmentSubmissionForm from '../../../features/assignment/components/AssignmentSubmissionForm';
import { ToastProvider } from '../../providers/ToastProvider';
import { createDraftKey, draftStorage } from './storage';

beforeEach(() => {
  localStorage.clear();
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '1' }))}.signature`);
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  clearAccessToken();
});

test('공지 폼은 본문을 저장하고 다시 열면 선택 후 복원한다', () => {
  const scope = { studyId: 2, kind: 'notice', mode: 'create' } as const;
  const view = render(
    <ToastProvider>
      <NoticeForm draftScope={scope} submitLabel="등록" onSubmit={jest.fn()} />
    </ToastProvider>,
  );
  fireEvent.focus(screen.getByRole('textbox', { name: '내용' }));
  fireEvent.change(screen.getByRole('textbox', { name: '내용' }), {
    target: { value: '복구할 공지' },
  });
  act(() => jest.advanceTimersByTime(2000));
  expect(localStorage.getItem(createDraftKey('1', scope))).toContain('복구할 공지');
  view.unmount();
  render(
    <ToastProvider>
      <NoticeForm draftScope={scope} submitLabel="등록" onSubmit={jest.fn()} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: '이어서 작성' }));
  expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('복구할 공지');
});

test('제출 수정 폼은 복구본에서 제거한 첨부를 서버 초기값으로 되살리지 않는다', () => {
  const scope = { studyId: 2, kind: 'submission', mode: 'edit', targetId: 3 } as const;
  draftStorage.write(createDraftKey('1', scope), {
    values: { content: '수정 중', link: '' },
    attachments: [],
  });
  render(
    <ToastProvider>
      <AssignmentSubmissionForm
        draftScope={scope}
        initialValues={{ content: '원본', link: '' }}
        initialAttachments={[
          {
            fileId: 1,
            originalFileName: 'old.pdf',
            contentType: 'application/pdf',
            size: 5,
            sortOrder: 0,
            imageUrl: null,
          },
        ]}
        onSubmit={jest.fn()}
      />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: '이어서 작성' }));
  expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('수정 중');
  expect(screen.queryByText('old.pdf')).not.toBeInTheDocument();
});
