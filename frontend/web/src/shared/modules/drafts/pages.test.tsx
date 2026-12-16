import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../providers/ToastProvider';
import { FunnelNavigationProvider } from '../../providers/FunnelNavigationProvider';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Route, Routes, MemoryRouter } from 'react-router';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../config';
import { createWrapper } from '../../../test/render';
import { server } from '../../../mocks/msw-node';
import { setAccessToken, clearAccessToken } from '../../../features/login/accessToken';
import CreateNoticePage from '../../../features/notice/pages/CreateNoticePage';
import CreateAssignmentPage from '../../../features/assignment/pages/CreateAssignmentPage';
import { createDraftKey, draftStorage } from './storage';

beforeEach(() => {
  localStorage.clear();
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '1' }))}.signature`);
});
afterEach(() => {
  clearAccessToken();
});

test.each([201, 400])(
  '공지 제출 응답 %s: 성공한 경우에만 복구 데이터를 삭제한다',
  async (status) => {
    server.use(
      http.post(`${API_URL}/studies/2/notices`, () =>
        HttpResponse.json(
          status === 201
            ? { noticeId: 3 }
            : { code: 'INVALID_INPUT', message: '입력 확인', errors: [] },
          { status },
        ),
      ),
    );
    const key = createDraftKey('1', { studyId: 2, kind: 'notice', mode: 'create' });
    const view = render(
      <Routes>
        <Route path="/studies/:studyId/notices/create" element={<CreateNoticePage />} />
        <Route path="*" element={<div>완료 화면</div>} />
      </Routes>,
      { wrapper: createWrapper({ initialEntries: ['/studies/2/notices/create'] }) },
    );
    fireEvent.change(screen.getByRole('textbox', { name: '제목' }), { target: { value: '제목' } });
    fireEvent.change(screen.getByRole('textbox', { name: '내용' }), { target: { value: '내용' } });
    fireEvent.blur(screen.getByRole('textbox', { name: '내용' }));
    expect(localStorage.getItem(key)).toContain('내용');
    fireEvent.click(screen.getByRole('button', { name: '공지 올리기' }));
    if (status === 201) {
      await screen.findByText('완료 화면');
      expect(localStorage.getItem(key)).toBeNull();
      view.unmount();
      expect(localStorage.getItem(key)).toBeNull();
    } else {
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '공지 올리기' })).toBeEnabled(),
      );
      expect(localStorage.getItem(key)).toContain('내용');
    }
  },
);

test('과제 퍼널을 떠나도 첫 단계 입력은 다시 진입해 복원할 수 있다', async () => {
  const renderPage = () =>
    render(
      <Routes>
        <Route path="/studies/:studyId/assignments/create" element={<CreateAssignmentPage />} />
      </Routes>,
      { wrapper: createWrapper({ initialEntries: ['/studies/2/assignments/create'] }) },
    );
  const view = renderPage();
  const title = screen.getByRole('textbox', { name: '제목' });
  fireEvent.change(title, { target: { value: '과제 제목' } });
  fireEvent.blur(title);
  act(() => view.unmount());
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: '이어서 작성' }));
  expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('과제 제목');
});

test.each(['이어서 작성', '새로 작성'])(
  '히스토리에 마지막 단계가 남아 있어도 %s은 첫 단계에서 시작한다',
  (choice) => {
    draftStorage.write(createDraftKey('1', { studyId: 2, kind: 'assignment', mode: 'create' }), {
      values: {
        title: '이전 과제',
        content: '본문',
        submissionMethod: '제출',
        closeAt: '',
        submitterIds: [1],
        submissionVisibility: 'ALL_STUDY_MEMBERS',
      },
      attachments: [],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <MemoryRouter
            initialEntries={[
              {
                pathname: '/studies/2/assignments/create',
                state: { funnel: { step: '공개여부', startIndex: 0 } },
              },
            ]}
          >
            <FunnelNavigationProvider>
              <Routes>
                <Route
                  path="/studies/:studyId/assignments/create"
                  element={<CreateAssignmentPage />}
                />
              </Routes>
            </FunnelNavigationProvider>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: choice }));
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(
      choice === '이어서 작성' ? '이전 과제' : '',
    );
  },
);

test('복구 데이터가 만료된 경우 남아 있는 마지막 단계 대신 빈 첫 단계를 연다', () => {
  draftStorage.write(
    createDraftKey('1', { studyId: 2, kind: 'assignment', mode: 'create' }),
    {
      values: { title: '만료된 과제' },
      attachments: [],
    },
    Date.now() - 3 * 24 * 60 * 60 * 1000,
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/studies/2/assignments/create',
              state: { funnel: { step: '공개여부', startIndex: 0 } },
            },
          ]}
        >
          <FunnelNavigationProvider>
            <Routes>
              <Route
                path="/studies/:studyId/assignments/create"
                element={<CreateAssignmentPage />}
              />
            </Routes>
          </FunnelNavigationProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('');
});
