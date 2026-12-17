# Internal Test Attendance

**Code:** EP-12 · **Menu:** Exam Process

## What this screen is for
Here you record who was present and who was absent in each subject of an internal test. Everyone starts as present. You only remove the tick for absentees, like on the invigilator's hall sheet. You can print the attendance report and answer booklet cover labels, or export to Excel.

## Before you start
- The exam cycle (semester) must exist under Setup, Exam Settings. If not, the screen says "There is no semester yet."
- Internal tests must be created under Setup, Internal Test Settings.
- Dates and sessions must be set in Exam Preparation, Internal Test Timetable. Otherwise the screen says "No subject has a date for this test yet."
- To mark attendance hall by hall, save the Seating Plan for that session first.
- You need **Full** access to mark and save. With **Read** access you can only view, print and export.

## How to use it, step by step

**Choose the subject**
1. Choose **Year · semester**.
2. Choose the **Test**.
3. Optionally choose **Exam date** and **Session** to narrow the list, or keep **All**.
4. In the **Subjects** table, click the subject. The table shows QP code, Subject name (with code and branch), Date, **Reg.** (registered), **Pres.** (present) and **Abs.** (absent). Present and absent show a dash until attendance is saved.

**Mark attendance**
1. On the right, the **Attendance** box shows all students of the subject with a **Present** tick.
2. Remove the tick for each absent student.
3. The line below shows "Total registered", "Present" and "Absent". The **Absentees** list on the right updates at once.
4. Click **Save**. The status shows **SAVED**. While you edit, the status shows **EDITING**.
5. Click **Cancel** to throw away your unsaved ticks.

**Hall** — if a saved seating plan exists, you can choose a **Hall** to see only students of that hall. Then the table also shows **Hall** and **Seat** columns. Kindly note: saving always covers the whole subject, not just the hall shown. Numbers shown, printed and exported follow the hall chosen.

**Print Attendance Report** — prints "attendance report" for the test with the students and absentees. It has signature lines for Invigilator and Chief superintendent.

**Print Answer Booklet Cover Label** — prints labels with a barcode of the register number, only for students who were present.

**Export Attendance** — downloads test-attendance.xlsx for the subject (and the hall, if chosen).

These three buttons are disabled when there are unsaved changes or no students. Save first.

## Rules and restrictions
- Attendance is saved for one subject at a time.
- The students listed are the students of the subject's branch who are in that semester. If none, the screen says "No student of this subject's branch is in its semester."
- Until you save, "attendance not taken yet; everyone shows as present" is shown.
- Saving needs at least one student entry. A student cannot be listed twice. Up to 5000 students can be saved at once.
- Only students who write the subject can be saved.
- If you change the test, cycle, subject or hall with unsaved ticks, you are asked "Discard your unsaved changes?".

## Common messages and problems
- **"That subject is not on the test timetable any more. Reload the screen."** — The timetable was changed. Refresh the page.
- **"A student does not write this subject. Reload the screen."** — Refresh the page and mark again.
- **"No student of that subject's branch is in its semester. Reload the screen."** — Check student data.
- **"There are no internal tests yet. Add them under Setup → Internal Test Settings first."** — Ask the admin to add tests.
- **"This subject has no seats in a saved seating plan yet. Save the plan under Seating Plans to mark attendance hall by hall."** — Save the seating plan (optional, you can still mark for the whole subject).
- **"Could not export the attendance."** — Try again later.

## Tips
- Mark only the absentees. All other students stay present.
- Save before printing the report.
- Use the hall filter to match the invigilator's sheet of each hall.
