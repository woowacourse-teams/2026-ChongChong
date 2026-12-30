import { expect, type Page } from '@playwright/test';
import { test } from '../../../../test/e2e/fixtures/auth.fixture';

const original = {
  title: '서버 과제 제목',
  content: '서버 과제 내용',
  submissionMethod: '링크 제출',
};
const draft = { title: '작성 중인 제목', content: '작성 중인 내용', submissionMethod: '파일 제출' };

async function fillForm(page: Page, values = draft) {
  await page.getByRole('textbox', { name: '제목', exact: true }).fill(values.title);
  await page.getByRole('textbox', { name: '내용', exact: true }).fill(values.content);
  await page.getByRole('textbox', { name: '제출 방법', exact: true }).fill(values.submissionMethod);
}

async function expectForm(page: Page, values: typeof draft) {
  await expect(page.getByRole('textbox', { name: '제출 방법', exact: true })).toHaveValue(
    values.submissionMethod,
  );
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
  await page.getByRole('textbox', { name: '스터디 이름' }).fill('과제 초안 테스트');
  await page.getByRole('textbox', { name: '스터디 설명' }).fill('과제 초안을 검증합니다');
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
  await page.goto(`/studies/${studyId}/assignments`);
  await page.getByRole('button', { name: '과제 메뉴 열기' }).click();
  await page.getByRole('link', { name: /과제 추가하기/ }).click();
}

async function openEdit(page: Page) {
  await page.getByRole('button', { name: '과제 더보기' }).click();
  await page.getByRole('menuitem', { name: '과제 수정' }).click();
}

async function createAssignment(page: Page, studyId: number) {
  await openCreate(page, studyId);
  await fillForm(page, original);
  await completeRemainingSteps(page);
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/studies/${studyId}/assignments` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '과제 만들기' }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { assignmentId } = await response.json();
  await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
  await expect(page.getByRole('heading', { name: original.title, exact: true })).toBeVisible();
  await expect.poll(() => readDraft(page, 'assignment-create')).toBeNull();
  return assignmentId as number;
}

// Draft storage contract follows notice drafts; assignment persistence is not implemented yet.
async function respondToDraft(page: Page, action: '확인' | '취소') {
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

async function nextStep(page: Page) {
  await page.getByRole('button', { name: '다음', exact: true }).click();
}

async function previousStep(page: Page, heading: string) {
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  await expect(page.getByRole('alertdialog')).not.toBeVisible();
}

async function backToContent(page: Page) {
  await previousStep(page, '누가 과제를 제출하나요?');
  await previousStep(page, '과제 일정을 정해주세요');
  await previousStep(page, '어떤 과제를 함께 할까요?');
}

// Select a future date through the real picker; no fixed date that will expire.
async function selectFutureDate(page: Page, triggerId: string, day: number) {
  await page.locator(`#${triggerId}`).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '다음 달', exact: true }).click();
  await dialog.getByRole('button', { name: new RegExp(`년 \\d+월 ${day}일$`) }).click();
  await dialog.getByRole('button', { name: '다음', exact: true }).click();
  await dialog.getByRole('button', { name: '완료', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

async function completeRemainingSteps(page: Page) {
  await nextStep(page);
  await expect(page.getByRole('heading', { name: '과제 일정을 정해주세요' })).toBeVisible();
  if ((await page.locator('#assignment-close-at').innerText()) === '마감 시각 설정') {
    await selectFutureDate(page, 'assignment-close-at', 20);
  }
  await nextStep(page);
  await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
  await nextStep(page);
  await expect(page.getByRole('radiogroup', { name: '제출물 공개 범위' })).toBeVisible();
}

async function fillAllSteps(page: Page) {
  await fillForm(page);
  await nextStep(page);
  await selectFutureDate(page, 'assignment-close-at', 20);
  await selectFutureDate(page, 'assignment-reminders', 10);
  const closeAtLabel = await page.locator('#assignment-close-at').innerText();
  const reminderLabels = await page
    .getByRole('list', { name: '등록한 리마인드 시각' })
    .locator('time')
    .allTextContents();
  await nextStep(page);
  const all = page.getByRole('checkbox', { name: '전체 선택', exact: true });
  await all.uncheck();
  await expect(page.getByRole('button', { name: '다음', exact: true })).toBeDisabled();
  await all.check();
  const submitterLabels = await page
    .getByRole('checkbox')
    .evaluateAll((inputs) => inputs.map((input) => input.getAttribute('aria-label')));
  await nextStep(page);
  await page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }).check();
  return { closeAtLabel, reminderLabels, submitterLabels };
}

async function expectAllSteps(page: Page, values: Awaited<ReturnType<typeof fillAllSteps>>) {
  await expect(
    page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }),
  ).toBeChecked();
  await previousStep(page, '누가 과제를 제출하나요?');
  await expect(page.getByRole('checkbox')).toHaveCount(values.submitterLabels.length);
  for (const label of values.submitterLabels) {
    expect(label).not.toBeNull();
    await expect(page.getByRole('checkbox', { name: label!, exact: true })).toBeChecked();
  }
  await previousStep(page, '과제 일정을 정해주세요');
  await expect(page.locator('#assignment-close-at')).toHaveText(values.closeAtLabel);
  await expect(page.getByRole('list', { name: '등록한 리마인드 시각' }).locator('time')).toHaveText(
    values.reminderLabels,
  );
  await previousStep(page, '어떤 과제를 함께 할까요?');
  await expectForm(page, draft);
}

