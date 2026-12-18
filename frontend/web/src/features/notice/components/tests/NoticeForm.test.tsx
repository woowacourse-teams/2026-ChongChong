import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NoticeForm from '../NoticeForm';

beforeEach(() => localStorage.clear());

describe('NoticeForm 테스트', () => {
  test('리마인드 시각을 등록해 제출하고 삭제해 취소할 수 있다', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(
      <NoticeForm
        storageKey="notice-10-edit"
        initialValues={{ title: '공지', content: '내용' }}
        submitLabel="수정하기"
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole('button', { name: '리마인드 시각' }));
    await user.click(screen.getByRole('button', { name: '다음' }));
    await user.click(screen.getByRole('button', { name: '완료' }));
    expect(screen.getByRole('list', { name: '등록한 리마인드 시각' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: '수정하기' }));
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ remindAts: [expect.stringMatching(/T\d{2}:\d{2}:00$/)] }),
    );

    await user.click(screen.getByRole('button', { name: /리마인드 삭제/ }));
    await user.click(screen.getByRole('button', { name: '수정하기' }));
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ remindAts: [] }));
  });

  test.each([
    ['제목', 'notice-title-field'],
    ['내용', 'notice-content-field'],
  ])('입력에 따라 글자 수가 표시된다', async (label, testId) => {
    const user = userEvent.setup();
    render(
      <NoticeForm
        storageKey="notice-10-edit"
        initialValues={{ title: '공지', content: '내용' }}
        submitLabel="수정하기"
        onSubmit={jest.fn()}
      />,
    );

    const field = within(screen.getByTestId(testId));
    const textbox = field.getByRole('textbox', { name: label });
    const countOptions = { normalizer: (text: string) => text.split('/')[0].trim() };

    expect(field.getByText(2, countOptions)).toBeVisible();
    await user.type(textbox, '공부');
    expect(field.getByText(4, countOptions)).toBeVisible();

    await user.clear(textbox);
    expect(field.getByText(0, countOptions)).toBeVisible();
    await user.type(textbox, '치킨 먹을게요');
    expect(field.getByText(7, countOptions)).toBeVisible();
  });
});

describe.each([
  ['notice-create', undefined, '', ''],
  ['notice-10-edit', { title: '서버 제목', content: '서버 내용' }, '서버 제목', '서버 내용'],
] as const)('초안 복원 확인: %s', (storageKey, initialValues, initialTitle, initialContent) => {
  function renderDraftForm() {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        title: '저장된 제목',
        content: '저장된 내용',
        attachments: [],
      }),
    );
    return render(
      <NoticeForm
        storageKey={storageKey}
        initialValues={initialValues}
        submitLabel="저장"
        onSubmit={jest.fn()}
      />,
    );
  }

  test('이미 저장된 빈 초안은 삭제하고 확인 없이 초기값으로 시작한다', () => {
    localStorage.setItem(storageKey, JSON.stringify({ title: '', content: '', attachments: [] }));
    render(
      <NoticeForm
        storageKey={storageKey}
        initialValues={initialValues}
        submitLabel="저장"
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue(initialTitle);
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  test('작성하던 내용을 모두 지우면 초안을 삭제하고 재방문 시 묻지 않는다', async () => {
    const user = userEvent.setup();
    const { unmount } = renderDraftForm();
    await user.click(screen.getByRole('button', { name: '확인' }));
    await user.clear(screen.getByRole('textbox', { name: '제목' }));
    await user.clear(screen.getByRole('textbox', { name: '내용' }));
    expect(localStorage.getItem(storageKey)).toBeNull();
    unmount();
    render(
      <NoticeForm
        storageKey={storageKey}
        initialValues={initialValues}
        submitLabel="저장"
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('확인 전에는 초안을 유지하고 확인하면 불러온다', async () => {
    const user = userEvent.setup();
    renderDraftForm();
    expect(screen.getByRole('alertdialog')).toBeVisible();
    expect(screen.queryByRole('textbox', { name: '제목' })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey)!).title).toBe('저장된 제목');
    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByRole('textbox', { name: '제목' })).toHaveValue('저장된 제목');
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('저장된 내용');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('취소하면 해당 키만 삭제하고 초기값에서 새 입력을 저장한다', async () => {
    const user = userEvent.setup();
    localStorage.setItem('unrelated-draft', 'keep');
    renderDraftForm();
    await user.click(screen.getByRole('button', { name: '취소' }));
    const title = screen.getByRole('textbox', { name: '제목' });
    expect(title).toHaveValue(initialTitle);
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(initialContent);
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(localStorage.getItem('unrelated-draft')).toBe('keep');
    await user.type(title, '새 입력');
    expect(JSON.parse(localStorage.getItem(storageKey)!).title).toBe(`${initialTitle}새 입력`);
  });
});

test.each([{ attachments: [11] }, { attachments: [], remindAts: ['2099-01-01T12:00:00'] }])(
  '첨부나 알림이 남아 있으면 빈 초안으로 삭제하지 않는다: %j',
  (values) => {
    const draft = { title: '', content: '', ...values };
    localStorage.setItem('notice-create', JSON.stringify(draft));
    render(<NoticeForm storageKey="notice-create" submitLabel="저장" onSubmit={jest.fn()} />);
    expect(screen.getByRole('alertdialog')).toBeVisible();
    expect(JSON.parse(localStorage.getItem('notice-create')!)).toEqual(draft);
  },
);
