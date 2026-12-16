import { render, screen, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../config';
import { server } from '../../../mocks/msw-node';
import AssignmentSubmissionForm from '../../../features/assignment/components/AssignmentSubmissionForm';

const attachment = {
  fileId: 42,
  originalFileName: 'photo.png',
  contentType: 'image/png',
  size: 123,
  sortOrder: 0,
  imageUrl: null,
};

test('저장된 fileId로 이미지를 재조회하고 기존 ID로 제출한다', async () => {
  server.use(
    http.get(`${API_URL}/files/42/image-url`, () =>
      HttpResponse.json({
        fileId: 42,
        imageUrl: 'https://example.com/renewed.png',
        expiresAt: '2099-01-01T00:00:00Z',
      }),
    ),
  );
  const submit = jest.fn();
  render(<AssignmentSubmissionForm initialAttachments={[attachment]} onSubmit={submit} />);
  expect(await screen.findByRole('img', { name: 'photo.png 미리보기' })).toHaveAttribute(
    'src',
    'https://example.com/renewed.png',
  );
  fireEvent.click(screen.getByRole('button', { name: '제출하기' }));
  expect(submit).toHaveBeenCalledWith({ content: '', link: '', attachmentFileIds: [42] });
});

test('이미지 재조회가 실패해도 텍스트와 파일 ID는 유지한다', async () => {
  server.use(
    http.get(`${API_URL}/files/42/image-url`, () => new HttpResponse(null, { status: 404 })),
  );
  const submit = jest.fn();
  render(
    <AssignmentSubmissionForm
      initialValues={{ content: '보존할 내용' }}
      initialAttachments={[attachment]}
      onSubmit={submit}
    />,
  );
  expect(await screen.findByText(/미리보기를 불러오지 못했어요/)).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('보존할 내용');
  fireEvent.click(screen.getByRole('button', { name: '제출하기' }));
  expect(submit).toHaveBeenCalledWith({
    content: '보존할 내용',
    link: '',
    attachmentFileIds: [42],
  });
});
