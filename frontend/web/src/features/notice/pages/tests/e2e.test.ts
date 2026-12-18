import { expect, type Page } from '@playwright/test';
import { test } from '../../../../test/e2e/fixtures/auth.fixture';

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

async function readDraft(page: Page, key: string) {
  return page.evaluate((storageKey) => {
    const value = localStorage.getItem(storageKey);
    return value === null ? null : JSON.parse(value);
  }, key);
}

async function createStudy(page: Page) {
  await page.goto('/studies/new');
  await page.getByRole('textbox', { name: '스터디 이름' }).fill('공지 초안 테스트');
  await page.getByRole('textbox', { name: '스터디 설명' }).fill('공지 초안을 검증합니다');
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

async function openCreate(page: Page, studyId: number) {
  await page.goto(`/studies/${studyId}/notices`);
  await page.getByRole('button', { name: '공지 메뉴 열기' }).click();
  await page.getByRole('link', { name: /공지 작성하기/ }).click();
}

async function openEdit(page: Page) {
  await page.getByRole('button', { name: '공지 더보기' }).click();
  await page.getByRole('menuitem', { name: '공지 수정' }).click();
}

async function createNotice(page: Page, studyId: number) {
  await openCreate(page, studyId);
  await fillForm(page, original);
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/studies/${studyId}/notices` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '공지 올리기' }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { noticeId } = await response.json();
  await expect(page).toHaveURL(`/studies/${studyId}/notices/${noticeId}`);
  await expect(page.getByRole('heading', { name: original.title, exact: true })).toBeVisible();
  await expect.poll(() => readDraft(page, 'notice-create')).toBeNull();
  return noticeId as number;
}

test.describe('공지 생성 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    await openCreate(page, studyId);
    return { studyId, key: 'notice-create', initial: { title: '', content: '' } };
  }

  test.describe('새로고침', () => {
    test('확인하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '확인', exact: true }).click();
      await expectForm(page, draft);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('취소하면 초안을 삭제하고 초기값을 표시한다', async ({ authenticatedPage: page }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await expectForm(page, initial);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test.describe('뒤로가기 후 재진입', () => {
    test('확인하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await page.getByRole('button', { name: '공지 메뉴 열기' }).click();
      await page.getByRole('link', { name: /공지 작성하기/ }).click();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '확인', exact: true }).click();
      await expectForm(page, draft);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('취소하면 초안을 삭제하고 초기값을 표시한다', async ({ authenticatedPage: page }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await page.getByRole('button', { name: '공지 메뉴 열기' }).click();
      await page.getByRole('link', { name: /공지 작성하기/ }).click();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await expectForm(page, initial);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test('초안 없이 처음 접근하면 복구 모달이 없다', async ({ authenticatedPage: page }) => {
    const { key, initial } = await setup(page);
    await expectForm(page, initial);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await expect.poll(() => readDraft(page, key)).toBeNull();
  });

  test('입력을 모두 지운 뒤 재접근하면 복구 모달이 없다', async ({ authenticatedPage: page }) => {
    const { key, initial } = await setup(page);
    await fillForm(page);
    await fillForm(page, { title: '', content: '' });
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await page.reload();
    await expectForm(page, initial);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
  });

  test('저장 요청이 실패하면 입력값과 초안을 유지한다', async ({ authenticatedPage: page }) => {
    const { key, studyId } = await setup(page);
    await fillForm(page);
    const method = 'POST';
    await page.route(`**/api/studies/${studyId}/notices**`, async (route) => {
      if (route.request().method() === method) await route.abort('failed');
      else await route.continue();
    });
    await page.getByRole('button', { name: '공지 올리기' }).click();
    await expect(page.getByRole('status')).toContainText('공지 생성에 실패했습니다.');
    await expectForm(page, draft);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인', exact: true }).click();
    await expectForm(page, draft);
  });
});

test.describe('공지 수정 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    const noticeId = await createNotice(page, studyId);
    await openEdit(page);
    return { studyId, noticeId, key: `notice-${noticeId}-edit`, initial: original };
  }

  test.describe('새로고침', () => {
    test('확인하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '확인', exact: true }).click();
      await expectForm(page, draft);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('취소하면 초안을 삭제하고 초기값을 표시한다', async ({ authenticatedPage: page }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await expectForm(page, initial);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test.describe('뒤로가기 후 재진입', () => {
    test('확인하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openEdit(page);
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '확인', exact: true }).click();
      await expectForm(page, draft);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('취소하면 초안을 삭제하고 초기값을 표시한다', async ({ authenticatedPage: page }) => {
      const { key, initial } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.getByRole('button', { name: '뒤로 가기' }).click();
      await openEdit(page);
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await expectForm(page, initial);
      await expect(dialog).not.toBeVisible();
      await expect.poll(() => readDraft(page, key)).toBeNull();
    });
  });

  test('초안 없이 처음 접근하면 복구 모달이 없다', async ({ authenticatedPage: page }) => {
    const { key, initial } = await setup(page);
    await expectForm(page, initial);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await expect.poll(() => readDraft(page, key)).toBeNull();
  });

  test('입력을 모두 지운 뒤 재접근하면 복구 모달이 없다', async ({ authenticatedPage: page }) => {
    const { key, initial } = await setup(page);
    await fillForm(page);
    await fillForm(page, { title: '', content: '' });
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await page.reload();
    await expectForm(page, initial);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
  });

  test('저장 요청이 실패하면 입력값과 초안을 유지한다', async ({ authenticatedPage: page }) => {
    const { key, studyId } = await setup(page);
    await fillForm(page);
    const method = 'PATCH';
    await page.route(`**/api/studies/${studyId}/notices**`, async (route) => {
      if (route.request().method() === method) await route.abort('failed');
      else await route.continue();
    });
    await page.getByRole('button', { name: '수정하기' }).click();
    await expect(page.getByRole('status')).toContainText('공지 수정에 실패했습니다.');
    await expectForm(page, draft);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인', exact: true }).click();
    await expectForm(page, draft);
  });
});

test('공지를 생성하고 수정하면 각각의 초안을 삭제한다', async ({ authenticatedPage: page }) => {
  const studyId = await createStudy(page);
  const noticeId = await createNotice(page, studyId);
  await openEdit(page);
  await fillForm(page);
  const key = `notice-${noticeId}-edit`;
  await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
  const updated = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/studies/${studyId}/notices/${noticeId}` &&
      response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: '수정하기' }).click();
  expect((await updated).ok()).toBe(true);
  await expect(page).toHaveURL(`/studies/${studyId}/notices/${noticeId}`);
  await expect(page.getByRole('heading', { name: draft.title, exact: true })).toBeVisible();
  await expect.poll(() => readDraft(page, key)).toBeNull();
});

