import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { testImageDraft } from '../../../../test/imageDraft';
import { createWrapper, login, logout } from '../../../../test/render';
import { memberTable } from '../../../member/mocks/db';
import { userTable } from '../../../user/mocks/db';
import { noticeTable } from '../../mocks/db';
import type { NoticeDraft } from '../../schema';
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
    const key = 'notice-10-edit';
    const original = { title: '기존 공지', content: '기존 내용' };
    const emptyDraft = { title: '', content: '', attachments: [] };
    const savedDraft = { title: '저장된 제목', content: '저장된 내용', attachments: [] };

    async function expectDraft(expected: Partial<NoticeDraft>) {
      await waitFor(() => expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject(expected));
    }

    async function expectOriginalForm() {
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(original.title);
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(original.content);
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
      expect(screen.queryByRole('list', { name: '등록한 리마인드 시각' })).not.toBeInTheDocument();
    }

    async function restoreDraft() {
      localStorage.setItem(key, JSON.stringify(savedDraft));
      renderEditPage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
    }

    afterEach(() => {
      logout();
      localStorage.clear();
    });

    describe('이미지 초안 저장과 복구', () => {
      beforeEach(async () => {
        await userTable.create({ id: 1, name: '리더', profileImage: null });
        login('리더');
      });

      testImageDraft({
        key,
        savedDraft,
        renderPage: () => {
          renderEditPage();
          return user;
        },
      });
    });

    describe('초안이 없으면', () => {
      test('기존 공지 정보를 표시한다', async () => {
        renderEditPage();
        await expectOriginalForm();
      });

      test('초안 복구 모달이 나타나지 않는다', async () => {
        renderEditPage();
        await screen.findByRole('textbox', { name: '제목' });
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      });

      test('기존 공지 정보를 바로 저장소에 저장하지 않는다', async () => {
        renderEditPage();
        await screen.findByRole('textbox', { name: '제목' });
        expect(localStorage.getItem(key)).toBeNull();
      });
    });

    test('제목과 내용을 수정할 때마다 저장소의 초안을 갱신한다', async () => {
      renderEditPage();
      const title = await screen.findByRole('textbox', { name: '제목' });
      const content = screen.getByRole('textbox', { name: '내용' });

      await user.clear(title);
      await expectDraft({ title: '', content: original.content });
      await user.type(title, '수정 공지');
      await expectDraft({ title: '수정 공지', content: original.content });
      await user.clear(content);
      await expectDraft({ title: '수정 공지', content: '' });
      await user.type(content, '새 내용');
      await expectDraft({ title: '수정 공지', content: '새 내용' });
    });

    test('공지 수정에 성공하면 초안을 삭제한다', async () => {
      const leader = { id: 1, name: '리더', profileImage: null };
      await userTable.create(leader);
      await memberTable.create({ ...leader, studyId: 1, userId: leader.id, role: 'LEADER' });
      await noticeTable.create({
        ...original,
        id: 10,
        studyId: 1,
        createdAt: '2026-09-02T00:00:00',
      });
      login(leader.name);
      await restoreDraft();
      await expectDraft(savedDraft);

      await user.click(screen.getByRole('button', { name: '수정하기' }));

      await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    });

    test('입력을 서버 초기값으로 되돌리면 저장소에도 초기값이 반영된다', async () => {
      renderEditPage();
      const title = await screen.findByRole('textbox', { name: '제목' });

      await user.type(title, '!');
      await expectDraft({ ...original, title: original.title + '!' });
      await user.keyboard('{Backspace}');
      await expectDraft(original);
    });

    test('복구한 초안을 변경했다가 되돌리면 저장소에도 원래 값이 반영된다', async () => {
      await restoreDraft();
      const title = screen.getByRole('textbox', { name: '제목' });

      await user.type(title, '!');
      await expectDraft({ ...savedDraft, title: savedDraft.title + '!' });
      await user.keyboard('{Backspace}');
      await expectDraft(savedDraft);
    });

    test('복구한 초안을 빈 초안으로 만들면 저장소에서 초안을 제거한다', async () => {
      await restoreDraft();

      await user.clear(screen.getByRole('textbox', { name: '제목' }));
      await expectDraft({ title: '', content: savedDraft.content });
      await user.clear(screen.getByRole('textbox', { name: '내용' }));
      await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    });

    describe('저장된 초안이 있으면', () => {
      beforeEach(() => {
        localStorage.setItem(key, JSON.stringify(savedDraft));
      });

      test('복구 여부를 선택하기 전까지 초안을 유지하고 입력 폼을 숨긴다', async () => {
        renderEditPage();
        expect(await screen.findByRole('alertdialog')).toBeVisible();
        expect(screen.queryByRole('textbox', { name: '제목' })).not.toBeInTheDocument();
        await expectDraft(savedDraft);
      });

      test('복구를 확인하면 저장한 제목과 내용을 표시한다', async () => {
        renderEditPage();
        await user.click(await screen.findByRole('button', { name: '확인' }));

        expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
        expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      });
    });

    describe('초안을 복구하지 않으면', () => {
      beforeEach(() => {
        localStorage.setItem(key, JSON.stringify(savedDraft));
      });

      test('해당 공지의 수정 초안만 삭제한다', async () => {
        const otherKey = 'notice-99-edit';
        localStorage.setItem(otherKey, JSON.stringify(savedDraft));
        renderEditPage();
        const cancel = await screen.findByRole('button', { name: '취소' });
        await expectDraft(savedDraft);

        await user.click(cancel);
        await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
        expect(localStorage.getItem(otherKey)).toBe(JSON.stringify(savedDraft));
      });

      test('기존 공지 정보를 표시한다', async () => {
        renderEditPage();
        await user.click(await screen.findByRole('button', { name: '취소' }));
        await expectOriginalForm();
      });

      test('기존 공지에 새로 입력한 값을 반영해 초안을 저장한다', async () => {
        renderEditPage();
        await user.click(await screen.findByRole('button', { name: '취소' }));
        await user.type(screen.getByRole('textbox', { name: '제목' }), ' 수정');

        await expectDraft({ ...original, title: original.title + ' 수정' });
      });
    });

    test('빈 초안으로 만들면 저장소에서 초안을 제거된다', async () => {
      localStorage.setItem(key, JSON.stringify(emptyDraft));
      renderEditPage();

      await expectOriginalForm();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    });

    test('잘못된 형식의 초안은 복구하지 않고 기존 공지 정보를 표시한다', async () => {
      localStorage.setItem(key, '{broken json');
      renderEditPage();

      await expectOriginalForm();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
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
