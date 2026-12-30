import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { invalidInputResponse } from '../../../../mocks/errors';
import EditAssignmentPage from '../EditAssignmentPage';
import {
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
  beforeEach(() => {
    localStorage.clear();
    mockFormRequests();
  });
  afterEach(() => localStorage.clear());

  test('초안 없이 접근하면 초기값을 표시하고 초안을 저장하지 않는다', async () => {
    renderPage();
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 과제');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(localStorage.getItem(key)).toBeNull();
  });

  test('첫 단계부터 제출하면 페이지의 성공 콜백이 초안을 삭제하고 상세로 이동한다', async () => {
    server.use(
      http.patch(
        `${API_URL}/studies/:studyId/assignments/:assignmentId`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    localStorage.setItem(key, JSON.stringify({ ...savedDraft }));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: '확인' }));
    await user.click(await screen.findByRole('button', { name: '다음' }));
    await screen.findByRole('heading', { name: '과제 일정을 정해주세요' });
    await user.click(screen.getByRole('button', { name: '다음' }));
    await screen.findByRole('checkbox', { name: '멤버' });
    await user.click(screen.getByRole('button', { name: '다음' }));
    await expectDraft(key, { title: savedDraft.title });
    await user.click(screen.getByRole('button', { name: '과제 수정하기' }));
    expect(await screen.findByText('저장된 과제 상세')).toBeVisible();
    expect(localStorage.getItem(key)).toBeNull();
  });

  test('내용 입력을 초안에 저장한다', async () => {
    const { user } = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });
    await user.clear(title);
    await user.type(title, '작성 중인 제목');
    await expectDraft(key, { title: '작성 중인 제목' });
  });

  test('서버 초기값을 변경했다가 되돌리면 초안도 초기값으로 갱신하고 재방문 시 복원한다', async () => {
    const first = renderPage();
    const title = await screen.findByRole('textbox', { name: '제목' });
    expect(title).toHaveValue('기존 과제');
    expect(localStorage.getItem(key)).toBeNull();

    await first.user.clear(title);
    await first.user.type(title, '변경한 제목');
    await expectDraft(key, { title: '변경한 제목' });

    await first.user.clear(title);
    await first.user.type(title, '기존 과제');
    await expectDraft(key, {
      title: '기존 과제',
      content: '기존 내용',
      submissionMethod: '파일 제출',
    });

    first.unmount();
    const second = renderPage();
    await second.user.click(await screen.findByRole('button', { name: '확인' }));
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 과제');
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('기존 내용');
    expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue('파일 제출');
  });

  test('복원한 초안을 변경했다가 되돌리면 복원 당시 값으로 갱신하고 재방문 시 복원한다', async () => {
    const initialDraft = { ...savedDraft };
    localStorage.setItem(key, JSON.stringify(initialDraft));
    const first = renderPage();
    await first.user.click(await screen.findByRole('button', { name: '확인' }));
    const title = await screen.findByRole('textbox', { name: '제목' });
    expect(title).toHaveValue(savedDraft.title);

    await first.user.clear(title);
    await first.user.type(title, '복원 후 변경한 제목');
    await expectDraft(key, { ...initialDraft, title: '복원 후 변경한 제목' });

    await first.user.clear(title);
    await first.user.type(title, savedDraft.title);
    await expectDraft(key, initialDraft);

    first.unmount();
    const second = renderPage();
    await second.user.click(await screen.findByRole('button', { name: '확인' }));
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
    expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
      savedDraft.submissionMethod,
    );
    await expectDraft(key, initialDraft);
  });

  test('확인하면 첫 단계부터 시작하고 다음 단계의 공개 범위도 복원한다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    expect(screen.getByRole('radio', { name: '제출한 사람과 리더만' })).toBeChecked();
    await expectDraft(key, savedDraft);
  });

  test('취소하면 초안을 삭제하고 첫 단계의 초기값을 표시한다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    localStorage.setItem('assignment-99-edit', JSON.stringify(savedDraft));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: '취소' }));
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 과제');
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('assignment-99-edit')).not.toBeNull();
  });

  test('복원한 모든 단계의 값을 전송하고 성공하면 초안을 삭제한다', async () => {
    const capture = jest.fn();
    server.use(
      http.patch(`${API_URL}/studies/:studyId/assignments/:assignmentId`, async ({ request }) => {
        capture(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '과제 수정하기' }));
    await waitFor(() =>
      expect(capture).toHaveBeenCalledWith({
        title: savedDraft.title,
        content: savedDraft.content,
        submissionMethod: savedDraft.submissionMethod,
        closeAt: savedDraft.closeAt,
        remindAts: savedDraft.remindAts,
        submitterIds: [2],
        submissionVisibility: 'LEADER_ONLY',
        attachmentFileIds: [],
      }),
    );
    expect(await screen.findByText('저장된 과제 상세')).toBeVisible();
    expect(localStorage.getItem(key)).toBeNull();
  });

  test('저장 실패 시 마지막 단계와 초안을 유지한다', async () => {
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
    expect(screen.getByRole('radio', { name: '제출한 사람과 리더만' })).toBeChecked();
    await expectDraft(key, savedDraft);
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
  test('복원한 퍼널에서 뒤로 이동하면 각 단계의 입력값을 유지하고 모달을 다시 띄우지 않는다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const { user } = renderPage();
    await restoreDraft(user);
    await advanceToVisibility(user);
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(await screen.findByRole('checkbox', { name: '멤버' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '리더 (나)' })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(await screen.findByRole('button', { name: '마감 시각' })).toHaveTextContent(
      '2999년 12월 20일 15:30',
    );
    expect(screen.getByRole('list', { name: '등록한 리마인드 시각' })).toHaveTextContent(
      '2999년 12월 10일 15:30',
    );
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(savedDraft.content);
    expect(screen.getByRole('textbox', { name: '제출 방법' })).toHaveValue(
      savedDraft.submissionMethod,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await expectDraft(key, { ...savedDraft });
  });

  test('잘못된 형식의 초안은 복원하지 않고 초기 폼을 표시한다', async () => {
    localStorage.setItem(key, '{broken json');
    renderPage();
    expect(await screen.findByRole('textbox', { name: '제목' })).toBeVisible();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('마지막 단계에서 재마운트 후 취소하면 첫 단계로 돌아가고 초안을 삭제한다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const first = renderPage();
    await restoreDraft(first.user);
    await advanceToVisibility(first.user);
    first.unmount();
    const { user } = renderForm(<EditAssignmentPage />, '/studies/1/assignments/10/edit', true);
    await user.click(await screen.findByRole('button', { name: '취소' }));
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('기존 과제');
    expect(localStorage.getItem(key)).toBeNull();
    expect(window.history.state.idx).toBe(0);
  });

  test('마지막 단계에서 재마운트 후 복원하면 첫 단계로 돌아가고 뒤로가기는 목록으로 이동한다', async () => {
    localStorage.setItem(key, JSON.stringify(savedDraft));
    const first = renderForm(<EditAssignmentPage />, '/studies/1/assignments');
    await first.user.click(screen.getByRole('link', { name: '과제 수정' }));
    await restoreDraft(first.user);
    await advanceToVisibility(first.user);
    first.unmount();

    const { user } = renderForm(<EditAssignmentPage />, '/studies/1/assignments/10/edit', true);
    await restoreDraft(user);
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(savedDraft.title);
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(await screen.findByText('과제 목록')).toBeVisible();
    await expectDraft(key, savedDraft);
  });

  test('이전 형식의 초안에 단계가 있어도 첫 단계에서 복원하고 이후 저장에서는 단계를 제외한다', async () => {
    localStorage.setItem(key, JSON.stringify({ ...savedDraft, step: '공개여부' }));
    const { user } = renderPage();
    await restoreDraft(user);
    const title = screen.getByRole('textbox', { name: '제목' });
    expect(title).toHaveValue(savedDraft.title);
    await user.type(title, ' 변경');
    await expectDraft(key, { title: savedDraft.title + ' 변경' });
    expect(JSON.parse(localStorage.getItem(key)!)).not.toHaveProperty('step');
  });

  test('빈 초안은 모달 없이 제거한다', async () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        ...savedDraft,
        title: '',
        content: '',
        submissionMethod: '',
        closeAt: '',
        remindAts: [],
        submitterIds: undefined,
        submissionVisibility: 'ALL_STUDY_MEMBERS',
      }),
    );
    renderPage();
    await screen.findByRole('textbox', { name: '제목' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
  });
});
