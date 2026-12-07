import { expect, test } from './fixtures.js';
import type { QaWorld } from './e2e-world.js';
import { currentCycleId, staffRows } from './qps-db.js';
import { buildQps, dateTheTimetable, newOffer, offerBody, qp, qpsData, qpsScreen, qpsWorld, REF_FORMAT, referencePrefix, releaseQps, setter, L } from './qps-data.js';

/**
 * QUESTION PAPER SETTING AND RECEIPTS (EP-05), area 1: what the screen and the plain read answer (QPS-101 .. QPS-111). Papers are the cycle's timetable entries that have a
 * question paper code; subjects sharing a code are ONE paper. Setters offered on the screen are ACTIVE staff flagged for question paper setting. Each test builds its own branch,
 * subjects and papers (through the Question Paper Code Assignment endpoint, a fixture dependency) and looks at its own papers only.
 */
let w: QaWorld;
let s1: { id: number; name: string };
test.beforeAll(async () => {
  w = await qpsWorld();
  s1 = await setter(w, 'View Setter One');
});
test.afterAll(async () => {
  await releaseQps(w);
});

test('QPS-101 the screen answers with the cycles, the branches, the setters, the department list and the papers and offers of the chosen cycle', async () => {
  const f = await buildQps(w, 'V101');
  const A = await f.subject('A1');
  const P = await f.paper(qp('V101', 'A'), [A]);
  const r = await qpsScreen(w.admin, f.cycleId);
  expect(r.status).toBe(200);
  expect(r.body.cycleId).toBe(f.cycleId);
  expect(r.body.cycles.find((c) => c.id === f.cycleId)).toMatchObject({ year: 2041, semester: 'ODD', term: 'END_SEMESTER', isCurrent: false });
  expect(r.body.branches.map((b) => b.id)).toContain(f.branchId);
  expect(r.body.setters.map((s) => s.id)).toContain(s1.id);
  expect(Array.isArray(r.body.departments)).toBe(true);
  expect(r.body.papers.filter((p) => p.branchId === f.branchId)).toEqual([{ qpCode: P.qpCode, subjectId: A.id, code: A.code, name: A.name, semesterNo: 3, branchId: f.branchId, branch: f.tree.branch.name, branchIds: [f.branchId], department: expect.any(String), alsoFor: [], examDate: '' }]);
  expect(r.body.offers.filter((o) => o.qpCode === P.qpCode)).toEqual([]);
  expect(r.body.nextRefNo).toMatch(REF_FORMAT);
});

test('QPS-102 the plain read answers with the same papers and offers as the screen (and a reference number of the same form)', async () => {
  const f = await buildQps(w, 'V102');
  const A = await f.subject('A1');
  const P = await f.paper(qp('V102', 'A'), [A]);
  await newOffer(w.admin, offerBody(f.cycleId, P, s1.id, { setName: 'A', maxMarks: 75 }));
  await newOffer(w.admin, offerBody(f.cycleId, P, s1.id, { setName: 'B' }));
  const screen = await qpsScreen(w.admin, f.cycleId);
  const plain = await qpsData(w.admin, f.cycleId);
  expect(plain.status).toBe(200);
  expect(Object.keys(plain.body).sort()).toEqual(['cycleId', 'nextRefNo', 'offers', 'papers']);
  expect(plain.body.cycleId).toBe(screen.body.cycleId);
  expect(plain.body.papers).toEqual(screen.body.papers);
  expect(plain.body.offers).toEqual(screen.body.offers);
  expect(plain.body.nextRefNo).toMatch(REF_FORMAT); // drawn at random on every read, so only its form is compared
  expect(plain.body.offers.filter((o) => o.qpCode === P.qpCode).map((o) => o.setName)).toEqual(['A', 'B']);
});

test('QPS-103 only subjects with a non-empty question paper code make a paper: a dated subject with no code and a subject with no entry are not listed', async () => {
  const f = await buildQps(w, 'V103');
  const [A, B, C] = [await f.subject('A1'), await f.subject('A2'), await f.subject('A3')];
  const P = await f.paper(qp('V103', 'A'), [A]);
  expect((await dateTheTimetable(w.admin, f.cycleId, [{ subjectId: B.id, qpCode: '', examDate: '2041-03-10', session: 'FORENOON' }])).status).toBe(200); // an entry with a date but no code
  const mine = (await qpsData(w.admin, f.cycleId)).body.papers.filter((p) => p.branchId === f.branchId);
  expect(mine.map((p) => p.qpCode)).toEqual([P.qpCode]);
  expect(mine.map((p) => p.subjectId)).not.toContain(B.id);
  expect(mine.map((p) => p.subjectId)).not.toContain(C.id);
  expect(mine.flatMap((p) => p.alsoFor)).toEqual([]);
});