test.describe('과제 생성 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    await openCreate(page, studyId);
    return {
      studyId,
      key: 'assignment-create',
      initial: { title: '', content: '', submissionMethod: '' },
    };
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
      await page.getByRole('button', { name: '과제 메뉴 열기' }).click();
      await page.getByRole('link', { name: /과제 추가하기/ }).click();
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
      await page.getByRole('button', { name: '과제 메뉴 열기' }).click();
      await page.getByRole('link', { name: /과제 추가하기/ }).click();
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
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await fillForm(page, { title: '', content: '', submissionMethod: '' });
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await page.reload();
    await expectForm(page, initial);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
  });

  test('저장 요청이 실패하면 입력값과 초안을 유지한다', async ({ authenticatedPage: page }) => {
    const { key, studyId } = await setup(page);
    await fillForm(page);
    const method = 'POST';
    await page.route(`**/api/studies/${studyId}/assignments**`, async (route) => {
      if (route.request().method() === method) await route.abort('failed');
      else await route.continue();
    });
    await completeRemainingSteps(page);
    await page.getByRole('button', { name: '과제 만들기' }).click();
    await expect(page.getByRole('status')).toContainText('과제를 생성하는데 실패했습니다.');
    await expect(
      page.getByRole('heading', { name: '제출물을 누구에게 보여줄까요?' }),
    ).toBeVisible();
    await backToContent(page);
    await expectForm(page, draft);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인', exact: true }).click();
    await expectForm(page, draft);
  });

  test('마지막 단계에서 새로고침하고 확인하면 첫 단계부터 모든 입력값을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key } = await setup(page);
    const values = await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await respondToDraft(page, '확인');
    await expectForm(page, draft);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expectAllSteps(page, values);
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('마지막 단계에서 새로고침하고 확인하면 첫 단계에서 뒤로 가기로 목록에 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await respondToDraft(page, '확인');
    await expectForm(page, draft);

    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments`);
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('퍼널에서 이전 단계로 이동해도 모달 없이 입력값을 유지한다', async ({
    authenticatedPage: page,
  }) => {
    await setup(page);
    const values = await fillAllSteps(page);
    await expectAllSteps(page, values);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await expect(
      page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }),
    ).toBeChecked();
  });

  test('모든 단계를 작성한 뒤 폼을 나갔다 재진입하면 전체 초안을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId } = await setup(page);
    const values = await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    await backToContent(page);
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments`);
    await page.getByRole('button', { name: '과제 메뉴 열기' }).click();
    await page.getByRole('link', { name: /과제 추가하기/ }).click();
    await respondToDraft(page, '확인');
    await expectForm(page, draft);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expectAllSteps(page, values);
  });
  test('마지막 단계에서 새로고침하고 취소하면 첫 단계와 전체 초기값으로 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, initial } = await setup(page);
    await fillAllSteps(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await respondToDraft(page, '취소');
    await expectForm(page, initial);
    await expect.poll(() => readDraft(page, key)).toBeNull();
    // Supply only the required content to inspect the reset later steps.
    await fillForm(page);
    await nextStep(page);
    await expect(page.locator('#assignment-close-at')).toHaveText('마감 시각 설정');
    await expect(page.getByRole('list', { name: '등록한 리마인드 시각' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: '다음', exact: true })).toBeDisabled();
    await selectFutureDate(page, 'assignment-close-at', 20);
    await nextStep(page);
    await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
    await nextStep(page);
    await expect(page.getByRole('radio', { name: '스터디원 모두', exact: true })).toBeChecked();
  });
});

