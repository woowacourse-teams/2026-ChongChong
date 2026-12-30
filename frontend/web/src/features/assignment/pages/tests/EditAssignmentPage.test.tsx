import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { invalidInputResponse } from '../../../../mocks/errors';
import { clearAccessToken, setAccessToken } from '../../../login/accessToken';
import { memberTable } from '../../../member/mocks/db';
import { userTable } from '../../../user/mocks/db';
import { assignmentTable } from '../../mocks/db';
import EditAssignmentPage from '../EditAssignmentPage';
import {
  original,
  savedDraft,
  mockFormRequests,
  renderForm,
  restoreDraft,
  advanceToVisibility,
  expectDraft,
} from './utils/AssignmentFormTestUtils';

const key = 'assignment-10-edit';
function renderPage() {
  return renderForm(<EditAssignmentPage />, '/studies/1/assignments/10/edit');
}

describe('과제 수정 폼 통합', () => {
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
    await assignmentTable.create({
      id: original.id,
      studyId: 1,
      title: original.title,
      content: original.content,
      submissionMethod: original.submissionMethod,
      closeAt: original.closeAt,
      remindAts: original.remindAts,
      submissionTarget: 'MEMBERS_AND_LEADER',
      submissionVisibility: 'ALL_STUDY_MEMBERS',
      completeUserIds: [],
      attachmentFileIds: [],
    });
    setAccessToken(String(leader.id));
  });

  afterEach(() => {
    clearAccessToken();
    localStorage.clear();
  });

  describe('초안이 없으면', () => {
    test('첫 단계의 모든 입력란에 기존 과제 정보를 표시한다', async () => {
      renderPage();

      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(original.title);
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(original.content);
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
        original.submissionMethod,
      );
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
    });

    test('초안 복구 모달이 등장하지 않는다', async () => {
      renderPage();
      await screen.findByRole('textbox', { name: '제목' });
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    test('기존 과제 정보를 바로 저장소에 저장하지 않는다', async () => {
      renderPage();
      await screen.findByRole('textbox', { name: '제목' });
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  test('입력을 저장소 초안에 동기화한다', async () => {
    const { user } = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });

    await user.clear(title);
    await expectDraft(key, { title: '' });

    await user.type(title, '작');
    await expectDraft(key, { title: '작' });

    await user.type(title, '성');
    await expectDraft(key, { title: '작성' });

    await user.keyboard('{Backspace}');
    await expectDraft(key, { title: '작' });

    await user.type(title, '업');
    await expectDraft(key, { title: '작업' });
  });

  test('복구한 초안으로 과제 수정에 성공하면 초안을 삭제한다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();

    await restoreDraft(user);
    await advanceToVisibility(user);
    await expectDraft(key, savedDraft);

    await user.click(screen.getByRole('button', { name: '과제 수정하기' }));
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
  });

  test('입력을 서버 초기값으로 되돌리면 저장소에도 초기값이 반영된다', async () => {
    const { user } = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });
    expect(title).toHaveValue(original.title);
    expect(localStorage.getItem(key)).toBeNull();

    await user.clear(title);
    await user.type(title, '변경한 제목');
    await expectDraft(key, { title: '변경한 제목' });

    await user.clear(title);
    await user.type(title, original.title);
    await expectDraft(key, {
      title: original.title,
      content: original.content,
      submissionMethod: original.submissionMethod,
    });
  });

  test('복원한 초안을 변경했다가 되돌리면 저장소에도 원래 값이 반영된다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);

    const title = screen.getByRole('textbox', { name: '제목' });

    await user.clear(title);
    await user.type(title, '복원 후 변경한 제목');
    await expectDraft(key, { ...savedDraft, title: '복원 후 변경한 제목' });

    await user.clear(title);
    await user.type(title, savedDraft.title);
    await expectDraft(key, savedDraft);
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

    test('첫 단계부터 기존 과제 정보를 표시한다', async () => {
      const { user } = renderPage();
      await user.click(await screen.findByRole('button', { name: '취소' }));

      expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(original.title);
      expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(original.content);
      expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
        original.submissionMethod,
      );
      expect(screen.getByRole('list', { name: '첨부 파일' })).toBeEmptyDOMElement();
    });
  });

  test('과제 수정에 실패해도 저장된 초안은 유지한다', async () => {
    server.use(
      http.patch(`${API_URL}/studies/:studyId/assignments/:assignmentId`, () =>
        HttpResponse.error(),
      ),
    );
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '과제 수정하기' }));
    expect(await screen.findByRole('status', {}, { timeout: 3000 })).toHaveTextContent(
      '과제 수정에 실패했습니다.',
    );
    await expectDraft(key, savedDraft);
  });

  test('잘못된 형식의 초안은 복원하지 않고 기존 과제 정보를 표시한다', async () => {
    localStorage.setItem(key, '{broken json');
    renderPage();
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(original.title);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('내용 필드 오류가 발생하면 해당 단계로 돌아가 입력값과 오류를 표시한다', async () => {
    server.use(
      http.patch(`${API_URL}/studies/:studyId/assignments/:assignmentId`, () =>
        invalidInputResponse([{ field: 'title', code: 'INVALID', reason: '제목을 확인해주세요.' }]),
      ),
    );
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '과제 수정하기' }));
    expect(await screen.findByText('제목을 확인해주세요.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
    await expectDraft(key, { title: savedDraft.title });
  });
});