test('QPS-104 subjects that share a code are one paper: the first subject stands for it and the others are listed as also for', async () => {
  // Under the COE rule subjects share a code only when they are the same subject code (in different branches): three branches, one subject code.
  const f = await buildQps(w, 'V104');
  const g = await buildQps(w, 'V104g', 'main', { namespace: 'V104' });
  const h = await buildQps(w, 'V104h', 'main', { namespace: 'V104' });
  const [A1, A2, A3, B] = [await f.subject('A1'), await g.subject('A1'), await h.subject('A1'), await f.subject('B1')];
  expect([A2.code, A3.code]).toEqual([A1.code, A1.code]);
  expect(B.code).not.toBe(A1.code);
  const X = qp('V104', 'X');
  const Y = qp('V104', 'Y');
  await f.paper(X, [A1, A2, A3]);
  await f.paper(Y, [B]);
  // The server lists the entries of a paper by branch id, so the subject that stands for it is the one in the branch with the lowest id: worked out here, not assumed from the order the branches were made in.
  const members = [[f, A1], [g, A2], [h, A3]] as const;
  const [firstFixture, first] = [...members].sort((p, q) => p[0].branchId - q[0].branchId)[0]!;
  const papers = (await qpsData(w.admin, f.cycleId)).body.papers.filter((p) => p.qpCode === X || p.qpCode === Y);
  expect(papers).toHaveLength(2);
  const px = papers.find((p) => p.qpCode === X)!;
  expect(px).toMatchObject({ subjectId: first.id, code: first.code, name: first.name, semesterNo: 3, branchId: firstFixture.branchId, branch: firstFixture.tree.branch.name });
  expect([...px.alsoFor].sort()).toEqual([A1.code, A1.code]); // the other two subjects are the same subject code
  expect(papers.find((p) => p.qpCode === Y)).toMatchObject({ subjectId: B.id, alsoFor: [] });
});

test('QPS-105 papers are listed by branch, semester, the order the subjects were set up in, then code', async () => {
  const f = await buildQps(w, 'V105');
  const C1 = await f.subject('C1'); // semester 3, set up first
  const D1 = await f.subject('D1', { semesterNo: 1 });
  const E1 = await f.subject('E1'); // semester 3, set up after C1
  for (const [s, k] of [[C1, 'C'], [D1, 'D'], [E1, 'E']] as const) await f.paper(qp('V105', k), [s]);
  const codes = (await qpsData(w.admin, f.cycleId)).body.papers.filter((p) => p.branchId === f.branchId).map((p) => p.code);
  expect(codes).toEqual([D1.code, C1.code, E1.code]);
});

test('QPS-106 the setters offered are the ACTIVE staff flagged for UG or PG question paper setting, and no others', async () => {
  const ug = await w.staff('V106 UG', { qpSettingUg: true });
  const pg = await w.staff('V106 PG', { qpSettingPg: true });
  const both = await w.staff('V106 Both', { qpSettingUg: true, qpSettingPg: true });
  const none = await w.staff('V106 Unflagged', { valuationUg: true }); // flagged for something else
  const relieved = await w.staff('V106 Relieved', { qpSettingUg: true, status: 'RELIEVED' });
  const retired = await w.staff('V106 Retired', { qpSettingPg: true, status: 'RETIRED' });
  const listed = (await qpsScreen(w.admin)).body.setters;
  const ids = listed.map((s) => s.id);
  for (const s of [ug, pg, both]) expect(ids, s.name).toContain(s.id);
  for (const s of [none, relieved, retired]) expect(ids, s.name).not.toContain(s.id);
  expect(listed.find((s) => s.id === ug.id)).toMatchObject({ name: ug.name, qpSettingUg: true, qpSettingPg: false });
  expect(listed.find((s) => s.id === pg.id)).toMatchObject({ qpSettingUg: false, qpSettingPg: true });
  expect(listed.find((s) => s.id === both.id)).toMatchObject({ qpSettingUg: true, qpSettingPg: true });
  expect((await staffRows([relieved.id, retired.id])).map((r) => r.status)).toEqual(['RELIEVED', 'RETIRED']); // stored as they were made
});

