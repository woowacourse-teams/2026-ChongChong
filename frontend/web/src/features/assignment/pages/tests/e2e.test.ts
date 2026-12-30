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
  await goToVisibilityStep(page);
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

async function restoreDraft(page: Page, action: '확인' | '취소') {
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

async function goNextStep(page: Page) {
  await page.getByRole('button', { name: '다음', exact: true }).click();
}

async function goPreviousStep(page: Page, heading: string) {
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  await expect(page.getByRole('alertdialog')).not.toBeVisible();
}

async function goBackToFirstStep(page: Page) {
  await goPreviousStep(page, '누가 과제를 제출하나요?');
  await goPreviousStep(page, '과제 일정을 정해주세요');
  await goPreviousStep(page, '어떤 과제를 함께 할까요?');
}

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

async function goToVisibilityStep(page: Page) {
  // 공개범위 스탭으로 이동
  await goNextStep(page);
  await expect(page.getByRole('heading', { name: '과제 일정을 정해주세요' })).toBeVisible();
  if ((await page.locator('#assignment-close-at').innerText()) === '마감 시각 설정') {
    await selectFutureDate(page, 'assignment-close-at', 20);
  }
  await goNextStep(page);
  await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
  await goNextStep(page);
  await expect(page.getByRole('radiogroup', { name: '제출물 공개 범위' })).toBeVisible();
}

async function fillAllSteps(page: Page) {
  await fillForm(page);
  await goNextStep(page);
  await selectFutureDate(page, 'assignment-close-at', 20);
  await selectFutureDate(page, 'assignment-reminders', 10);
  const closeAtLabel = await page.locator('#assignment-close-at').innerText();
  const reminderLabels = await page
    .getByRole('list', { name: '등록한 리마인드 시각' })
    .locator('time')
    .allTextContents();
  await goNextStep(page);
  await page.getByRole('checkbox', { name: '전체 선택', exact: true }).check();
  const submitterLabels = await page
    .getByRole('checkbox')
    .evaluateAll((inputs) => inputs.map((input) => input.getAttribute('aria-label')));
  await goNextStep(page);
  await page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }).check();
  return { closeAtLabel, reminderLabels, submitterLabels };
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

  test.describe('새로고침 이후', () => {
    test('초안 복원 하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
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

    test('초안 복원 취소하면 초안을 삭제하고 초기값을 표시한다', async ({
      authenticatedPage: page,
    }) => {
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

  test.describe('과제 작성 페이지를 나갔다가 다시 진입하고', () => {
    test('초안 복원 확인하면 초안을 복원한다', async ({ authenticatedPage: page }) => {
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

    test('초안 복원 취소하면 초안을 삭제하고 초기값을 표시한다', async ({
      authenticatedPage: page,
    }) => {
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

  test('마지막 단계에서 새로고침하고 초안을 복원하면 첫 단계부터 모든 입력값을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await restoreDraft(page, '확인');
    await expectForm(page, draft);
    await goNextStep(page);
    await goNextStep(page);
    await goNextStep(page);
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('마지막 단계에서 새로고침하고 초안을 복원한뒤 뒤로가기 했을때 목록으로 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await restoreDraft(page, '확인');
    await expectForm(page, draft);

    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments`);
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('모든 단계를 작성한 뒤 폼을 나갔다 재진입하고 초안을 복원하면 입력값이 초안으로 복원된다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    await goBackToFirstStep(page);
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments`);
    await page.getByRole('button', { name: '과제 메뉴 열기' }).click();
    await page.getByRole('link', { name: /과제 추가하기/ }).click();
    await restoreDraft(page, '확인');
    await expectForm(page, draft);
    await goNextStep(page);
    await goNextStep(page);
    await goNextStep(page);
  });

  test('마지막 단계에서 새로고침하고 복원을 취소하면 첫 단계와 전체 초기값으로 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, initial } = await setup(page);
    await fillAllSteps(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await restoreDraft(page, '취소');
    await expectForm(page, initial);
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await fillForm(page);
    await goNextStep(page);
    await expect(page.locator('#assignment-close-at')).toHaveText('마감 시각 설정');
    await expect(page.getByRole('list', { name: '등록한 리마인드 시각' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: '다음', exact: true })).toBeDisabled();
    await selectFutureDate(page, 'assignment-close-at', 20);
    await goNextStep(page);
    await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
    await goNextStep(page);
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

  test.describe('새로고침 이후', () => {
    test('복원을 확인하면 작성하던 내용을 표시한다', async ({ authenticatedPage: page }) => {
      const { key } = await setup(page);
      await fillForm(page);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
      await page.reload();
      await restoreDraft(page, '확인');
      await expectForm(page, draft);
      await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    });

    test('복원을 취소하면 초안을 삭제하고 기존 과제 정보를 표시한다', async ({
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

  test.describe('과제 수정 페이지를 나갔다가 다시 진입하고', () => {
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

    test('복원을 취소하면 초안을 삭제하고 기존 과제 정보를 표시한다', async ({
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

  test('마지막 단계에서 새로고침하고 초안을 복원하면 첫 단계부터 모든 입력값을 복원한다', async ({
    authenticatedPage: page,
  }) => {
    const { key } = await setup(page);
    const { closeAtLabel, reminderLabels, submitterLabels } = await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);
    await page.reload();
    await restoreDraft(page, '확인');
    await expectForm(page, draft);
    await goNextStep(page);
    await expect(page.locator('#assignment-close-at')).toHaveText(closeAtLabel);
    await expect(
      page.getByRole('list', { name: '등록한 리마인드 시각' }).locator('time'),
    ).toHaveText(reminderLabels);

    await goNextStep(page);
    await expect(page.getByRole('checkbox')).toHaveCount(submitterLabels.length);
    for (const label of submitterLabels) {
      await expect(page.getByRole('checkbox', { name: label ?? '', exact: true })).toBeChecked();
    }

    await goNextStep(page);
    await expect(
      page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }),
    ).toBeChecked();
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('마지막 단계에서 새로고침하고 초안을 복원한 뒤 뒤로 가면 과제 상세로 돌아간다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId, assignmentId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeReload = await readDraft(page, key);

    await page.reload();
    await restoreDraft(page, '확인');
    await expectForm(page, draft);
    await page.getByRole('button', { name: '뒤로 가기' }).click();

    await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
    await expect(page.getByRole('heading', { name: original.title, exact: true })).toBeVisible();
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeReload);
  });

  test('모든 단계를 작성한 뒤 수정 페이지에 재진입해 초안을 복원하면 작성한 입력값이 표시된다', async ({
    authenticatedPage: page,
  }) => {
    const { key, studyId, assignmentId } = await setup(page);
    await fillAllSteps(page);
    await expect
      .poll(() => readDraft(page, key))
      .toMatchObject({ ...draft, submissionVisibility: 'LEADER_ONLY' });
    const draftBeforeLeaving = await readDraft(page, key);
    await goBackToFirstStep(page);
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
    await openEdit(page);
    await restoreDraft(page, '확인');
    await expectForm(page, draft);
    await goToVisibilityStep(page);
    await expect(
      page.getByRole('radio', { name: '제출한 사람과 리더만', exact: true }),
    ).toBeChecked();
    await expect.poll(() => readDraft(page, key)).toEqual(draftBeforeLeaving);
  });

  test('마지막 단계에서 새로고침하고 복원을 취소하면 첫 단계부터 기존 과제 정보를 표시한다', async ({
    authenticatedPage: page,
  }) => {
    const { key, initial } = await setup(page);
    await goNextStep(page);
    const originalCloseAt = await page.locator('#assignment-close-at').innerText();
    await goPreviousStep(page, '어떤 과제를 함께 할까요?');
    await fillAllSteps(page);
    await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
    await page.reload();
    await restoreDraft(page, '취소');
    await expectForm(page, initial);
    await expect.poll(() => readDraft(page, key)).toBeNull();
    await goNextStep(page);
    await expect(page.locator('#assignment-close-at')).toHaveText(originalCloseAt);
    await expect(page.getByRole('list', { name: '등록한 리마인드 시각' })).not.toBeVisible();
    await goNextStep(page);
    await expect(page.getByRole('checkbox', { name: '전체 선택', exact: true })).toBeChecked();
    await goNextStep(page);
    await expect(page.getByRole('radio', { name: '스터디원 모두', exact: true })).toBeChecked();
  });
});

// test('과제를 생성하고 수정하면 각각의 초안을 삭제한다', async ({ authenticatedPage: page }) => {
//   const studyId = await createStudy(page);
//   const assignmentId = await createAssignment(page, studyId);
//   await openEdit(page);
//   await fillForm(page);
//   const key = `assignment-${assignmentId}-edit`;
//   await expect.poll(() => readDraft(page, key)).toMatchObject(draft);
//   await goToVisibilityStep(page);
//   const updated = page.waitForResponse(
//     (response) =>
//       new URL(response.url()).pathname === `/api/studies/${studyId}/assignments/${assignmentId}` &&
//       response.request().method() === 'PATCH',
//   );
//   await page.getByRole('button', { name: '과제 수정하기' }).click();
//   expect((await updated).ok()).toBe(true);
//   await expect(page).toHaveURL(`/studies/${studyId}/assignments/${assignmentId}`);
//   await expect(page.getByRole('heading', { name: draft.title, exact: true })).toBeVisible();
//   await expect.poll(() => readDraft(page, key)).toBeNull();
// });

// test('작성 초안과 과제별 수정 초안을 분리하고 취소한 키만 삭제한다', async ({
//   authenticatedPage: page,
// }) => {
//   const studyId = await createStudy(page);
//   const firstId = await createAssignment(page, studyId);
//   const secondId = await createAssignment(page, studyId);
//   await openCreate(page, studyId);
//   await fillForm(page, {
//     title: '새 과제 초안',
//     content: '새 내용',
//     submissionMethod: '링크 제출',
//   });
//   for (const id of [firstId, secondId]) {
//     await page.goto(`/studies/${studyId}/assignments/${id}`);
//     await openEdit(page);
//     await expectForm(page, original);
//     await expect(page.getByRole('alertdialog')).not.toBeVisible();
//     await fillForm(page, {
//       title: `수정 초안 ${id}`,
//       content: '수정 내용',
//       submissionMethod: '파일 제출',
//     });
//   }
//   await page.goto(`/studies/${studyId}/assignments/${firstId}`);
//   await openEdit(page);
//   await page.getByRole('alertdialog').getByRole('button', { name: '취소' }).click();
//   await expectForm(page, original);
//   await expect.poll(() => readDraft(page, `assignment-${firstId}-edit`)).toBeNull();
//   await expect
//     .poll(() => readDraft(page, 'assignment-create'))
//     .toMatchObject({ title: '새 과제 초안' });
//   await expect
//     .poll(() => readDraft(page, `assignment-${secondId}-edit`))
//     .toMatchObject({ title: `수정 초안 ${secondId}` });
//   await page.goto(`/studies/${studyId}/assignments/${secondId}`);
//   await openEdit(page);
//   await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
//   await expectForm(page, {
//     title: `수정 초안 ${secondId}`,
//     content: '수정 내용',
//     submissionMethod: '파일 제출',
//   });
//   await openCreate(page, studyId);
//   await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
//   await expectForm(page, {
//     title: '새 과제 초안',
//     content: '새 내용',
//     submissionMethod: '링크 제출',
//   });
// });