test.describe('과제 수정 초안', () => {
  async function setup(page: Page) {
    const studyId = await createStudy(page);
    const assignmentId = await createAssignment(page, studyId);
    await openEdit(page);
    return { studyId, assignmentId, key: `assignment-${assignmentId}-edit`, initial: original };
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

  test('내용을 모두 지워도 기존 일정이 남아 있으면 초안을 유지한다', async ({
    authenticatedPage: page,
  }) => {
    const { key } = await setup(page);
    const emptyContent = { title: '', content: '', submissionMethod: '' };
    await fillForm(page);
    await fillForm(page, emptyContent);
    await expect.poll(() => readDraft(page, key)).toMatchObject(emptyContent);
    await page.reload();
    await respondToDraft(page, '확인');
    await expectForm(page, emptyContent);
  });

  test('저장 요청이 실패하면 입력값과 초안을 유지한다', async ({ authenticatedPage: page }) => {
    const { key, studyId } = await setup(page);
    await fillForm(page);
    const method = 'PATCH';
    await page.route(`**/api/studies/${studyId}/assignments**`, async (route) => {
      if (route.request().method() === method) await route.abort('failed');
      else await route.continue();
    });
    await completeRemainingSteps(page);
    await page.getByRole('button', { name: '과제 수정하기' }).click();
    await expect(page.getByRole('status')).toContainText('과제 수정에 실패했습니다.');
    await expect(
      page.getByRole('heading', { name: '제출물을 누구에게 보여줄까요?' }),
    ).toBeVisible();
    await backToContent(page);
    await expectForm(page, draft);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인', exact: true }).click();
    await expectForm(page, draft);
  });

  test('마지막 단계에서 새로고침하고 확인하면 첫 단계부터 모든 입력값을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key } = await setup(page);
    const values = await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await respondToDraft(page, '확인');
    await expectForm(page, draft);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expectAllSteps(page, values);
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('마지막 단계에서 새로고침하고 초안을 복구하면 첫 단계에서 뒤로 가기로 과제 상세에 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId, assignmentId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);

    await page.reload();
    await respondToDraft(page, '확인');
    await expectForm(page, draft);
    await page.getByRole('button', { name: '뒤로 가기' }).click();

    await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
    await expect(page.getByRole('heading', { name: original.title, exact: true })).toBeVisible();
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('퍼널에서 이전 단계로 이동해도 모달 없이 입력값을 유지한다', async ({
    authenticatedPage: page,
  }) => {
    await setup(page);
    const values = await fillAllSteps(page);
    await expectAllSteps(page, values);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await expect(
      page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }),
    ).toBeChecked();
  });

  test('모든 단계를 작성한 뒤 폼을 나갔다 재진입하면 전체 초안을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId, assignmentId } = await setup(page);
    const values = await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    await backToContent(page);
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
    await openEdit(page);
    await respondToDraft(page, '확인');
    await expectForm(page, draft);
    await nextStep(page);
    await nextStep(page);
    await nextStep(page);
    await expectAllSteps(page, values);
  });
  test('마지막 단계에서 새로고침하고 취소하면 첫 단계와 전체 초기값으로 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, initial } = await setup(page);
    await nextStep(page);
    const originalCloseAt = await page.locator('#assignment-close-at').innerText();
    await previousStep(page, '어떤 과제를 함께 할까요?');
    await fillAllSteps(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await respondToDraft(page, '취소');
    await expectForm(page, initial);
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await nextStep(page);
    await expect(page.locator('#assignment-close-at')).toHaveText(originalCloseAt);
    await expect(page.getByRole('list', { name: '등록한 리마인드 시각' })).not.toBeVisible();
    await nextStep(page);
    await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
    await nextStep(page);
    await expect(page.getByRole('radio', { name: '스터디원 모두', exact: true })).toBeChecked();
  });
});

test('과제를 생성하고 수정하면 각각의 초안을 삭제한다', async ({ authenticatedPage: page }) => {
  const studyId = await createStudy(page);
  const assignmentId = await createAssignment(page, studyId);
  await openEdit(page);
  await fillForm(page);
  const key = `assignment-${assignmentId}-edit`;
  await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
  await completeRemainingSteps(page);
  const updated = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/studies/${studyId}/assignments/${assignmentId}` &&
      response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: '과제 수정하기' }).click();
  expect((await updated).ok()).toBe(true);
  await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
  await expect(page.getByRole('heading', { name: draft.title, exact: true })).toBeVisible();
  await expect.poll(() => readDraft(page, key)).toBeNull();
});

test('작성 초안과 과제별 수정 초안을 분리하고 취소한 키만 삭제한다', async ({
  authenticatedPage: page,
}) => {
  const studyId = await createStudy(page);
  const firstId = await createAssignment(page, studyId);
  const secondId = await createAssignment(page, studyId);
  await openCreate(page, studyId);
  await fillForm(page, {
    title: '새 과제 초안',
    content: '새 내용',
    submissionMethod: '링크 제출',
  });
  for (const id of [firstId, secondId]) {
    await page.goto(`/studies/${studyId}/assignments/${id}`);
    await openEdit(page);
    await expectForm(page, original);
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
    await fillForm(page, {
      title: `수정 초안 ${id}`,
      content: '수정 내용',
      submissionMethod: '파일 제출',
    });
  }
  await page.goto(`/studies/${studyId}/assignments/${firstId}`);
  await openEdit(page);
  await page.getByRole('alertdialog').getByRole('button', { name: '취소' }).click();
  await expectForm(page, original);
  await expect.poll(() => readDraft(page, `assignment-${firstId}-edit`)).toBeNull();
  await expect
    .poll(() => readDraft(page, 'assignment-create'))
    .toMatchObject({ title: '새 과제 초안' });
  await expect
    .poll(() => readDraft(page, `assignment-${secondId}-edit`))
    .toMatchObject({ title: `수정 초안 ${secondId}` });
  await page.goto(`/studies/${studyId}/assignments/${secondId}`);
  await openEdit(page);
  await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
  await expectForm(page, {
    title: `수정 초안 ${secondId}`,
    content: '수정 내용',
    submissionMethod: '파일 제출',
  });
  await openCreate(page, studyId);
  await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
  await expectForm(page, {
    title: '새 과제 초안',
    content: '새 내용',
    submissionMethod: '링크 제출',
  });
});
