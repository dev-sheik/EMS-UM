// Makes the PDFs for the manual's Documents tab: every printout EMS produces, from the real screens.
//   node recordings/documents.mjs [slug]...        (default: all that are ready)
// Needs the test stack (ems_test database). Ports come from E2E_SERVER_PORT / E2E_CLIENT_PORT (default 4100 / 5174).
// Output: ../../manual/public/library/generated/<slug>.pdf  (and a note of each page count)
// The data is made up (invented names), so the PDFs are safe to keep in the project.
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyLevelConfig, emptyStaff, emptyStudent, emptySubject } from '@ems/shared';
import { chromium } from '@playwright/test';
import pg from 'pg';

const SERVER = Number(process.env.E2E_SERVER_PORT ?? 4100);
const CLIENT = Number(process.env.E2E_CLIENT_PORT ?? 5174);
const API = `http://localhost:${SERVER}/api`;
const BASE = `http://localhost:${CLIENT}`;
const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '../../manual/public/library/generated');
mkdirSync(OUT, { recursive: true });
const YEAR = new Date().getFullYear();

/** Clears the test database's programmes (and everything under them), so each run starts from the same empty college. */
async function reset() {
  const url = new URL(process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '');
  if (url.pathname.slice(1) !== 'ems_test') throw new Error('Refusing to reset a database that is not called ems_test. Set E2E_DATABASE_URL.');
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  try { await c.query('TRUNCATE programmes, exam_halls, holidays, staff RESTART IDENTITY CASCADE'); } finally { await c.end(); }
}

// ---------- the API, signed in as the administrator ----------
let token = '';
async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}
const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b);
const put = (p, b) => call('PUT', p, b);

// ---------- a small, believable college ----------
const world = {};
async function seedWorld() {
  token = (await post('/auth/login', { loginId: 'admin', password: 'E2e-admin-password-1' })).accessToken;
  const node = { shortName: '', academicYear: YEAR };
  const level = await post('/programmes', { ...node, parentId: null, code: 'UG', name: 'Under Graduate', config: {
    ...emptyLevelConfig(), years: 3, semesters: 6,
    fees: { ...emptyLevelConfig().fees, applicationFee: 50, theoryFee: 150, arrearPerPaperFee: 50, improvementFee: 300 },
  } });
  const category = await post('/programmes', { ...node, parentId: level.id, code: 'BSC', name: 'B.Sc', config: null });
  const branch = await post('/programmes', { ...node, parentId: category.id, code: 'CS', name: 'Computer Science', config: null });
  const current = (await get('/settings/exam')).cycles?.find((c) => c.year === YEAR && c.semester === 'ODD' && c.term === 'END_SEMESTER');
  if (current) await post(`/settings/exam/cycles/${current.id}/current`, {});
  else await post('/settings/exam/cycles', { name: 'END SEMESTER', year: YEAR, semester: 'ODD', term: 'END_SEMESTER', makeCurrent: true });

  const subject = (code, name, subjectType, serialNo, subjectYear = YEAR) =>
    post('/subjects', { ...emptySubject(), semesterNo: 1, serialNo, code, name, subjectType, examFee: 150, arrearFee: 200, internalMax: 40, internalMin: 16, externalMax: 60, externalMin: 24, totalMax: 100, totalMin: 40, credits: 4, academicYear: subjectYear, branchId: branch.id });
  const subs = [
    ['CS101', 'Programming in C', 'COMMON'], ['CS102', 'Digital Fundamentals', 'COMMON'], ['CS103', 'Mathematics I', 'COMMON'],
    ['CS104', 'Communicative English', 'COMMON'], ['CS105', 'Environmental Studies', 'OPTIONAL'],
  ];
  for (const [i, [code, name, type]] of subs.entries()) await subject(code, name, type, i + 1);
  const arrear = await subject('CS001', 'Basic Mathematics (earlier year)', 'COMMON', 6, YEAR - 1);

  const names = [
    ['Arun Kumar', 'M'], ['Priya Lakshmi', 'F'], ['Karthik Raja', 'M'], ['Divya Bharathi', 'F'], ['Mohamed Rafi', 'M'],
    ['Sangeetha Devi', 'F'], ['Vignesh Babu', 'M'], ['Nandhini Sree', 'F'], ['Suresh Kannan', 'M'], ['Meena Kumari', 'F'],
  ];
  const students = [];
  for (const [i, [name, sex]] of names.entries()) {
    students.push(await post('/students', { ...emptyStudent(), admissionNo: `24CS${String(i + 1).padStart(3, '0')}`, name, gender: sex === 'M' ? 'MALE' : 'FEMALE', doorNoStreet: `${12 + i}, Gandhi Street`, phone: `98430${String(10000 + i * 137).slice(0, 5)}`, academicYear: YEAR, branchId: branch.id }));
  }
  Object.assign(world, { level, category, branch, arrear, students });
}

