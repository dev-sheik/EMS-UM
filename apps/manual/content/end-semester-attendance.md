# End Semester Attendance

**Code:** EP-13 · **Menu:** Exam Process

## What this screen is for
Here you record who was present and who was absent for each question paper of the end semester exam. Everyone starts as present. You remove the tick only for absentees, like on the hall attendance sheet. Absentees are left out later in Dummy Numbering.

## Before you start
- An exam cycle must exist under Setup, Exam Settings.
- Question paper codes must be assigned in Exam Preparation, Question Paper Code Assignment. Otherwise the screen says "No question paper codes are assigned for this cycle yet."
- The Nominal Roll must be saved, as students come from it. Otherwise: "Nobody is registered for this paper on the saved nominal roll."
- To mark hall by hall, save the Seating Plan for that session first (optional).
- You need **Full** access to mark and save. With **Read** access you can only view, print and export.

## How to use it, step by step

**Choose the paper**
1. Choose **Exam cycle**.
2. Optionally choose **Exam date** and **Session** (FN or AN) to narrow the list, or keep **All**.
3. In the **Question papers** table, click a paper. The table shows Q.P. code, Subject name, Date, **Reg.** (registered), **Pres.** (present) and **Abs.** (absent). "(+N)" after a subject name means N more subjects share the same paper. Present and absent show a dash until attendance is saved.

**Mark attendance**
1. The **Attendance** box lists all students with a **Present** tick.
2. Remove the tick for each absent student. The **Absentees** list updates at once.
3. The line "Total registered ... Present ... Absent ..." shows the count.
4. Click **Save**. Status shows **SAVED**. While editing, status shows **EDITING**.
5. If attendance was never taken for the paper, everyone shows as present and you can click **Save** as it is, to record that everyone is present.
6. Click **Cancel** to throw away unsaved ticks.

**Hall** — if a saved seating plan exists, choose a **Hall** to see only that hall's students. The table then shows **Hall** and **Seat** columns. Kindly note: saving always covers the whole paper. The counts, print and export follow the hall you choose.

**Print Attendance Report** — prints the full attendance report of the paper (or of the chosen hall).

**Print Absentees** — prints only the absentees. It is disabled if nobody is absent.

**Export Absentees** — downloads absentees.xlsx. It is disabled if nobody is absent.

Print and export buttons stay disabled while there are unsaved changes. Save first.

## Rules and restrictions
- Attendance is saved for one question paper at a time.
- Only students registered for that paper can be saved.
- Saving needs at least one student, and up to 5000 students at once.
- Saving again replaces the earlier sheet of that paper.
- Once saved, the absentees are left out of Dummy Numbering for that paper. Absent counts also appear in the Dummy Numbering papers list.
- Changing the cycle clears unsaved ticks.

## Common messages and problems
- **"That question paper has no registered students. Reload the screen."** — Refresh the page; check the nominal roll.
- **"A student is not registered for this paper. Reload the screen."** — Refresh and mark again.
- **"Choose the question paper"** — Click a paper in the table first.
- **"There are no exam cycles yet. Add one under Setup → Exam Settings first."** — Ask the admin.
- **"This paper has no seats in a saved seating plan yet..."** — Information only. You can still mark for the whole paper.
- **"Could not export the file."** — Try again later.

## Tips
- Mark attendance before doing Dummy Numbering.
- If you correct attendance after dummy numbers are saved, check the dummy numbers of that paper again.
- Use the hall filter to match each invigilator's sheet.
