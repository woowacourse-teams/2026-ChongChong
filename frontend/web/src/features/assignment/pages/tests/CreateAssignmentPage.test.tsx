import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { testImageDraft } from '../../../../test/imageDraft';
import { invalidInputResponse } from '../../../../mocks/errors';
import { clearAccessToken, setAccessToken } from '../../../login/accessToken';
import { memberTable } from '../../../member/mocks/db';
import { userTable } from '../../../user/mocks/db';
import {
  nextMonthDate,
  selectDateTime,
} from '../../components/AssignmentFormSteps/tests/fixtures/assignmentSteps';
import CreateAssignmentPage from '../CreateAssignmentPage';
import {
  savedDraft,
  mockFormRequests,
  renderForm,
  restoreDraft,
  advanceToVisibility,
  expectDraft,
} from './utils/AssignmentFormTestUtils';

const key = 'assignment-create';
function renderPage() {
  return renderForm(<CreateAssignmentPage />, '/studies/1/assignments/create');
}

describe('과제 생성 폼 통합', () => {
  beforeEach(async () => {
    localStorage.clear();
    mockFormRequests();

    const leader = { id: 1, name: '리더', profileImage: null };
    await userTable.create(leader);
    await memberTable.create({ ...leader, studyId: 1, userId: leader.id, role: 'LEADER' });
    await memberTable.create({
      id: 2,
      name: '멤버',
      profileImage: null,
      studyId: 1,
      userId: 2,
      role: 'MEMBER',
    });
    setAccessToken(String(leader.id));
  });

  afterEach(() => {
    clearAccessToken();
    localStorage.clear();
  });

  describe('이미지 초안 저장과 복구', () => {
    testImageDraft({ key, savedDraft, renderPage: () => renderPage().user });
  });

  describe('초안이 없으면', () => {
    test('첫 단계의 모든 입력란과 첨부 파일 목록이 비어 있다', async () => {
      renderPage();
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue('');
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
    });

    test('초안 복구 모달이 등장하지 않는다', async () => {
      renderPage();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    test('비어있는 상태를 바로 저장소에 저장하지 않는다', () => {
      renderPage();
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  test('입력을 저장소 초안에 동기화 시킨다', async () => {
    const { user } = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });
    await user.type(title, '작');
    await expectDraft(key, { title: '작' });

    await user.type(title, '성');
    await expectDraft(key, { title: '작성' });

    await user.keyboard('{Backspace}');
    await expectDraft(key, { title: '작' });

    await user.type(title, '업');
    await expectDraft(key, { title: '작업' });
  });

  test('복구한 초안으로 과제 생성에 성공하면 초안을 삭제한다', async () => {
    localStorage.setItem(key, JSON.stringify({ ...savedDraft }));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: '확인' }));
    await user.click(await screen.findByRole('button', { name: '다음' }));
    await screen.findByRole('heading', { name: '과제 일정을 정해주세요' });
    await user.click(screen.getByRole('button', { name: '다음' }));
    await screen.findByRole('checkbox', { name: '멤버' });
    await user.click(screen.getByRole('button', { name: '다음' }));
    await expectDraft(key, { title: savedDraft.title });
    await user.click(screen.getByRole('button', { name: '과제 만들기' }));
    await waitFor(() => {
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  test('입력을 빈 초기값으로 되돌리면 초안을 삭제한다', async () => {
    const { user } = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });
    const content = screen.getByRole('textbox', { name: '내용' });
    const submissionMethod = screen.getByRole('textbox', { name: '제출 방법' });

    await user.type(title, savedDraft.title);
    await user.type(content, savedDraft.content);
    await user.type(submissionMethod, savedDraft.submissionMethod);
    await expectDraft(key, {
      title: savedDraft.title,
      content: savedDraft.content,
      submissionMethod: savedDraft.submissionMethod,
    });

    await user.clear(title);
    await user.clear(content);
    await expectDraft(key, {
      title: '',
      content: '',
      submissionMethod: savedDraft.submissionMethod,
    });

    await user.clear(submissionMethod);
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
  });

  test('복원한 초안을 변경했다가 되돌리면 저장소에도 원래 값이 반영된다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: '확인' }));

    const title = await screen.findByRole('textbox', { name: '제목' });

    await user.clear(title);
    await user.type(title, '복원 후 변경한 제목');
    await expectDraft(key, { ...savedDraft, title: '복원 후 변경한 제목' });

    await user.clear(title);
    await user.type(title, savedDraft.title);
    await expectDraft(key, savedDraft);
  });

  describe('퍼널 내부에서 단계를 이동하면', () => {
    async function fillSteps() {
      const { user } = renderPage();
      const title = await screen.findByRole('textbox', { name: '제목' });
      const content = screen.getByRole('textbox', { name: '내용' });
      const method = screen.getByRole('textbox', { name: '제출 방법' });
      await user.type(title, savedDraft.title);
      await user.type(content, savedDraft.content);
      await user.type(method, savedDraft.submissionMethod);
      await user.click(screen.getByRole('button', { name: '다음' }));

      await user.click(await screen.findByRole('button', { name: '마감 시각' }));
      await selectDateTime(user, 20);
      await user.click(screen.getByRole('button', { name: '리마인드 시각' }));
      await selectDateTime(user, 10);
      await user.click(screen.getByRole('button', { name: '다음' }));

      await user.click(await screen.findByRole('checkbox', { name: '리더 (나)' }));
      await user.click(screen.getByRole('button', { name: '다음' }));
      await user.click(await screen.findByRole('radio', { name: '제출한 사람과 리더만' }));
      return user;
    }

    test('이전 단계로 돌아가도 입력값이 유지된다', async () => {
      const user = await fillSteps();

      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      expect(await screen.findByRole('checkbox', { name: '멤버' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: '리더 (나)' })).not.toBeChecked();

      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      expect(await screen.findByRole('button', { name: '마감 시각' })).toHaveTextContent(
        `${nextMonthDate(20).label} 15:30`,
      );
      expect(screen.getByRole('list', { name: '등록한 리마인드 시각' })).toHaveTextContent(
        `${nextMonthDate(10).label} 15:30`,
      );

      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
        savedDraft.submissionMethod,
      );
    });

    test('다시 다음 단계로 이동해도 선택한 공개 범위가 유지된다', async () => {
      const user = await fillSteps();

      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      await screen.findByRole('checkbox', { name: '멤버' });
      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      await screen.findByRole('button', { name: '마감 시각' });
      await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
      await screen.findByRole('textbox', { name: '제목' });
      await advanceToVisibility(user);

      expect(screen.getByRole('radio', { name: '제출한 사람과 리더만' })).toBeChecked();
    });

    test('이전 단계로 돌아가도 초안 복구 모달이 나타나지 않는다', async () => {
      const user = await fillSteps();

      for (const name of [
        '누가 과제를 제출하나요?',
        '과제 일정을 정해주세요',
        '어떤 과제를 함께 할까요?',
      ]) {
        await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
        await screen.findByRole('heading', { name });
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      }
    });
  });

  describe('초안을 복구하면', () => {
    beforeEach(() => {
      localStorage.setItem(key, JSON.stringify(savedDraft));
    });

    test('첫 단계부터 시작한다', async () => {
      const { user } = renderPage();
      await restoreDraft(user);

      expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
        savedDraft.submissionMethod,
      );
    });

    test('다음 단계 입력값들도 복원된다', async () => {
      const { user } = renderPage();
      await restoreDraft(user);

      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(await screen.findByRole('button', { name: '마감 시각' })).toHaveTextContent(
        '2999년 12월 20일 15:30',
      );
      expect(screen.getByRole('list', { name: '등록한 리마인드 시각' })).toHaveTextContent(
        '2999년 12월 10일 15:30',
      );

      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(await screen.findByRole('checkbox', { name: '멤버' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: '리더 (나)' })).not.toBeChecked();

      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(await screen.findByRole('radio', { name: '제출한 사람과 리더만' })).toBeChecked();
      await expectDraft(key, savedDraft);
    });
  });

  describe('초안을 복구하지 않으면', () => {
    beforeEach(() => {
      localStorage.setItem(key, JSON.stringify(savedDraft));
    });

    test('저장된 초안이 사라진다', async () => {
      const { user } = renderPage();
      const cancel = await screen.findByRole('button', { name: '취소' });
      await expectDraft(key, savedDraft);

      await user.click(cancel);
      await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    });

    test('첫 단계부터 빈 상태로 시작한다', async () => {
      const { user } = renderPage();
      await user.click(await screen.findByRole('button', { name: '취소' }));

      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue('');
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
    });
  });

  test('과제 생성에 실패해도 저장된 초안은 유지한다', async () => {
    server.use(http.post(`${API_URL}/studies/:studyId/assignments`, () => HttpResponse.error()));
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '과제 만들기' }));
    expect(await screen.findByRole('status', {}, { timeout: 3000 })).toHaveTextContent(
      '과제를 생성하는데 실패했습니다.',
    );
    await expectDraft(key, savedDraft);
  });

  test('잘못된 형식의 초안은 복원하지 않고 초기 폼을 표시한다', async () => {
    localStorage.setItem(key, '{broken json');
    renderPage();
    expect(await screen.findByRole('textbox', { name: '제목' })).toBeVisible();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('내용 필드 오류가 발생하면 해당 단계로 돌아가 입력값과 오류를 표시한다', async () => {
    server.use(
      http.post(`${API_URL}/studies/:studyId/assignments`, () =>
        invalidInputResponse([{ field: 'title', code: 'INVALID', reason: '제목을 확인해주세요.' }]),
      ),
    );
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '과제 만들기' }));
    expect(await screen.findByText('제목을 확인해주세요.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
    await expectDraft(key, { title: savedDraft.title });
  });
});
