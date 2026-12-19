import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { createWrapper } from '../../../../test/render';
import EditNoticePage from '../EditNoticePage';

beforeEach(() => localStorage.clear());

function renderEditPage() {
  return render(
    <Routes>
      <Route path="studies/:studyId/notices/:noticeId/edit" element={<EditNoticePage />} />
    </Routes>,
    { wrapper: createWrapper({ initialEntries: ['/studies/1/notices/10/edit'] }) },
  );
}

describe('공지 수정 폼', () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    user = userEvent.setup();
    server.use(
      http.get(`${API_URL}/studies/:studyId/notices/:noticeId`, () =>
        HttpResponse.json({
          id: 10,
          title: '기존 공지',
          writer: '스터디장',
          profileImageUrl: null,
          content: '기존 내용',
          createdAt: '2026-09-02T00:00:00',
          attachments: [],
        }),
      ),
    );
  });

  describe('공지 수정 초안 복원', () => {
    const storageKey = 'notice-10-edit';

    function renderDraftPage() {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          title: '저장된 제목',
          content: '저장된 내용',
          attachments: [],
        }),
      );
      return renderEditPage();
    }

    test('서버 초기값을 변경했다가 되돌리면 초안도 초기값으로 갱신하고 재방문 시 복원한다', async () => {
      const { unmount } = renderEditPage();
      const title = await screen.findByRole('textbox', { name: '제목' });
      expect(title).toHaveValue('기존 공지');
      expect(localStorage.getItem(storageKey)).toBeNull();

      await user.clear(title);
      await user.type(title, '변경한 제목');
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
          title: '변경한 제목',
        }),
      );

      await user.clear(title);
      await user.type(title, '기존 공지');
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
          title: '기존 공지',
          content: '기존 내용',
        }),
      );

      unmount();
      renderEditPage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
      expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('기존 공지');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('기존 내용');
    });

    test('복원한 초안을 변경했다가 되돌리면 마지막 변경값 대신 복원 당시 값이 저장된다', async () => {
      const { unmount } = renderDraftPage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
      const title = screen.getByRole('textbox', { name: '제목' });
      expect(title).toHaveValue('저장된 제목');

      await user.clear(title);
      await user.type(title, '복원 후 변경한 제목');
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
          title: '복원 후 변경한 제목',
        }),
      );

      await user.clear(title);
      await user.type(title, '저장된 제목');
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
          title: '저장된 제목',
          content: '저장된 내용',
        }),
      );

      unmount();
      renderEditPage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
      expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('저장된 제목');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('저장된 내용');
    });

    test('이미 저장된 빈 초안은 삭제하고 확인 없이 초기값으로 시작한다', async () => {
      localStorage.setItem(storageKey, JSON.stringify({ title: '', content: '', attachments: [] }));
      renderEditPage();
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 공지');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('기존 내용');
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() => expect(localStorage.getItem(storageKey)).toBeNull());
    });

    test('작성하던 내용을 모두 지우면 초안을 삭제하고 재방문 시 묻지 않는다', async () => {
      const { unmount } = renderDraftPage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
      await user.clear(screen.getByRole('textbox', { name: '제목' }));
      await user.clear(screen.getByRole('textbox', { name: '내용' }));
      await waitFor(() => expect(localStorage.getItem(storageKey)).toBeNull());
      unmount();
      renderEditPage();
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 공지');
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    test('확인 전에는 초안을 유지하고 확인하면 불러온다', async () => {
      renderDraftPage();
      expect(await screen.findByRole('alertdialog')).toBeVisible();
      expect(screen.queryByRole('textbox', { name: '제목' })).not.toBeInTheDocument();
      expect(JSON.parse(localStorage.getItem(storageKey)!).title).toBe('저장된 제목');
      await user.click(screen.getByRole('button', { name: '확인' }));
      expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('저장된 제목');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('저장된 내용');
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    test('취소하면 해당 키만 삭제하고 초기값에서 새 입력을 저장한다', async () => {
      localStorage.setItem('unrelated-draft', 'keep');
      renderDraftPage();
      await user.click(await screen.findByRole('button', { name: '취소' }));
      const title = screen.getByRole('textbox', { name: '제목' });
      expect(title).toHaveValue('기존 공지');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('기존 내용');
      expect(localStorage.getItem(storageKey)).toBeNull();
      expect(localStorage.getItem('unrelated-draft')).toBe('keep');
      await user.type(title, '새 입력');
      expect(JSON.parse(localStorage.getItem(storageKey)!).title).toBe('기존 공지새 입력');
    });

    test('첨부파일만 남아 있어도 초안을 유지하고 복원 여부를 묻는다', async () => {
      const draft = { title: '', content: '', attachments: [11] };
      localStorage.setItem(storageKey, JSON.stringify(draft));
      renderEditPage();
      expect(await screen.findByRole('alertdialog')).toBeVisible();
      expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(draft);
    });

    test('리마인드만 남아 있어도 초안을 유지하고 복원 여부를 묻는다', async () => {
      const draft = { title: '', content: '', attachments: [], remindAts: ['2999-01-01T12:00:00'] };
      localStorage.setItem(storageKey, JSON.stringify(draft));
      renderEditPage();
      expect(await screen.findByRole('alertdialog')).toBeVisible();
      expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(draft);
    });
  });

  test.each([0, 1, 2])(
    '저장된 리마인드를 표시하고 %i개 삭제한 목록을 전송한다',
    async (removeCount) => {
      const remindAts = ['2999-12-30T18:00:00', '2999-12-31T18:00:00'];
      const captureRequest = jest.fn();
      server.use(
        http.get(`${API_URL}/studies/:studyId/notices/:noticeId`, () =>
          HttpResponse.json({
            id: 10,
            title: '기존 공지',
            content: '기존 내용',
            createdAt: '2026-09-02T00:00:00',
            attachments: [],
            remindAts,
          }),
        ),
        http.patch(`${API_URL}/studies/:studyId/notices/:noticeId`, async ({ request }) => {
          captureRequest(await request.json());
          return HttpResponse.json(
            { code: 'ACCESS_DENIED', message: '요청한 작업을 수행할 권한이 없습니다.' },
            { status: 403 },
          );
        }),
      );
      renderEditPage();

      const list = await screen.findByRole('list', { name: '등록한 리마인드 시각' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      for (let index = 0; index < removeCount; index += 1) {
        await user.click(within(list).getAllByRole('button', { name: /리마인드 삭제/ })[0]);
      }
      await user.click(screen.getByRole('button', { name: '수정하기' }));
      await screen.findByRole('status');

      expect(captureRequest).toHaveBeenCalledWith(
        expect.objectContaining({ remindAts: remindAts.slice(removeCount) }),
      );
    },
  );

  test('스터디 리더가 아니면 공지 수정 권한 안내를 토스트로 표시한다', async () => {
    server.use(
      http.patch(`${API_URL}/studies/:studyId/notices/:noticeId`, () =>
        HttpResponse.json(
          { code: 'ACCESS_DENIED', message: '요청한 작업을 수행할 권한이 없습니다.' },
          { status: 403 },
        ),
      ),
    );
    renderEditPage();

    const titleInput = await screen.findByRole('textbox', { name: '제목' });
    await user.clear(titleInput);
    await user.type(titleInput, '수정한 공지');
    await user.click(screen.getByRole('button', { name: '수정하기' }));

    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('요청한 작업을 수행할 권한이 없습니다.');
    expect(toast).toBeVisible();
  });

  test('네트워크 에러가 발생하면 공지 수정 실패 안내를 토스트로 표시한다', async () => {
    server.use(
      http.patch(`${API_URL}/studies/:studyId/notices/:noticeId`, () => HttpResponse.error()),
    );
    renderEditPage();

    const titleInput = await screen.findByRole('textbox', { name: '제목' });
    await user.clear(titleInput);
    await user.type(titleInput, '수정한 공지');
    await user.click(screen.getByRole('button', { name: '수정하기' }));

    const toast = await screen.findByRole('status', {}, { timeout: 3000 });
    expect(toast).toHaveTextContent('공지 수정에 실패했습니다.');
    expect(toast).toBeVisible();
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('수정한 공지');
    expect(JSON.parse(localStorage.getItem('notice-10-edit')!)).toMatchObject({
      title: '수정한 공지',
      content: '기존 내용',
    });
  });
});

describe('공지 수정 페이지 조회 실패', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  test('스터디에 대한 접근 권한이 없으면 본문에 접근 권한 안내를 표시한다', async () => {
    server.use(
      http.get(`${API_URL}/studies/:studyId/notices/:noticeId`, () =>
        HttpResponse.json(
          { code: 'STUDY_ACCESS_DENIED', message: '해당 스터디에 대한 접근 권한이 없습니다.' },
          { status: 403 },
        ),
      ),
    );
    renderEditPage();

    expect(await screen.findByText('해당 스터디에 대한 접근 권한이 없습니다.')).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByText('해당 스터디에 대한 접근 권한이 없습니다.'),
    ).toBeVisible();
  });

  test('네트워크 에러가 발생하면 본문에 공지 조회 실패 안내를 표시한다', async () => {
    server.use(
      http.get(`${API_URL}/studies/:studyId/notices/:noticeId`, () => HttpResponse.error()),
    );
    renderEditPage();

    expect(
      await screen.findByText('공지 정보를 불러오는데 실패했습니다.', {}, { timeout: 3000 }),
    ).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByText('공지 정보를 불러오는데 실패했습니다.'),
    ).toBeVisible();
  });
});
