# Exam Timetable
**Code:** EP-07 · **Menu:** Exam Preparation

## What this screen is for
Here you set the exam date and session (FN or AN) for each subject of an exam. You can type them by hand, or let the system place them for you. You can also check that no student has a clash.

## Before you start
- Add the exam under **Setup → Exam Settings**.
- Build and save the **Nominal Roll**. Only subjects with registered students are shown.
- Add holidays in the Holidays module so the system can skip them.
- Give Q.P. codes in **Question Paper Code Assignment** if needed. The same entries are shown on both screens.

## How to use it, step by step

**Filters** — **Exam cycle**, **Batch**, **Programme / branch** and **Subjects** (Both, Regulars, Arrears). The subjects come in two tables. **Current subjects** are regular papers. **Arrear subjects** are arrear papers. Each row has Sem, Code, Subject name, Total (number of students), Q.P. code, Exam date and Session. A paper marked **Practical** is not a written exam.

**Setting date and session by hand**
1. Pick a date in the **Exam date** box of a subject. The day name is shown.
2. Pick **FN** (forenoon) or **AN** (afternoon) in **Session**.
3. Click **Save**.
If the date is a holiday, a note **Holiday: ...** is shown.

**Start dates** — the date when each department's exams start.
1. Click **Start dates**.
2. Fill the date for each department. Or choose one date and click **Use for all departments**.
3. Click **Save start dates**.

**Generate timetable** — places the dates automatically.
1. Save the **Start dates** first. The button is blocked while start dates are unsaved.
2. Optional: fill **Days between papers** (0 to 7) and **Seats per session** (blank means no limit).
3. Tick **Schedule again (replace dates already set)** only if you want to replace existing dates.
4. Click **Generate timetable**.
5. Read the notes shown. Then check **Clash check** and click **Save**.
Regular papers go in the forenoon, arrear papers in the afternoon. Common subjects get one date in every department. Sundays and holidays are skipped. Practical and project papers are left out. Set their dates by hand.

**Bulk changes** — apply to the ticked subjects. If none are ticked, they apply to all subjects shown.
- **Set date** — sets the chosen **Exam date**.
- **Move** — moves the dates by the number in **Move dates by (days)**. Only subjects that already have a date are moved.
- **Set session** — sets the chosen **Session**.
- **Clear Q.P. codes** — removes the Q.P. codes (asks for confirmation).
- **Clear dates** — removes dates and sessions (asks for confirmation).

**Save** — stores your changes. If some new dates fall on a holiday, you are asked **Save anyway?**
**Cancel** — drops the unsaved changes.
**Export** — downloads an Excel file of the timetable and its abstract. Save first.
**Print** — prints the page.
**Abstract** — shows a summary: Date, Day, Session, Papers and Students.

**Clash check (calendar)** tab
1. Click the tab **Clash check (calendar)**.
2. You see the exam days with Forenoon (regular) and Afternoon (arrear) papers. Each day shows **No clash** or the number of students with a clash. Click it to see details.
3. Use **Name or register number** to see one student's timetable. Tick **List the students with a clash** to see only those students.
The tiles show Exam days, Papers with a date, Papers without a date, Students checked and Students with a clash.

## Rules and restrictions
- You need **Full** access to edit, generate or save. **Read** access can view, Export, Print and see Abstract.
- A student cannot have a regular paper and an arrear paper on the same date.
- A student cannot have two different papers in the same session.
- A student can write two arrear papers on one day (forenoon and afternoon). This is allowed.
- Subjects with the same Q.P. code are one paper. They must have the same date and session.
- A common paper (shared by several departments) that already has a date cannot be moved one by one. Clear its dates first, then set it again.
- Internship subjects are not part of the timetable.
- Days between papers: 0 to 7. Seats per session: at least 1.
- Up to 5000 subjects can be saved at once.
- Export is not possible when there are unsaved changes.

## Common messages and problems
- **Set the exam start date of: ...** — fill **Start dates** for those departments and save.
- **A student cannot have a regular and an arrear paper on one date, or two papers in one session. Change: ...** — change the listed dates.
- **Subjects with the same question paper code are one paper, so they need the same date and session.** — make them equal.
- **... is a common paper with ... Common papers keep one date and session in every department...** — clear the dates first.
- **N students have two different papers in the same session** (yellow box) — click it to see the names and fix.
- **Nothing to schedule: every written paper shown already has a date. Tick "Schedule again" to replace them.**
- **Not placed: ...** — the system could not find a free slot. Set that date by hand.
- **Already set, and clashing: ...** — tick **Schedule again** to move them.
- **Choose a real exam date** / **Choose a real start date** — enter a proper date.
- **Days between papers cannot be negative** / **Up to 7 days between papers** / **Seats per session must be at least 1** — correct the number.
- **No subjects have registered students in this cycle yet. Build the nominal roll first.**
- **Could not export the timetable.** — try again after saving.

## Tips
- Order of work: Start dates, Generate timetable, Clash check, then Save.
- After Generate, nothing is saved until you click **Save**.