async function saveNominalRoll() {
  const screen = await get('/nominal-roll/screen');
  const f = screen.filter;
  const auto = await post(`/nominal-roll/auto?cycleId=${f.cycleId}&batchYear=${f.batchYear}&branchId=${f.branchId}`, {});
  const optional = auto.subjects.find((x) => x.code === 'CS105')?.id;
  await put('/nominal-roll', {
    ...f, version: null,
    students: auto.students.map((s, i) => ({
      studentId: s.studentId, semesterNo: s.semesterNo,
      subjects: [
        ...s.subjects,
        ...(optional === undefined || i % 2 ? [] : [{ subjectId: optional, kind: 'REGULAR', origin: 'MANUAL' }]),
        ...(i === 2 || i === 6 ? [{ subjectId: world.arrear.id, kind: 'ARREAR', origin: 'MANUAL' }] : []),
      ],
    })),
  });
}

/** Dates and sessions for the five papers, with question paper codes: what Exam Timetable, seating and attendance sheets are built on. */
async function saveTimetable() {
  const { filter } = await get('/nominal-roll/screen');
  const cycleId = filter.cycleId;
  await put('/exam-timetable/starts', { cycleId, starts: [{ branchId: world.branch.id, date: `${YEAR}-11-10` }] });
  const plan = await post('/exam-timetable/generate', { cycleId, branchId: world.branch.id, batchYear: null, kind: 'BOTH', replace: true, gapDays: 1, seatsPerSession: null });
  const code = new Map((await get(`/exam-timetable?cycleId=${cycleId}`)).rows.map((r) => [r.subjectId, r.code]));
  await put('/exam-timetable', { cycleId, entries: plan.entries.map((e) => ({ ...e, qpCode: `QP-${code.get(e.subjectId) ?? e.subjectId}` })) });
  Object.assign(world, { cycleId });
}

/** Internal and end semester marks for every student: mostly passes, a few just under the pass mark (for Moderation). */
async function seedMarks() {
  const { cycleId } = world;
  // A cycle published by an earlier run is locked, so open it before the marks go in.
  await put('/result-publications', { updates: [{ cycleId, published: false, publishedOn: '' }] });
  for (const [i, st] of world.students.entries()) {
    const got = await get(`/individual-marks?cycleId=${cycleId}&q=${encodeURIComponent(st.admissionNo ?? `24CS${String(i + 1).padStart(3, '0')}`)}`);
    const rows = got.rows;
    await put('/individual-marks', {
      cycleId, studentId: got.student.studentId,
      internal: rows.map((r, k) => ({ subjectId: r.subjectId, status: 'MARK', mark: 24 + ((i * 3 + k * 5) % 15) })),
      external: rows.map((r, k) => ({ subjectId: r.subjectId, status: 'MARK', mark: (i % 3 === 1 && r.code === 'CS103') ? 22 : 30 + ((i * 7 + k * 4) % 25) })),
      attendance: [],
    });
  }
}

