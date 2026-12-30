import { File } from 'node:buffer';
import { screen, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../config';
import { server } from '../mocks/msw-node';
import { fileTable } from '../shared/modules/files/mocks/db';

function image(name: string) {
  return new File(['image'], name, { type: 'image/png' });
}

const completeUrl = `${API_URL}/files/:fileId/complete`;

function uploadFailure() {
  return HttpResponse.json(
    { code: 'FILE_UPLOAD_NOT_FOUND', message: '업로드한 파일을 찾을 수 없습니다.' },
    { status: 409 },
  );
}

function holdNextUpload() {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: (fileId: number) => void;
  const requested = new Promise<number>((resolve) => {
    started = resolve;
  });
  server.use(
    http.post(
      completeUrl,
      async ({ params }) => {
        started(Number(params.fileId));
        // 보류를 해제하면 기본 MSW 핸들러가 업로드를 완료한다.
        await pending;
      },
      { once: true },
    ),
  );
  return { requested, release };
}

interface ImageDraftOptions {
  key: string;
  savedDraft: { title: string };
  renderPage: () => UserEvent;
}

export function testImageDraft({ key, savedDraft, renderPage }: ImageDraftOptions) {
  beforeEach(() => {
    jest.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${crypto.randomUUID()}`);
    jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  async function expectAttachments(ids: number[]) {
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ attachments: ids }),
    );
  }

  async function uploadCompletedImage(user: UserEvent) {
    await user.upload(await screen.findByLabelText('이미지 업로드'), image('완료.png'));
    await screen.findByText('업로드 완료');
    const file = fileTable.findFirst((q) => q.where({ originalFileName: '완료.png' }));
    if (!file) throw new Error('업로드한 이미지를 찾을 수 없습니다.');
    return file.id;
  }

  test('업로드가 완료되면 이미지 ID를 초안에 저장한다', async () => {
    const user = renderPage();
    const fileId = await uploadCompletedImage(user);
    await expectAttachments([fileId]);
  });

  test('업로드 완료 응답을 기다리는 동안에는 이미지 ID를 저장하지 않는다', async () => {
    const pending = holdNextUpload();
    const user = renderPage();
    let pendingId;
    try {
      await user.upload(await screen.findByLabelText('이미지 업로드'), image('진행중.png'));
      pendingId = await pending.requested;
      await user.type(screen.getByRole('textbox', { name: '제목' }), '작성 중');
      await expectAttachments([]);
    } finally {
      pending.release();
    }
    await screen.findByText('업로드 완료');
    await expectAttachments([pendingId]);
  });

  test('업로드에 실패한 이미지 ID는 초안에 저장하지 않는다', async () => {
    server.use(http.post(completeUrl, uploadFailure));
    const user = renderPage();
    await user.upload(await screen.findByLabelText('이미지 업로드'), image('실패.png'));
    await screen.findByText('업로드한 파일을 찾을 수 없습니다.');
    await user.type(screen.getByRole('textbox', { name: '제목' }), '작성 중');

    await expectAttachments([]);
  });

  test('완료된 이미지를 삭제하면 초안에서도 해당 ID를 제거한다', async () => {
    const user = renderPage();
    await user.type(await screen.findByRole('textbox', { name: '제목' }), '작성 중');
    const fileId = await uploadCompletedImage(user);
    await expectAttachments([fileId]);

    await user.click(screen.getByRole('button', { name: '완료.png 삭제' }));
    await expectAttachments([]);
  });

  test('업로드 상태가 서로 다른 이미지 중 완료된 이미지만 초안에 저장한다', async () => {
    const user = renderPage();
    const fileId = await uploadCompletedImage(user);
    server.use(http.post(completeUrl, uploadFailure, { once: true }));
    const input = screen.getByLabelText('이미지 업로드');
    await user.upload(input, image('실패.png'));
    await screen.findByText('업로드한 파일을 찾을 수 없습니다.');

    const pending = holdNextUpload();
    let pendingId;
    try {
      await user.upload(input, image('진행중.png'));
      pendingId = await pending.requested;
      await user.type(screen.getByRole('textbox', { name: '제목' }), '작성 중');
      await expectAttachments([fileId]);
    } finally {
      pending.release();
    }
    await expectAttachments([fileId, pendingId]);
  });

  test('복구한 이미지의 미리보기 조회가 실패해도 초안을 갱신할 때 ID를 유지한다', async () => {
    localStorage.setItem(key, JSON.stringify({ ...savedDraft, attachments: [11] }));
    server.use(
      http.get(`${API_URL}/files/11/image-url`, () => new HttpResponse(null, { status: 404 })),
    );
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: '확인' }));
    await screen.findByText(/저장된 이미지의 미리보기를 불러오지 못했어요/);

    await user.type(screen.getByRole('textbox', { name: '제목' }), '!');
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
        title: savedDraft.title + '!',
        attachments: [11],
      }),
    );
  });
}
