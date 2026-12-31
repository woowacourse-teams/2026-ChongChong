import { expect, type Page } from '@playwright/test';
import { test } from '../../../../test/e2e/fixtures/auth.fixture';
import { readDraft, waitForProfileId } from '../../../../test/e2e/fixtures/draft';
import { expectImageLoaded, uploadMixedImages } from '../../../../test/e2e/fixtures/imageUploads';

const original = { title: '서버 공지 제목', content: '서버 공지 내용' };
const draft = { title: '작성 중인 제목', content: '작성 중인 내용' };

async function fillForm(page: Page, values = draft) {
  await page.getByRole('textbox', { name: '제목', exact: true }).fill(values.title);
  await page.getByRole('textbox', { name: '내용', exact: true }).fill(values.content);
}

async function expectForm(page: Page, values: typeof draft) {
  await expect(page.getByRole('textbox', { name: '제목', exact: true })).toHaveValue(values.title);
  await expect(page.getByRole('textbox', { name: '내용', exact: true })).toHaveValue(
    values.content,
  );
}

async function createStudy(page: Page, { isPublic = false } = {}) {
  await page.goto('/studies/new');
  await page.getByRole('textbox', { name: '스터디 이름' }).fill('공지 초안 테스트');
  await page.getByRole('textbox', { name: '스터디 설명' }).fill('공지 초안을 검증합니다');
  if (isPublic) await page.getByRole('switch', { name: '스터디 공개 여부' }).click();
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/studies' && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '스터디 만들기', exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { studyId } = await response.json();
  await expect(page).toHaveURL(`/studies/${studyId}`);
  return studyId as number;
}

async function openCreate(page: Page) {
  await page.getByRole('button', { name: '공지 메뉴 열기' }).click();
  await page.getByRole('link', { name: /공지 작성하기/ }).click();
}

async function openEdit(page: Page) {
  await page.getByRole('button', { name: '공지 더보기' }).click();
  await page.getByRole('menuitem', { name: '공지 수정' }).click();
}

async function createNotice(page: Page, studyId: number) {
  await page.goto(`/studies/${studyId}/notices`);
  await openCreate(page);
  await fillForm(page, original);
  const noticeId = await submitNewNotice(page, studyId);
  await page.waitForURL(`/studies/${studyId}/notices/${noticeId}`);
  return noticeId;
}

