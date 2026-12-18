import { createSeedComments } from '../features/notice/mocks/comments';
import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';
import { createSeedStudies } from '../features/study/mocks/db';
import { createSeedMembers } from '../features/member/mocks/db';
import { createSeedUsers } from '../features/user/mocks/db';
import { createSeedAssignments, createSeedSubmissions } from '../features/assignment/mocks/db';
import { createSeedNotices } from '../features/notice/mocks/db';
import { createSeedNotification } from '../features/notification/mocks/db';
import { createSeedCalendar } from '../features/calendar/mocks/db';
import { enableBrowserFilePreviews } from '../shared/modules/files/mocks/attachments';
import { enableMockFilePersistence } from '../shared/modules/files/mocks/persistence';

enableBrowserFilePreviews();
createSeedUsers();
createSeedStudies();
createSeedMembers();
await createSeedAssignments();
await createSeedSubmissions();
createSeedNotices();
await createSeedComments();
createSeedNotification();
createSeedCalendar();
await enableMockFilePersistence();

export const worker = setupWorker(...handlers);