/** Grade ranges and classification (kept between runs, so only added once), then the cycle's results are published. */
async function publishResults() {
  const once = async (path, body) => { try { await post(path, body); } catch (e) { if (!String(e.message).includes('409')) throw e; } };
  await once('/semester-grades', { effectiveFrom: 2020, bands: [
    { marksFrom: 90, marksTo: 100, classification: 'Outstanding', grade: 'O', gradePoint: 10 }, { marksFrom: 80, marksTo: 89, classification: 'Excellent', grade: 'A+', gradePoint: 9 },
    { marksFrom: 70, marksTo: 79, classification: 'Very Good', grade: 'A', gradePoint: 8 }, { marksFrom: 60, marksTo: 69, classification: 'Good', grade: 'B+', gradePoint: 7 },
    { marksFrom: 50, marksTo: 59, classification: 'Above Average', grade: 'B', gradePoint: 6 }, { marksFrom: 40, marksTo: 49, classification: 'Average', grade: 'C', gradePoint: 5 },
    { marksFrom: 0, marksTo: 39, classification: 'Re-appear', grade: 'RA', gradePoint: 0 } ] });
  await once('/final-classification', { effectiveFrom: 2020, bands: [
    { cgpaFrom: 8.5, cgpaTo: 10, grade: 'O', firstAttemptClassification: 'First Class with Distinction', arrearClassification: 'First Class', rejoinClassification: 'First Class' },
    { cgpaFrom: 6.5, cgpaTo: 8.49, grade: 'A', firstAttemptClassification: 'First Class', arrearClassification: 'Second Class', rejoinClassification: 'Second Class' },
    { cgpaFrom: 5, cgpaTo: 6.49, grade: 'B', firstAttemptClassification: 'Second Class', arrearClassification: 'Third Class', rejoinClassification: 'Third Class' },
    { cgpaFrom: 0, cgpaTo: 4.99, grade: 'C', firstAttemptClassification: 'Pass', arrearClassification: 'Pass', rejoinClassification: 'Pass' } ] });
  await put('/result-publications', { updates: [{ cycleId: world.cycleId, published: true, publishedOn: `${YEAR}-12-20` }] });
}

