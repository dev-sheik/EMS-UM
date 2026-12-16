import { request as playwrightRequest, type APIRequestContext } from '@playwright/test';
import { emptyLevelConfig, emptyStudent, emptySubject, type NominalRollData, type StudentFields, type SubjectFields } from '@ems/shared';
import { ADMIN_LOGIN, ADMIN_PASSWORD, SERVER_PORT } from '../env.js';

const API = `http://localhost:${SERVER_PORT}/api`;

/** A small API client that is signed in as the administrator, for preparing test data quickly. */
export async function adminApi() {
  const context: APIRequestContext = await playwrightRequest.newContext();
  const login = await context.post(`${API}/auth/login`, { data: { loginId: ADMIN_LOGIN, password: ADMIN_PASSWORD } });
  const { accessToken } = (await login.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}` };

  async function send<T>(method: 'post' | 'put', path: string, data: unknown): Promise<T> {
    const response = await context[method](`${API}${path}`, { headers, data });
    if (!response.ok()) throw new Error(`${method.toUpperCase()} ${path} failed (${response.status()}): ${await response.text()}`);
    return (await response.json()) as T;
  }
  return {
    get: async <T>(path: string): Promise<T> => {
      const response = await context.get(`${API}${path}`, { headers });
      if (!response.ok()) throw new Error(`GET ${path} failed (${response.status()}): ${await response.text()}`);
      return (await response.json()) as T;
    },
    post: <T>(path: string, data: unknown) => send<T>('post', path, data),
    put: <T>(path: string, data: unknown) => send<T>('put', path, data),
    delete: async (path: string): Promise<void> => {
      const response = await context.delete(`${API}${path}`, { headers });
      if (!response.ok()) throw new Error(`DELETE ${path} failed (${response.status()}): ${await response.text()}`);
    },
    close: () => context.dispose(),
  };
}

export interface RollFixture {
  branchId: number;
  year: number;
  studentIds: { a: number; b: number };
  /** RS3, an earlier-year subject used as an arrear. */
  arrearSubjectId: number;
}

/**
 * One level, category and branch, the current exam (the given year, Odd semester, End semester), two subjects
 * of semester 1 (one common, one optional), two earlier-year subjects (to search for as arrears or swaps) and two
 * active students of the batch that is in semester 1.
 */
export async function seedNominalRollData(year: number): Promise<RollFixture> {
  const api = await adminApi();
  try {
    // Every programme record is saved under a batch from Setup → Entity Setting.
    const node = { shortName: '', academicYear: year };
    const level = await api.post<{ id: number }>('/programmes', { ...node, parentId: null, code: 'RL', name: 'Roll Level', config: {
        ...emptyLevelConfig(),
        years: 4,
        semesters: 8,
        // Fees for the examination application forms: 100 to apply, 150 for a theory paper, 50 more for an arrear paper.
        fees: { ...emptyLevelConfig().fees, applicationFee: 100, theoryFee: 150, arrearPerPaperFee: 50, improvementFee: 300 },
      },
    });
    const category = await api.post<{ id: number }>('/programmes', { ...node, parentId: level.id, code: 'RC', name: 'Roll Category', config: null });
    const branch = await api.post<{ id: number }>('/programmes', { ...node, parentId: category.id, code: 'RB', name: 'Roll Branch', config: null });

    await api.put('/settings/exam/current-exam', { name: 'END SEMESTER', year, semester: 'ODD', term: 'END_SEMESTER' });

    const subject = (code: string, name: string, subjectType: SubjectFields['subjectType'], serialNo: number, subjectYear = year) =>
      // A paper's fee comes from its subject only: 150 for a regular paper, 200 for an arrear paper.
      api.post<{ id: number }>('/subjects', { ...emptySubject(), semesterNo: 1, serialNo, code, name, subjectType, examFee: 150, arrearFee: 200, academicYear: subjectYear, branchId: branch.id });
    await subject('RS1', 'Roll Common Subject', 'COMMON', 1);
    await subject('RS2', 'Roll Optional Subject', 'OPTIONAL', 2);
    const arrearSubject = await subject('RS3', 'Roll Arrear Subject', 'COMMON', 3, year - 1);
    await subject('RS4', 'Roll Elective Subject', 'COMMON', 4, year - 1);

    const student = (admissionNo: string, name: string) =>
      api.post<{ id: number }>('/students', { ...emptyStudent(), admissionNo, name, doorNoStreet: '1 Test Street', phone: '9999999999', academicYear: year, branchId: branch.id } satisfies Partial<StudentFields> & Record<string, unknown>);
    const a = await student('RA001', 'Roll Student A');
    const b = await student('RB001', 'Roll Student B');
    return { branchId: branch.id, year, studentIds: { a: a.id, b: b.id }, arrearSubjectId: arrearSubject.id };
  } finally {
    await api.close();
  }
}

/**
 * Saves a nominal roll for the seeded batch: Auto's ticks, the optional subject RS2 ticked for both students, and RS3 (an
 * earlier-year subject) as an arrear for the first student. Run after seedNominalRollData.
 */
export async function saveNominalRoll(fixture: RollFixture): Promise<void> {
  const api = await adminApi();
  try {
    const screen = await api.get<{ filter: { cycleId: number; batchYear: number; branchId: number } }>('/nominal-roll/screen');
    const f = screen.filter;
    const auto = await api.post<NominalRollData>(`/nominal-roll/auto?cycleId=${f.cycleId}&batchYear=${f.batchYear}&branchId=${f.branchId}`, {});
    const idOf = (code: string) => auto.subjects.find((x) => x.code === code)?.id;
    const optional = idOf('RS2');
    const arrear: number | undefined = fixture.arrearSubjectId;
    await api.put('/nominal-roll', {
      ...f,
      version: null,
      students: auto.students.map((s) => ({
        studentId: s.studentId,
        semesterNo: s.semesterNo,
        subjects: [
          ...s.subjects,
          ...(optional === undefined ? [] : [{ subjectId: optional, kind: 'REGULAR', origin: 'MANUAL' }]),
          ...(arrear !== undefined && s.studentId === fixture.studentIds.a ? [{ subjectId: arrear, kind: 'ARREAR', origin: 'MANUAL' }] : []),
        ],
      })),
    });
  } finally {
    await api.close();
  }
}
