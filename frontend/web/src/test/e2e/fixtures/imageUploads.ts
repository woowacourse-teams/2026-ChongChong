import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { CLIENT_URL } from '../constants';

const png = readFileSync(new URL('../../../shared/assets/notification-green.png', import.meta.url));
const files = new Map([
  ['완료.png', 11],
  ['진행중.png', 12],
  ['실패.png', 13],
]);

export async function expectImageLoaded(image: Locator) {
  await expect(image).toBeVisible();
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0),
    )
    .toBe(true);
}

export async function uploadMixedImages(page: Page) {
  const expiresAt = new Date(Date.now() + 600_000).toISOString();
  await page.route('**/api/files/presigned-url', async (route) => {
    const fileId = files.get(route.request().postDataJSON().originalFileName);
    await route.fulfill({
      status: 201,
      json: { fileId, uploadUrl: `${CLIENT_URL}/mock-upload/${fileId}`, expiresAt },
    });
  });
  await page.route('**/mock-upload/*', (route) => route.fulfill({ status: 200 }));
  await page.route('**/api/files/11/complete', (route) => route.fulfill({ status: 204 }));
  // 새로고침으로 요청이 취소될 때까지 완료 응답을 보류한다.
  await page.route('**/api/files/12/complete', () => {});
  await page.route('**/api/files/13/complete', (route) =>
    route.fulfill({
      status: 409,
      json: { code: 'FILE_UPLOAD_NOT_FOUND', message: '업로드한 파일을 찾을 수 없습니다.' },
    }),
  );
  await page.route('**/api/files/11/image-url', (route) =>
    route.fulfill({ json: { fileId: 11, imageUrl: `${CLIENT_URL}/preview/11.png`, expiresAt } }),
  );
  await page.route('**/preview/11.png', (route) =>
    route.fulfill({ contentType: 'image/png', body: png }),
  );

  const pending = page.waitForRequest('**/api/files/12/complete');
  await page
    .getByLabel('이미지 업로드', { exact: true })
    .setInputFiles(
      Array.from(files.keys(), (name) => ({ name, mimeType: 'image/png', buffer: png })),
    );
  await pending;
}
