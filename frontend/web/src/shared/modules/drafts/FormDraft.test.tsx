import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { z } from 'zod';
import { setAccessToken, clearAccessToken } from '../../../features/login/accessToken';
import { ToastProvider } from '../../providers/ToastProvider';
import FormDraft, { useDraftAutosave } from './FormDraft';
import { createDraftKey, draftStorage } from './storage';

const scope = { studyId: 2, kind: 'notice', mode: 'create' } as const;
const key = createDraftKey('1', scope);
const schema = z.object({ title: z.string(), selected: z.boolean() });
const empty = { title: '', selected: false };

function Form({ initial = empty }: { initial?: typeof empty }) {
  const [values, setValues] = useState(initial);
  const events = useDraftAutosave({ values, attachments: [] }, { selected: values.selected });
  return (
    <div {...events}>
      <input
        aria-label="제목"
        value={values.title}
        onChange={(e) => setValues({ ...values, title: e.target.value })}
      />
      <input
        aria-label="선택"
        type="checkbox"
        checked={values.selected}
        onChange={(e) => setValues({ ...values, selected: e.target.checked })}
      />
    </div>
  );
}
function setup() {
  return render(
    <ToastProvider>
      <FormDraft scope={scope} schema={schema} initialValues={empty}>
        {({ values }) => <Form initial={values} />}
      </FormDraft>
    </ToastProvider>,
  );
}
beforeEach(() => {
  localStorage.clear();
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '1' }))}.signature`);
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  clearAccessToken();
});

test('입력 중 변경은 2초 뒤 저장하고 blur는 즉시 저장한다', () => {
  setup();
  const input = screen.getByLabelText('제목');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '작성 중' } });
  act(() => jest.advanceTimersByTime(1999));
  expect(localStorage.getItem(key)).toBeNull();
  act(() => jest.advanceTimersByTime(1));
  expect(draftStorage.read(key, schema)?.values.title).toBe('작성 중');
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.blur(input);
  expect(draftStorage.read(key, schema)?.values.title).toBe('');
});

test('선택값은 포커스 없이 즉시 저장하고 변경 없으면 만료 시각을 연장하지 않는다', () => {
  setup();
  fireEvent.click(screen.getByLabelText('선택'));
  const saved = localStorage.getItem(key);
  expect(draftStorage.read(key, schema)?.values.selected).toBe(true);
  act(() => jest.advanceTimersByTime(8000));
  expect(localStorage.getItem(key)).toBe(saved);
});

test('복원 선택 전에 저장 내용을 덮어쓰지 않고 이어 쓰면 복원한다', () => {
  draftStorage.write(key, { values: { title: '이전 제목', selected: true }, attachments: [] });
  setup();
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(4000));
  expect(draftStorage.read(key, schema)?.values.title).toBe('이전 제목');
  fireEvent.click(screen.getByRole('button', { name: '이어서 작성' }));
  expect(screen.getByLabelText('제목')).toHaveValue('이전 제목');
});

test('새 작성은 이전 내용을 삭제하며 제출 성공 후 타이머가 데이터를 다시 만들지 않는다', () => {
  draftStorage.write(key, { values: { title: '이전 제목', selected: true }, attachments: [] });
  const view = setup();
  fireEvent.click(screen.getByRole('button', { name: '새로 작성' }));
  expect(screen.getByLabelText('제목')).toHaveValue('');
  expect(localStorage.getItem(key)).toBeNull();
  fireEvent.focus(screen.getByLabelText('제목'));
  fireEvent.change(screen.getByLabelText('제목'), { target: { value: '제출 내용' } });
  act(() => draftStorage.remove(key));
  act(() => jest.advanceTimersByTime(4000));
  view.unmount();
  expect(localStorage.getItem(key)).toBeNull();
});

test('손상된 복구 데이터가 있어도 새 폼을 사용할 수 있다', () => {
  localStorage.setItem(key, '{bad');
  setup();
  expect(screen.getByLabelText('제목')).toHaveValue('');
  expect(screen.getByText(/복구하지 못했어요/)).toBeInTheDocument();
});

test('다른 탭이 변경한 내용을 오래된 폼이 덮어쓰지 않는다', () => {
  setup();
  fireEvent.focus(screen.getByLabelText('제목'));
  fireEvent.change(screen.getByLabelText('제목'), { target: { value: '현재 탭' } });
  draftStorage.write(key, { values: { title: '다른 탭', selected: false }, attachments: [] });
  act(() => jest.advanceTimersByTime(2000));
  expect(draftStorage.read(key, schema)?.values.title).toBe('다른 탭');
  expect(screen.getByText(/다른 화면에서/)).toBeInTheDocument();
});

test('저장 공간이 부족해도 작성은 가능하고 저장 실패를 반복해서 알리지 않는다', () => {
  setup();
  const input = screen.getByLabelText('제목');
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '계속 작성' } });
  act(() => jest.advanceTimersByTime(2000));
  expect(screen.getByText(/작성 내용을 저장하지 못했어요/)).toBeInTheDocument();
  expect(input).toHaveValue('계속 작성');
  write.mockRestore();
  act(() => jest.advanceTimersByTime(2000));
  expect(draftStorage.read(key, schema)?.values.title).toBe('계속 작성');
});

test('계정이 바뀌면 이전 폼의 타이머는 다른 계정에 저장하지 않는다', () => {
  setup();
  fireEvent.focus(screen.getByLabelText('제목'));
  fireEvent.change(screen.getByLabelText('제목'), { target: { value: '이전 계정 내용' } });
  setAccessToken(`header.${btoa(JSON.stringify({ sub: '9' }))}.signature`);
  act(() => jest.advanceTimersByTime(2000));
  expect(localStorage.getItem(createDraftKey('9', scope))).toBeNull();
  expect(localStorage.getItem(key)).toBeNull();
});