/** Staff, halls, holidays, an internal test and its timetable, appointments, a practical sitting and duties. */
async function seedExtras() {
  const { cycleId } = world;
  const staffRows = [
    ['INTERNAL', 'Dr. R. Meenakshi', 'ST001', 'FEMALE', 'Professor and Head'], ['INTERNAL', 'Mr. S. Balamurugan', 'ST002', 'MALE', 'Assistant Professor'],
    ['INTERNAL', 'Mrs. K. Revathi', 'ST003', 'FEMALE', 'Assistant Professor'], ['EXTERNAL', 'Dr. P. Gnanasekaran', 'EX001', 'MALE', 'Professor'],
    ['EXTERNAL', 'Dr. V. Lakshmanan', 'EX002', 'MALE', 'Associate Professor'],
  ];
  world.staff = [];
  for (const [category, name, code, gender, designation] of staffRows) {
    const ext = category === 'EXTERNAL';
    world.staff.push(await post('/staff', { ...emptyStaff(), category, name, code, gender, designation, qualification: 'M.Sc., Ph.D.', phone: '9840012345',
      ...(ext ? { institution: 'Government Arts College, Salem', collegeAddress: '12, College Road, Salem', collegePin: '636007', collegePhone: '04272445566', collegeEmail: 'office@gacsalem.example' } : {}) }));
  }
  world.halls = [];
  for (const name of ['Hall A', 'Hall B']) world.halls.push(await post('/exam-halls', { name, rowCount: 5, columnCount: 4, numberingOrder: 'VERTICAL', direction: 'STRAIGHT', occupants: 20, damagedSeats: [] }));

  for (const [d, n] of [[`${YEAR}-01-01`, "New Year's Day"], [`${YEAR}-01-14`, 'Pongal'], [`${YEAR}-01-26`, 'Republic Day'], [`${YEAR}-08-15`, 'Independence Day'], [`${YEAR}-10-20`, 'Deepavali'], [`${YEAR}-12-25`, 'Christmas']]) {
    await post('/holidays', { date: d, nature: n, isFullDay: true, periods: [] });
  }
  await post('/holidays/sundays', { year: YEAR });

  world.test = await post('/internal-tests', { levelId: world.level.id, code: 'CIA1', name: 'Continuous Internal Assessment I', hasMark: true, hasTqa: false, hasAttendance: false,
    theoryTestMax: 50, theoryTqaMax: null, theoryHoursMark: null, practicalTestMax: null, practicalTqaMax: null, practicalHoursMark: null, projectTestMax: null, projectTqaMax: null, projectHoursMark: null,
    attendanceClosureDate: '', attendancePrescribedHours: null, generalCode: '', generalName: '' });
  const subs = (await get(`/exam-timetable?cycleId=${cycleId}`)).rows.filter((r) => r.code.startsWith('CS10'));
  await put('/internal-test-timetable', { cycleId, testId: world.test.id, entries: subs.map((r, i) => ({ subjectId: r.subjectId, examDate: `${YEAR}-09-${String(8 + i * 2).padStart(2, '0')}`, session: 'FORENOON' })) });
  world.papers = subs;

  // A practical paper, then letters, a practical sitting and duties.
  const lab = await post('/subjects', { ...emptySubject(), semesterNo: 1, serialNo: 7, code: 'CS1P1', name: 'Programming in C Lab', subjectType: 'COMMON', category: 'PRACTICAL', examFee: 150, arrearFee: 200, academicYear: YEAR, branchId: world.branch.id });
  const [intStaff1, intStaff2, intStaff3, ext1, ext2] = world.staff;
  const day = (n) => `${YEAR}-12-${String(n).padStart(2, '0')}`;
  const cs101 = subs.find((r) => r.code === 'CS101');
  await post('/examiner-appointments/appointments', { cycleId, subjectId: cs101.subjectId, mode: 'THEORY', examinerId: ext1.id, refNo: '', letterDate: `${YEAR}-11-25`, dates: [{ date: day(2), session: 'FORENOON' }, { date: day(3), session: 'FORENOON' }], scripts: null });
  await post('/examiner-appointments/appointments', { cycleId, subjectId: subs.find((r) => r.code === 'CS102').subjectId, mode: 'THEORY', examinerId: ext2.id, refNo: '', letterDate: `${YEAR}-11-25`, dates: [{ date: day(2), session: 'AFTERNOON' }], scripts: null });
  for (const [r, setter] of [[cs101, ext1], [subs.find((x) => x.code === 'CS103'), ext2]]) {
    await post('/qp-setting/offers', { cycleId, qpCode: `QP-${r.code}`, subjectId: r.subjectId, setName: 'A', setterId: setter.id, refNo: '', letterDate: `${YEAR}-10-05`, expectedDate: `${YEAR}-10-25`, maxMarks: 75, setCount: 1, schemeCount: 1, translation: false, receivedDate: '', usage: null, remarks: '', reusedFromId: null });
  }
  await post('/practical-schedules', { cycleId, subjectId: lab.id, batchYear: YEAR, section: '', examDate: `${YEAR}-12-08`, session: 'FORENOON', fromTime: '09:30', toTime: '12:30', venue: 'Computer Lab 1', regFrom: '24CS001', regTo: '24CS010', internalExaminerId: intStaff1.id, externalExaminerId: ext1.id, strength: 10 });

  await put('/settings/institution/rates', { rates: [{ dutyKey: 'hall-superintendent', claimHalfDay: 300, claimFullDay: 600, claimPerUnit: null, daHalfDay: 150, daFullDay: 300 }] });
  const screen = await get(`/duty-allotments/screen?cycleId=${cycleId}`);
  const rate = (key) => screen.rates.find((r) => r.dutyKey === key)?.id;
  for (const [staff, key, date, hall] of [[intStaff1, 'hall-superintendent', 10, world.halls[0]], [intStaff2, 'hall-superintendent', 10, world.halls[1]], [intStaff3, 'hall-superintendent', 12, world.halls[0]], [intStaff2, 'hall-superintendent', 12, world.halls[1]]]) {
    await post('/duty-allotments', { cycleId, rateId: rate(key), staffId: staff.id, session: 'FORENOON', hallId: hall.id, subjectId: null, quantity: null, examDate: `${YEAR}-11-${date}` });
  }
  world.lab = lab;
}