test('QPS-107 a setter is shown with the profile the screen needs: category, designation, institution, the college e-mail and phone first, else the residential ones', async () => {
  const college = await w.staff('V107 College', { designation: 'Professor', qualification: 'M.E., Ph.D.', yearsOfExperience: 12, institution: 'QA Test Institute', category: 'EXTERNAL', collegeEmail: 'college@example.invalid', collegePhone: '000-1111', residentialEmail: 'home@example.invalid', residentialPhone: '000-2222', qpSettingUg: true });
  const home = await w.staff('V107 Home', { collegeEmail: '', collegePhone: '', residentialEmail: 'home2@example.invalid', residentialPhone: '000-3333', qpSettingUg: true });
  const listed = (await qpsScreen(w.admin)).body.setters;
  expect(listed.find((s) => s.id === college.id)).toMatchObject({ category: 'EXTERNAL', designation: 'Professor', qualification: 'M.E., Ph.D.', yearsOfExperience: 12, institution: 'QA Test Institute', email: 'college@example.invalid', phone: '000-1111', handling: '' });
  expect(listed.find((s) => s.id === home.id)).toMatchObject({ category: 'INTERNAL', email: 'home2@example.invalid', phone: '000-3333' });
});

test('QPS-108 the cycle chosen decides the papers: each cycle lists its own, and no cycle given opens on the current exam cycle', async () => {
  const f = await buildQps(w, 'V108');
  const g = await buildQps(w, 'V108g', 'other');
  const A = await f.subject('A1');
  const G = await g.subject('G1');
  await f.paper(qp('V108', 'A'), [A]);
  await g.paper(qp('V108', 'G'), [G]);
  const inMain = (await qpsData(w.admin, f.cycleId)).body.papers.map((p) => p.qpCode);
  const inOther = (await qpsData(w.admin, g.cycleId)).body.papers.map((p) => p.qpCode);
  expect(inMain).toContain(qp('V108', 'A'));
  expect(inMain).not.toContain(qp('V108', 'G'));
  expect(inOther).toContain(qp('V108', 'G'));
  expect(inOther).not.toContain(qp('V108', 'A'));
  const opened = await qpsScreen(w.admin);
  expect(opened.body.cycleId).toBe(await currentCycleId());
  expect(opened.body.papers.map((p) => p.qpCode)).not.toContain(qp('V108', 'A'));
});

test('QPS-109 an unknown cycle: the plain read answers with nothing, the screen falls back to the current cycle, a cycle that is not a positive whole number counts as none given', async () => {
  const empty = (cycleId: number | null) => ({ cycleId, papers: [], offers: [], nextRefNo: '' });
  const unknown = await qpsData(w.admin, 2100000000);
  expect(unknown.status).toBe(200);
  expect(unknown.body).toEqual(empty(2100000000));
  for (const bad of ['abc', '0', '-1', '1.5', '']) {
    const r = await w.admin.get(`/qp-setting?cycleId=${bad}`);
    expect(r.status, bad).toBe(200);
    expect(r.body, bad).toEqual(empty(null));
  }
  expect((await qpsData(w.admin)).body).toEqual(empty(null));
  const screen = await qpsScreen(w.admin, 2100000000);
  expect(screen.status).toBe(200);
  expect(screen.body.cycleId).toBe(await currentCycleId());
});

test('QPS-110 the reference number a new request would get is the institution short name, COE, the cycle\'s year and three digits', async () => {
  for (const name of ['main', 'other'] as const) {
    const f = await buildQps(w, `V110${name[0]}`, name);
    const next = (await qpsData(w.admin, f.cycleId)).body.nextRefNo;
    expect(next).toMatch(REF_FORMAT);
    expect(next.split('/')[2]).toBe(String(f.exam));
    const prefix = await referencePrefix(f.exam);
    if (prefix !== null) expect(next.startsWith(prefix)).toBe(true); // the short name comes from the Institution settings, which this suite only reads
  }
});

test('QPS-111 setters are listed by name', async () => {
  const zulu = await w.staff('V111 Zulu', { qpSettingUg: true });
  const alpha = await w.staff('V111 Alpha', { qpSettingUg: true });
  const names = (await qpsScreen(w.admin)).body.setters.map((s) => s.id);
  expect(names.indexOf(alpha.id)).toBeGreaterThanOrEqual(0);
  expect(names.indexOf(alpha.id)).toBeLessThan(names.indexOf(zulu.id));
});

test('QPS-112 a paper shows the exam date from the timetable, and an offer is listed with its setter\'s name and designation', async () => {
  const f = await buildQps(w, 'V112');
  const A = await f.subject('A1');
  const P = await f.paper(qp('V112', 'A'), [A]);
  expect((await dateTheTimetable(w.admin, f.cycleId, [{ subjectId: A.id, qpCode: P.qpCode, examDate: '2041-03-10', session: 'FORENOON' }])).status).toBe(200);
  const offer = await newOffer(w.admin, offerBody(f.cycleId, P, s1.id, { letterDate: L }));
  expect(offer).toMatchObject({ setterId: s1.id, setterName: s1.name, setterDesignation: 'Professor', reusedFromId: null, reusedFromLabel: '' });
  const paper = (await qpsData(w.admin, f.cycleId)).body.papers.find((p) => p.qpCode === P.qpCode);
  expect(paper?.examDate).toBe('2041-03-10');
});
