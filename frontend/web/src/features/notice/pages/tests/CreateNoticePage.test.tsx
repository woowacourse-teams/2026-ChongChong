import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, Route, RouterProvider, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { API_URL } from '../../../../../config';
import { invalidInputResponse } from '../../../../mocks/errors';
import { server } from '../../../../mocks/msw-node';
import {
  expectDraft as expectStoredDraft,
  expectNoDraft,
  readDraft,
  saveCorruptedDraft,
  saveDraft,
} from '../../../../test/draft';
import { testImageDraft } from '../../../../test/imageDraft';
import { createTextWithLength, insertTextInMiddle } from '../../../../test/input';
import { memberTable } from '../../../member/mocks/db';
import { userTable } from '../../../user/mocks/db';
import type { NoticeDraft } from '../../schema';
import { createWrapper, login, logout } from '../../../../test/render';
import CreateNoticePage from '../CreateNoticePage';
import { ToastProvider } from '../../../../shared/providers/ToastProvider';

describe('공지 생성 폼', () => {
  const key = '1-10-notice-create';
  const leader = { id: 1, name: '리더', profileImage: null };
  let user: ReturnType<typeof userEvent.setup>;

  afterEach(logout);

  beforeEach(async () => {
    await userTable.create(leader);
    login(leader.name);
    user = userEvent.setup();
  });

  function renderCreatePage() {
    return render(
      <Routes>
        <Route path="studies/:studyId/notices/create" element={<CreateNoticePage />} />
      </Routes>,
      { wrapper: createWrapper({ initialEntries: ['/studies/10/notices/create'] }) },
    );
  }

  describe('공지 생성 초안 복원', () => {
    const emptyDraft = { title: '', content: '', attachments: [] };
    const savedDraft = {
      title: '스터디 일정 안내',
      content: '이번 주는 토요일에 진행합니다.',
      attachments: [],
    };

    async function expectDraft(expected: Partial<NoticeDraft>) {
      await expectStoredDraft(key, expected);
    }

    async function expectEmptyForm() {
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('');
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
      expect(screen.queryByRole('list', { name: '등록한 리마인드 시각' })).not.toBeInTheDocument();
    }

    async function restoreDraft() {
      saveDraft(key, savedDraft);
      renderCreatePage();
      await user.click(await screen.findByRole('button', { name: '확인' }));
    }

    describe('이미지 초안 저장과 복구', () => {
      testImageDraft({
        key,
        savedDraft,
        renderPage: () => {
          renderCreatePage();
          return user;
        },
      });
    });

    describe('초안이 없으면', () => {
      test('모든 입력란과 첨부 파일 목록이 비어 있다', async () => {
        renderCreatePage();
        await expectEmptyForm();
      });

      test('초안 복구 모달이 나타나지 않는다', async () => {
        renderCreatePage();
        await screen.findByRole('textbox', { name: '제목' });
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      });

      test('빈 초기값을 저장소에 저장하지 않는다', async () => {
        renderCreatePage();
        await screen.findByRole('textbox', { name: '제목' });
        expect(readDraft(key)).toBeNull();
      });
    });

    test('제목과 내용을 입력하거나 지울 때마다 저장소의 초안을 갱신한다', async () => {
      renderCreatePage();
      const title = await screen.findByRole('textbox', { name: '제목' });
      const content = screen.getByRole('textbox', { name: '내용' });

      await user.type(title, '공');
      await expectDraft({ title: '공' });
      await user.type(title, '지');
      await expectDraft({ title: '공지' });
      await user.type(content, '일정');
      await expectDraft({ title: '공지', content: '일정', attachments: [] });
      await user.keyboard('{Backspace}');
      await expectDraft({ title: '공지', content: '일' });
      await user.type(content, '시');
      await expectDraft({ title: '공지', content: '일시' });
    });

    test('복구한 초안으로 공지 생성에 성공하면 초안을 삭제한다', async () => {
      await memberTable.create({ ...leader, studyId: 10, userId: leader.id, role: 'LEADER' });
      await restoreDraft();
      await expectDraft(savedDraft);

      await user.click(screen.getByRole('button', { name: '공지 올리기' }));

      await expectNoDraft(key);
    });

    test('복구한 제목과 내용을 모두 지우면 초안을 삭제한다', async () => {
      await restoreDraft();

      await user.clear(screen.getByRole('textbox', { name: '제목' }));
      await expectDraft({ title: '', content: savedDraft.content });
      await user.clear(screen.getByRole('textbox', { name: '내용' }));
      await expectNoDraft(key);
    });

    test('복구한 초안을 변경했다가 되돌리면 저장소에도 원래 값이 반영된다', async () => {
      await restoreDraft();
      const title = await screen.findByRole('textbox', { name: '제목' });

      await user.type(title, '!');
      await expectDraft({ ...savedDraft, title: savedDraft.title + '!' });
      await user.keyboard('{Backspace}');
      await expectDraft(savedDraft);
    });

    describe('저장된 초안이 있으면', () => {
      beforeEach(() => {
        saveDraft(key, savedDraft);
      });

      test('복구 여부를 선택하기 전까지 초안을 유지하고 입력 폼을 숨긴다', async () => {
        renderCreatePage();
        expect(await screen.findByRole('alertdialog')).toBeVisible();
        expect(screen.queryByRole('textbox', { name: '제목' })).not.toBeInTheDocument();
        await expectDraft(savedDraft);
      });

      test('복구를 확인하면 저장한 제목과 내용을 표시한다', async () => {
        renderCreatePage();
        await user.click(await screen.findByRole('button', { name: '확인' }));

        expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
        expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      });
    });

    describe('초안을 복구하지 않으면', () => {
      beforeEach(() => {
        saveDraft(key, savedDraft);
      });

      test('공지 생성 초안만 삭제한다', async () => {
        const editKey = '1-10-notice-99-edit';
        saveDraft(editKey, savedDraft);
        renderCreatePage();
        await expectDraft(savedDraft);
        await user.click(await screen.findByRole('button', { name: '취소' }));

        await expectNoDraft(key);
        expect(readDraft(editKey)).toEqual(savedDraft);
      });

      test('빈 상태로 시작한다', async () => {
        renderCreatePage();
        await user.click(await screen.findByRole('button', { name: '취소' }));
        await expectEmptyForm();
      });

      test('새로 입력한 값만 초안에 저장한다', async () => {
        renderCreatePage();
        await user.click(await screen.findByRole('button', { name: '취소' }));
        await user.type(await screen.findByRole('textbox', { name: '제목' }), '새 제목');

        await expectDraft({ ...emptyDraft, title: '새 제목' });
      });
    });

    test('비어있는 초안은 저장소에서 삭제된다', async () => {
      saveDraft(key, emptyDraft);
      renderCreatePage();

      await expectEmptyForm();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await expectNoDraft(key);
    });

    test('잘못된 형식의 초안은 복구하지 않고 빈 폼을 표시한다', async () => {
      saveCorruptedDraft(key);
      renderCreatePage();

      await expectEmptyForm();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
  });

  test('제목 빈 값에서 100자 제한을 초과한 값이 전달되면 빈 값을 유지한다', async () => {
    renderCreatePage();

    const titleInput = await screen.findByRole('textbox', { name: '제목' });
    fireEvent.change(titleInput, {
      target: { value: createTextWithLength(101) },
    });

    expect(titleInput).toHaveValue('');
  });

  test('제목이 100자일 때 중간에 글자를 삽입해도 기존 값을 유지한다', async () => {
    renderCreatePage();

    const titleInput = await screen.findByRole('textbox', { name: '제목' });
    const originalValue = createTextWithLength(100);
    fireEvent.change(titleInput, { target: { value: originalValue } });
    expect(titleInput).toHaveValue(originalValue);

    insertTextInMiddle(titleInput, originalValue);

    expect(titleInput).toHaveValue(originalValue);
  });

  test('제목의 중간 삽입 결과가 100자 이하면 입력을 반영한다', async () => {
    renderCreatePage();

    const titleInput = await screen.findByRole('textbox', { name: '제목' });
    const originalValue = createTextWithLength(99);
    fireEvent.change(titleInput, { target: { value: originalValue } });
    expect(titleInput).toHaveValue(originalValue);

    const insertedValue = insertTextInMiddle(titleInput, originalValue);

    expect(titleInput).toHaveValue(insertedValue);
  });

  test('내용 빈 값에서 10000자 제한을 초과한 값이 전달되면 빈 값을 유지한다', async () => {
    renderCreatePage();

    const contentInput = await screen.findByRole('textbox', { name: '내용' });
    fireEvent.change(contentInput, {
      target: { value: createTextWithLength(10001) },
    });

    expect(contentInput).toHaveValue('');
  });

  test('내용이 10000자일 때 중간에 글자를 삽입해도 기존 값을 유지한다', async () => {
    renderCreatePage();

    const contentInput = await screen.findByRole('textbox', { name: '내용' });
    const originalValue = createTextWithLength(10000);
    fireEvent.change(contentInput, { target: { value: originalValue } });
    expect(contentInput).toHaveValue(originalValue);

    insertTextInMiddle(contentInput, originalValue);

    expect(contentInput).toHaveValue(originalValue);
  });

  test('내용의 중간 삽입 결과가 10000자 이하면 입력을 반영한다', async () => {
    renderCreatePage();

    const contentInput = await screen.findByRole('textbox', { name: '내용' });
    const originalValue = createTextWithLength(9999);
    fireEvent.change(contentInput, { target: { value: originalValue } });
    expect(contentInput).toHaveValue(originalValue);

    const insertedValue = insertTextInMiddle(contentInput, originalValue);

    expect(contentInput).toHaveValue(insertedValue);
  });

  test('필드 에러가 발생하면 각 필드의 에러 메시지를 표시한다', async () => {
    server.use(
      http.post(`${API_URL}/studies/:studyId/notices`, () =>
        invalidInputResponse([
          { field: 'title', code: 'INVALID', reason: '제목이 이상해요' },
          { field: 'content', code: 'INVALID', reason: '내용이 이상해요' },
        ]),
      ),
    );

    renderCreatePage();

    await user.type(await screen.findByRole('textbox', { name: '제목' }), '공지 제목');
    await user.type(await screen.findByRole('textbox', { name: '내용' }), '공지 내용');
    await user.click(screen.getByRole('button', { name: '공지 올리기' }));

    expect(await screen.findByText('제목이 이상해요')).toBeInTheDocument();
    expect(await screen.findByText('내용이 이상해요')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('스터디 리더가 아니면 공지 생성 권한 안내를 토스트로 표시한다', async () => {
    server.use(
      http.post(`${API_URL}/studies/:studyId/notices`, () =>
        HttpResponse.json(
          { code: 'ACCESS_DENIED', message: '요청한 작업을 수행할 권한이 없습니다.' },
          { status: 403 },
        ),
      ),
    );
    renderCreatePage();

    await user.type(await screen.findByRole('textbox', { name: '제목' }), '스터디 일정 안내');
    await user.type(
      screen.getByRole('textbox', { name: '내용' }),
      '이번 주는 토요일에 진행합니다.',
    );
    await user.click(screen.getByRole('button', { name: '공지 올리기' }));

    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('요청한 작업을 수행할 권한이 없습니다.');
    expect(toast).toBeVisible();
  });

  test('네트워크 에러가 발생하면 공지 생성 실패 안내를 토스트로 표시한다', async () => {
    server.use(http.post(`${API_URL}/studies/:studyId/notices`, () => HttpResponse.error()));
    renderCreatePage();

    await user.type(await screen.findByRole('textbox', { name: '제목' }), '스터디 일정 안내');
    await user.type(
      screen.getByRole('textbox', { name: '내용' }),
      '이번 주는 토요일에 진행합니다.',
    );
    await user.click(screen.getByRole('button', { name: '공지 올리기' }));

    const toast = await screen.findByRole('status', {}, { timeout: 3000 });
    expect(toast).toHaveTextContent('공지 생성에 실패했습니다.');
    expect(toast).toBeVisible();
    expect(screen.getByRole('textbox', { name: '제목' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: '내용' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('스터디 일정 안내');
    expect(readDraft(key)).toMatchObject({
      title: '스터디 일정 안내',
      content: '이번 주는 토요일에 진행합니다.',
    });
  });

  test('발행 후 상세 페이지를 불러오는 동안 입력과 재제출을 막고 초안을 다시 저장하지 않는다', async () => {
    const createRequest = jest.fn();
    server.use(
      http.post(`${API_URL}/studies/:studyId/notices`, () => {
        createRequest();
        return HttpResponse.json({ noticeId: 999 }, { status: 201 });
      }),
    );

    let finishDetailLoad: () => void = () => {};
    const detailLoaded = new Promise<void>((resolve) => {
      finishDetailLoad = resolve;
    });
    const loadDetail = jest.fn(async () => {
      await detailLoaded;
      return { Component: () => <div>공지 상세</div> };
    });
    const router = createMemoryRouter(
      [
        { path: '/studies/:studyId/notices/create', element: <CreateNoticePage /> },
        { path: '/studies/:studyId/notices/:noticeId', lazy: loadDetail },
      ],
      { initialEntries: ['/studies/10/notices/create'] },
    );

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const title = await screen.findByRole('textbox', { name: '제목' });
    const content = screen.getByRole('textbox', { name: '내용' });
    await user.type(title, '공지 제목');
    await user.type(content, '공지 내용');
    const submitButton = screen.getByRole('button', { name: '공지 올리기' });
    await user.click(submitButton);

    await waitFor(() => expect(loadDetail).toHaveBeenCalled());
    expect(readDraft(key)).toBeNull();
    expect(title).toBeDisabled();
    expect(content).toBeDisabled();
    expect(submitButton).toBeDisabled();
    await user.type(title, '!');
    await user.type(content, '!');
    await user.click(submitButton);
    expect(createRequest).toHaveBeenCalledTimes(1);

    finishDetailLoad();
    expect(await screen.findByText('공지 상세')).toBeInTheDocument();
    expect(readDraft(key)).toBeNull();
  });
});