// ---------- capture ----------
/** Opens a screen, runs `trigger` (which clicks the Print button), then saves what the print preview would show. */
async function capture(browser, slug, screen, trigger, { landscape } = {}) {
  // A fresh browser context each time: a sign-in session is single-use and cannot be shared.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000); // the dev server compiles a screen the first time it is opened
  await page.addInitScript(() => {
    window.__printed = 0;
    window.print = () => { window.__printed += 1; };
  });
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Login ID').fill('admin');
  await page.getByLabel('Password').fill('E2e-admin-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/$/);
  await page.goto(`${BASE}${screen}`);
  await page.waitForLoadState('networkidle');
  try {
    await trigger(page);
  } catch (e) {
    if (process.env.DOC_DEBUG) await page.screenshot({ path: join(process.env.DOC_DEBUG, `${slug}-FAIL.png`), fullPage: true });
    throw e;
  }
  await page.waitForFunction(() => window.__printed > 0, null, { timeout: 15000 });
  await page.waitForTimeout(600); // images (photos, logo, barcodes) finish drawing
  await page.emulateMedia({ media: 'print' });
  const path = join(OUT, `${slug}.pdf`);
  if (process.env.DOC_DEBUG) await page.screenshot({ path: join(process.env.DOC_DEBUG, `${slug}.png`), fullPage: true });
  await page.pdf({ path, preferCSSPageSize: true, printBackground: true, ...(landscape === undefined ? {} : { landscape }) });
  await ctx.close();
  console.log(`${slug}.pdf  ${(statSync(path).size / 1024).toFixed(0)} KB`);
}

/** The holiday list builds its own page in a hidden frame and prints that: take the frame's page as it is. */
async function captureHolidays(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Login ID').fill('admin');
  await page.getByLabel('Password').fill('E2e-admin-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/$/);
  await page.goto(`${BASE}/setup/holidays`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /more|actions|menu/i }).first().click().catch(() => {});
  await page.getByRole('menuitem', { name: 'Print list' }).or(page.getByRole('button', { name: 'Print list' })).first().click();
  const handle = await page.waitForSelector('iframe[style*="position:fixed"], iframe[style*="position: fixed"]', { state: 'attached' });
  const frame = await handle.contentFrame();
  await frame.waitForSelector('table tbody tr');
  await page.waitForTimeout(800);
  const html = await frame.content();
  const printPage = await ctx.newPage();
  await printPage.setContent(html, { waitUntil: 'load' });
  await printPage.emulateMedia({ media: 'print' });
  const path = join(OUT, 'holiday-list.pdf');
  await printPage.pdf({ path, preferCSSPageSize: true, printBackground: true });
  await ctx.close();
  console.log(`holiday-list.pdf  ${(statSync(path).size / 1024).toFixed(0)} KB`);
}

/** Picks the first real choice (after "All") of a drop-down, then waits for the screen to load. */
const pickFirst = async (p, id) => { await p.locator(`#${id}`).selectOption({ index: 1 }); await p.waitForTimeout(1200); };
const role = (p, name, opts = {}) => p.getByRole('button', { name, ...opts });

/** Seats the day's students in Hall A and saves the plan, then presses the given print button. */
const seatingThen = (button) => async (p) => {
  await p.waitForTimeout(1500);
  if (await role(p, button).isEnabled()) return role(p, button).click(); // the plan was saved by an earlier job
  await role(p, /^Hall selection/).click();
  await p.getByRole('checkbox', { name: /Hall A/ }).check();
  await p.locator('button', { hasText: '>>>' }).click();
  await role(p, 'Save', { exact: true }).last().click();
  await p.waitForTimeout(800);
  await role(p, 'Save', { exact: true }).first().click();
  await p.waitForTimeout(1500);
  await role(p, button).click();
};

const jobs = {
  'grade-sheet': (b) => capture(b, 'grade-sheet', '/results/consolidated-grade-sheet', async (p) => {
    await p.locator('#gs-batch').selectOption(String(YEAR)); await p.waitForTimeout(1500);
    await p.getByText('Arun Kumar').first().click(); await p.waitForTimeout(2500);
    await role(p, 'Print', { exact: true }).click();
  }),
  'internal-marks-sheet': (b) => capture(b, 'internal-marks-sheet', '/exam-preparation/internal-marks-processing', (p) => role(p, 'Print PDF').click()),
  'moderation-report': (b) => capture(b, 'moderation-report', '/results/moderation', async (p) => { await role(p, 'Run').click(); await p.waitForTimeout(2500); await role(p, 'PDF', { exact: true }).click(); }),
  'seating-plan': (b) => capture(b, 'seating-plan', '/exam-preparation/seating-plans', seatingThen('Hall charts')),
  'seating-register-list': (b) => capture(b, 'seating-register-list', '/exam-preparation/seating-plans', seatingThen('Register list')),
  'seating-hall-lists': (b) => capture(b, 'seating-hall-lists', '/exam-preparation/seating-plans', seatingThen('Hall-wise lists')),
  'dummy-numbering-bref': (b) => capture(b, 'dummy-numbering-bref', '/exam-preparation/dummy-numbering', async (p) => { await pickFirst(p, 'dn-date'); await pickFirst(p, 'dn-session'); await p.getByPlaceholder('Starting number').fill('5001'); await role(p, 'Ordered').click(); await role(p, 'Save', { exact: true }).click(); await p.waitForTimeout(1500); await role(p, 'Print B.REF').click(); }),
  'examiner-appointment-letter': (b) => capture(b, 'examiner-appointment-letter', '/exam-preparation/examiner-appointments', (p) => role(p, 'Print letter').first().click()),
  'qp-setter-appointment-letter': (b) => capture(b, 'qp-setter-appointment-letter', '/exam-preparation/qp-setting-receipts', (p) => role(p, /^Print all appointments/).click()),
  'practical-cover-sheet': (b) => capture(b, 'practical-cover-sheet', '/exam-preparation/practical-schedules', (p) => role(p, /^Cover sheets/).click()),
  'duty-claim-sheet': (b) => capture(b, 'duty-claim-sheet', '/exam-preparation/duty-allotments', async (p) => { await role(p, 'Claims', { exact: true }).click(); await role(p, /^Print claim sheets/).click(); }),
  'end-semester-attendance': (b) => capture(b, 'end-semester-attendance', '/exam-preparation/end-semester-attendance', async (p) => { await pickFirst(p, 'at-date'); await pickFirst(p, 'at-session'); await role(p, 'Print Attendance Report').click(); }),
  'internal-test-attendance': (b) => capture(b, 'internal-test-attendance', '/exam-preparation/internal-test-attendance', async (p) => { await pickFirst(p, 'ta-date'); await pickFirst(p, 'ta-session'); await role(p, 'Print Attendance Report').click(); }),
  'holiday-list': (b) => captureHolidays(b),
  'internal-test-timetable': (b) => capture(b, 'internal-test-timetable', '/exam-preparation/internal-test-timetable', (p) => p.getByRole('button', { name: 'Print', exact: true }).click()),
  'exam-timetable': (b) => capture(b, 'exam-timetable', '/exam-preparation/exam-timetable', (p) => p.getByRole('button', { name: 'Print', exact: true }).click()),
  'nominal-roll': (b) => capture(b, 'nominal-roll', '/exam-preparation/nominal-roll', (p) => p.getByRole('button', { name: 'Print', exact: true }).click()),
  'exam-application-form': (b) => capture(b, 'exam-application-form', '/exam-preparation/exam-application-forms', (p) => p.getByRole('button', { name: /^Print all/ }).click()),
  'student-strength-abstract': (b) => capture(b, 'student-strength-abstract', '/reports/student-strength-abstract', (p) => p.getByRole('button', { name: 'PDF', exact: true }).click()),
};

const wanted = process.argv.slice(2);
const todo = wanted.length ? wanted : Object.keys(jobs);
const unknown = todo.filter((s) => !jobs[s]);
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Known: ${Object.keys(jobs).join(', ')}`);

await reset();
await seedWorld();
await saveNominalRoll();
await saveTimetable();
await seedExtras();
await seedMarks();
await publishResults();
const browser = await chromium.launch();
let failed = 0;
for (const slug of todo) {
  try { await jobs[slug](browser); } catch (e) { failed++; console.error(`${slug}: FAILED ${e.message.split('\n')[0]}`); }
}
await browser.close();
process.exit(failed ? 1 : 0);
