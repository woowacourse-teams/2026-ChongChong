export interface DraftFormStorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  clear(): void;
}

export class LocalDraftFormStorage implements DraftFormStorageAdapter {
  get(key: string) {
    return localStorage.getItem(key);
  }

  set(key: string, value: string) {
    localStorage.setItem(key, value);
  }

  remove(key: string) {
    localStorage.removeItem(key);
  }

  clear() {
    localStorage.clear();
  }
}

export class MemoryDraftFormStorage implements DraftFormStorageAdapter {
  private readonly drafts = new Map<string, string>();

  get(key: string) {
    return this.drafts.get(key) ?? null;
  }

  set(key: string, value: string) {
    this.drafts.set(key, value);
  }

  remove(key: string) {
    this.drafts.delete(key);
  }

  clear() {
    this.drafts.clear();
  }
}

export const draftFormStorage = new LocalDraftFormStorage();