test('작성 초안과 공지별 수정 초안을 분리하고 취소한 키만 삭제한다', async ({
  authenticatedPage: page,
}) => {
  const studyId = await createStudy(page);
  const firstId = await createNotice(page, studyId);
  const secondId = await createNotice(page, studyId);
  await openCreate(page, studyId);
  await fillForm(page, { title: '새 공지 초안', content: '새 내용' });
  for (const id of [firstId, secondId]) {
    await page.goto(`/studies/${studyId}/notices/${id}`);
    await openEdit(page);
    await expectForm(page, original);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await fillForm(page, { title: `수정 초안 ${id}`, content: '수정 내용' });
  }
  await page.goto(`/studies/${studyId}/notices/${firstId}`);
  await openEdit(page);
  await page.getByRole('alertdialog').getByRole('button', { name: '취소' }).click();
  await expectForm(page, original);
  await expect.poll(() => readDraft(page, `notice-${firstId}-edit`)).toBeNull();
  await expect
    .poll(() => readDraft(page, 'notice-create'))
    .toMatchObject({ title: '새 공지 초안' });
  await expect
    .poll(() => readDraft(page, `notice-${secondId}-edit`))
    .toMatchObject({ title: `수정 초안 ${secondId}` });
  await page.goto(`/studies/${studyId}/notices/${secondId}`);
  await openEdit(page);
  await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
  await expectForm(page, { title: `수정 초안 ${secondId}`, content: '수정 내용' });
  await openCreate(page, studyId);
  await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
  await expectForm(page, { title: '새 공지 초안', content: '새 내용' });
});
