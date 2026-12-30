import { waitFor } from '@testing-library/react';
import { draftFormStorage } from '../shared/modules/draft-form/DraftFormStorageAdapter';

export function saveDraft(key: string, draft: object) {
  draftFormStorage.set(key, JSON.stringify(draft));
}

export function saveCorruptedDraft(key: string) {
  draftFormStorage.set(key, '{broken json');
}

export function readDraft(key: string): unknown {
  const value = draftFormStorage.get(key);
  return value === null ? null : JSON.parse(value);
}

export async function expectDraft(key: string, expected: object) {
  await waitFor(() => expect(readDraft(key)).toMatchObject(expected));
}

export async function expectNoDraft(key: string) {
  await waitFor(() => expect(draftFormStorage.get(key)).toBeNull());
}
