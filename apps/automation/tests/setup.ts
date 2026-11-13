import { expect, test as setup } from '@playwright/test';
import { ADMIN_LOGIN, ADMIN_PASSWORD, READER_LOGIN, READER_PASSWORD, SERVER_PORT } from '../env.js';

const API = `http://localhost:${SERVER_PORT}/api`;

/** A user who can only read Programmes & Branches, for the read-only checks. */
setup('create a read-only user', async ({ request }) => {
  const login = await request.post(`${API}/auth/login`, { data: { loginId: ADMIN_LOGIN, password: ADMIN_PASSWORD } });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = (await login.json()) as { accessToken: string };

  const created = await request.post(`${API}/users`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      loginId: READER_LOGIN,
      name: 'E2E Reader',
      isActive: true,
      commencesOn: null,
      expiresOn: null,
      loginRestricted: false,
      mustChangePassword: false,
      roleIds: [],
      restrictions: [],
      overrides: [
        { module: 'programmes-branches', level: 'READ', expiresAt: null, reason: null },
        { module: 'nominal-roll', level: 'READ', expiresAt: null, reason: null },
        { module: 'student-subject-changes', level: 'READ', expiresAt: null, reason: null },
        { module: 'qp-code-assignment', level: 'READ', expiresAt: null, reason: null },
        { module: 'exam-timetable', level: 'READ', expiresAt: null, reason: null },
        { module: 'exam-application-forms', level: 'READ', expiresAt: null, reason: null },
        { module: 'qp-setting-receipts', level: 'READ', expiresAt: null, reason: null },
        { module: 'examiner-appointments', level: 'READ', expiresAt: null, reason: null },
        { module: 'internal-test-timetable', level: 'READ', expiresAt: null, reason: null },
      ],
      password: READER_PASSWORD,
    },
  });
  // 409 means the user is already there from an earlier run, which is fine.
  expect([201, 409]).toContain(created.status());
});
