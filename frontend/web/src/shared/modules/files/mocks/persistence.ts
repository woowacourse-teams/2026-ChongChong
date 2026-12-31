import { fileTable } from './db';

type StoredFile = NonNullable<ReturnType<typeof fileTable.findFirst>>;
let database: IDBDatabase | undefined;

function transaction<T>(
  mode: IDBTransactionMode,
  request: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = database!.transaction('files', mode);
    const result = request(tx.objectStore('files'));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error ?? new Error('모의 파일 저장이 중단됐습니다.'));
    tx.onerror = () => reject(tx.error ?? new Error('모의 파일 저장에 실패했습니다.'));
  });
}

// 브라우저 MSW에서만 활성화한다. 실제 서비스의 초안 저장소와는 별개다.
export async function enableMockFilePersistence() {
  if (!database) {
    database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('chongchong-msw-files', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('files', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  const files: StoredFile[] = await transaction('readonly', (store) => store.getAll());
  for (const file of files) {
    if (!fileTable.findFirst((q) => q.where({ id: file.id }))) {
      await fileTable.create(file);
    }
  }
}

export async function persistMockFile(file: StoredFile) {
  if (!database || file.status !== 'COMPLETED') return;
  await transaction('readwrite', (store) => store.put({ ...file }));
}
