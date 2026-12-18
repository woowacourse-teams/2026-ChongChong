import { screen, waitFor } from '@testing-library/react';
import { Route } from 'react-router';
import { http, HttpResponse } from 'msw';
import { API_URL } from '../../../../../config';
import { server } from '../../../../mocks/msw-node';
import { createWrapper, setup } from '../../../../test/render';
import type { UserEvent } from '@testing-library/user-event';

export const savedDraft = {
  title: '작성 중인 제목',
  content: '작성 중인 내용',
  submissionMethod: '링크 제출',
  closeAt: '2999-12-20T15:30:00',
  remindAts: ['2999-12-10T15:30:00'],
  submitterIds: [2],
  submissionVisibility: 'LEADER_ONLY',
  attachments: [],
  step: '공개여부',
};
export const original = {
  id: 10,
  title: '기존 과제',
  content: '기존 내용',
  submissionMethod: '파일 제출',
  closeAt: '2999-12-25T15:30:00',
  remindAts: [],
  submitterIds: [1, 2],
  submissionVisibility: 'ALL_STUDY_MEMBERS',
  submissionTarget: 'MEMBERS_AND_LEADER',
  attachments: [],
};

export function mockFormRequests() {
  server.use(
    http.get(`${API_URL}/studies/:studyId/assignments/:assignmentId`, () =>
      HttpResponse.json(original),
    ),
    http.get(`${API_URL}/studies/:studyId/members`, () =>
      HttpResponse.json({
        maxMemberCount: 10,
        nowMemberCount: 2,
        members: [
          { id: 1, name: '리더', role: 'LEADER', profileImage: null },
          { id: 2, name: '멤버', role: 'MEMBER', profileImage: null },
        ],
      }),
    ),
  );
}

export function renderForm(element: React.ReactNode, path: string, preserveHistory = false) {
  if (!preserveHistory) window.history.replaceState(null, '', path);
  return setup(element, {
    wrapper: createWrapper({
      browserHistory: true,
      routes: (page) => (
        <>
          <Route path="/studies/:studyId/assignments/create" element={page} />
          <Route path="/studies/:studyId/assignments/:assignmentId/edit" element={page} />
          <Route path="/studies/:studyId/assignments" element={<div>과제 목록</div>} />
          <Route
            path="/studies/:studyId/assignments/:assignmentId"
            element={<div>저장된 과제 상세</div>}
          />
        </>
      ),
    }),
  });
}

export async function restore(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: '확인' }));
  await screen.findByRole('heading', { name: '제출물을 누구에게 보여줄까요?' });
}

export async function expectDraft(key: string, expected: object) {
  await waitFor(() => expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject(expected));
}