async function submitNewNotice(page: Page, studyId: number) {
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/studies/${studyId}/notices` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '공지 올리기' }).click();
  const response = await created;
  const { noticeId } = await response.json();
  return noticeId as number;
}

async function restoreDraft(page: Page, action: '확인' | '취소') {
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

test.describe('공지 생성 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    const profileId = waitForProfileId(page);
    await page.goto(`/studies/${studyId}/notices`);
    await openCreate(page);
    return {
      studyId,
      key: `${await profileId}-${studyId}-notice-create`,
      initial: { title: '', content: '' },
    };
  }

  test.describe('사용자와 스터디별 초안 분리', () => {
    async function expectEmptyForm(page: Page) {
      await expectForm(page, { title: '', content: '' });
      await expect(page.getByRole('alertdialog')).not.toBeVisible();
    }

    test('같은 사용자가 다른 스터디에서 작성한 초안은 복원 여부 모달을 표시하지 않는다', async ({
      authenticatedPage: page,
    }) => {
      await setup(page);
      await fillForm(page);

      await setup(page);

      await expectEmptyForm(page);
    });

    test('다른 사용자가 같은 스터디에서 작성한 초안은 복원 여부 모달을 표시하지 않는다', async ({
      page,
      userA,
      userB,
      login,
    }) => {
      await login(userA);
      const { studyId } = await setup(page);
      await fillForm(page);

      await login(userB);
      // 스터디 리드는 한 명이므로 두 번째 계정은 생성 URL로 직접 진입한다.
      await page.goto(`/studies/${studyId}/notices/create`);

      await expectEmptyForm(page);
    });

    test('다른 스터디에서 공지를 작성해도 기존 스터디의 초안은 유지된다', async ({
      authenticatedPage: page,
    }) => {
      const { studyId } = await setup(page);
      await fillForm(page);

      await setup(page);
      const dialog = page.getByRole('alertdialog');
      await expect(
        dialog.or(page.getByRole('textbox', { name: '제목', exact: true })),
      ).toBeVisible();
      if (await dialog.isVisible()) await restoreDraft(page, '취소');
      await fillForm(page, { ...draft, title: '별도 공지' });

      await page.goto(`/studies/${studyId}/notices`);
      await openCreate(page);
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
    });
  });

  test('공지 생성에 성공하면 초안을 삭제하고 공지 상세 페이지로 이동한다', async ({
    authenticatedPage: page,
  }) => {
    const { studyId, key } = await setup(page);
    await fillForm(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);

    const noticeId = await submitNewNotice(page, studyId);

    await expect(page).toHaveURL(`/studies/${studyId}/notices/${noticeId}`);
    await expect(page.getByRole('heading', { name: draft.title, exact: true })).toBeVisible();
    await expect.poll(() => readDraft(page, key)).toBeNull();
  });

  test.describe('새로고침 이후', () => {
    test('초안을 복원하면 업로드가 완료된 이미지만 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key } = await setup(page);
      await uploadMixedImages(page);
      const files = page.getByRole('list', { name: '첨부 파일' });
      await expect(files.getByText('업로드 완료')).toBeVisible();
      await expect(files.getByText('업로드한 파일을 찾을 수 없습니다.')).toBeVisible();
      await expect(files.getByText('업로드 중...')).toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject({ attachments: [11] });

      await page.reload();
      await restoreDraft(page, '확인');

      await expect(files.getByRole('listitem')).toHaveCount(1);
      const preview = files.getByRole('img', { name: '저장된 이미지 1 미리보기' });
      await expectImageLoaded(preview);
    });

    test('복원을 확인하면 작성하던 내용을 표시한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('복원을 취소하면 초안을 삭제하고 빈 폼을 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      await restoreDraft(page, '취소');
      await expectForm(page, initial);
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test.describe('공지 작성 페이지를 나갔다가 다시 진입하고', () => {
    test('복원을 확인하면 작성하던 내용을 표시한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openCreate(page);
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('복원을 취소하면 초안을 삭제하고 빈 폼을 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openCreate(page);
      await restoreDraft(page, '취소');
      await expectForm(page, initial);
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });
});

test.describe('공지 수정 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    const profileId = waitForProfileId(page);
    const noticeId = await createNotice(page, studyId);
    await openEdit(page);
    return {
      studyId,
      noticeId,
      key: `${await profileId}-${studyId}-notice-${noticeId}-edit`,
      initial: original,
    };
  }

  test.describe('사용자와 스터디별 초안 분리', () => {
    async function expectOriginalForm(page: Page) {
      await expectForm(page, original);
      await expect(page.getByRole('alertdialog')).not.toBeVisible();
    }

    test('같은 사용자가 다른 스터디에서 작성한 수정 초안은 복원 여부 모달을 표시하지 않는다', async ({
      authenticatedPage: page,
    }) => {
      await setup(page);
      await fillForm(page);

      await setup(page);

      await expectOriginalForm(page);
    });

    test('다른 사용자가 같은 공지에 작성한 수정 초안은 복원 여부 모달을 표시하지 않는다', async ({
      page,
      userA,
      userB,
      login,
    }) => {
      await login(userA);
      const studyId = await createStudy(page, { isPublic: true });
      const noticeId = await createNotice(page, studyId);
      await openEdit(page);
      await fillForm(page);

      await login(userB);
      await page.goto(`/studies/join/confirm?studyId=${studyId}`);
      await page.getByRole('button', { name: '스터디 참여하기', exact: true }).click();
      await expect(page).toHaveURL(`/studies/${studyId}`);

      // 스터디 리드는 한 명이므로 두 번째 계정은 수정 URL로 직접 진입한다.
      await page.goto(`/studies/${studyId}/notices/${noticeId}/edit`);

      await expectOriginalForm(page);
    });

    test('다른 스터디의 공지를 수정해도 기존 스터디의 수정 초안은 유지된다', async ({
      authenticatedPage: page,
    }) => {
      const { studyId, noticeId } = await setup(page);
      await fillForm(page);

      await setup(page);
      await fillForm(page, { ...draft, title: '별도 수정 공지' });

      await page.goto(`/studies/${studyId}/notices/${noticeId}`);
      await openEdit(page);
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
    });
  });

  test('공지 수정에 성공하면 초안을 삭제하고 공지 상세 페이지로 이동한다', async ({
    authenticatedPage: page,
  }) => {
    const { studyId, noticeId, key } = await setup(page);
    await fillForm(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);

    await page.getByRole('button', { name: '수정하기', exact: true }).click();

    await expect(page).toHaveURL(`/studies/${studyId}/notices/${noticeId}`);
    await expect(page.getByRole('heading', { name: draft.title, exact: true })).toBeVisible();
    await expect.poll(() => readDraft(page, key)).toBeNull();
  });

  test.describe('새로고침 이후', () => {
    test('초안을 복원하면 업로드가 완료된 이미지만 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key } = await setup(page);
      await uploadMixedImages(page);
      const files = page.getByRole('list', { name: '첨부 파일' });
      await expect(files.getByText('업로드 완료')).toBeVisible();
      await expect(files.getByText('업로드한 파일을 찾을 수 없습니다.')).toBeVisible();
      await expect(files.getByText('업로드 중...')).toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject({ attachments: [11] });

      await page.reload();
      await restoreDraft(page, '확인');

      await expect(files.getByRole('listitem')).toHaveCount(1);
      const preview = files.getByRole('img', { name: '저장된 이미지 1 미리보기' });
      await expectImageLoaded(preview);
    });

    test('복원을 확인하면 작성하던 내용을 표시한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('복원을 취소하면 초안을 삭제하고 기존 공지 정보를 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      await restoreDraft(page, '취소');
      await expectForm(page, initial);
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test.describe('공지 수정 페이지를 나갔다가 다시 진입하고', () => {
    test('복원을 확인하면 작성하던 내용을 표시한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openEdit(page);
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('복원을 취소하면 초안을 삭제하고 기존 공지 정보를 표시한다', async ({
      authenticatedPage: page,
    }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openEdit(page);
      await restoreDraft(page, '취소');
      await expectForm(page, initial);
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });
});
