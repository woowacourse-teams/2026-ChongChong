import { z } from 'zod';
import { createDraftKey, draftStorage, DRAFT_TTL } from './storage';

const schema = z.object({ title: z.string() });
const data = { values: { title: '작성 중' }, attachments: [] };

beforeEach(() => localStorage.clear());

test('계정, 스터디, 폼, 수정 대상별로 복구 내용을 분리한다', () => {
  const key = createDraftKey('1', { studyId: 2, kind: 'notice', mode: 'create' });
  draftStorage.write(key, data, 100);
  expect(draftStorage.read(key, schema, 101)?.values.title).toBe('작성 중');
  for (const other of [
    createDraftKey('2', { studyId: 2, kind: 'notice', mode: 'create' }),
    createDraftKey('1', { studyId: 3, kind: 'notice', mode: 'create' }),
    createDraftKey('1', { studyId: 2, kind: 'assignment', mode: 'create' }),
    createDraftKey('1', { studyId: 2, kind: 'notice', mode: 'edit', targetId: 4 }),
  ])
    expect(draftStorage.read(other, schema, 101)).toBeNull();
});

test('저장 후 3일이 되면 삭제하고 복구하지 않는다', () => {
  draftStorage.write('draft', data, 100);
  expect(draftStorage.read('draft', schema, 100 + DRAFT_TTL - 1)).not.toBeNull();
  expect(draftStorage.read('draft', schema, 100 + DRAFT_TTL)).toBeNull();
  expect(localStorage.getItem('draft')).toBeNull();
});

test.each([
  '{invalid',
  JSON.stringify({ version: 1, savedAt: 100, values: { title: 3 }, attachments: [] }),
])('손상된 데이터는 삭제하고 호출자에게 복구 실패를 알린다', (raw) => {
  localStorage.setItem('draft', raw);
  expect(() => draftStorage.read('draft', schema, 101)).toThrow();
  expect(localStorage.getItem('draft')).toBeNull();
});

test('빈 값으로 수정한 내용도 이전 내용을 대체한다', () => {
  draftStorage.write('draft', data, 100);
  draftStorage.write('draft', { values: { title: '' }, attachments: [] }, 200);
  expect(draftStorage.read('draft', schema, 201)?.values.title).toBe('');
});
