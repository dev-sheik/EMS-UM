# Seating Plans and Reports

**Code:** EP-09 · **Menu:** Exam Process

## What this screen is for
Here you decide which student sits in which seat of which hall for one exam session. The screen makes the seating for you, and you can change the paper order, pattern and halls. After saving, you can print hall charts and lists.
It works for **End semester exam** and for **Internal test**.

## Before you start
- At least one exam cycle must be added under Setup, Exam Settings. Otherwise the screen says "There are no exam cycles yet."
- Exam halls must be created in the Exam Halls master (rows, columns, seats, damaged seats).
- For end semester exams, the Exam Timetable must have a date and session for the papers. The students come from the Nominal Roll of that cycle, so complete the Nominal Roll first.
- For internal tests, the Internal Test Timetable must have a date and session.
- You need **Full** access to Save, Lock, Unlock or Delete. With **Read** access you can only view and print saved plans.

## How to use it, step by step

**Choose the session (top row)**
1. In **Exam**, choose **End semester exam** or **Internal test**.
2. In **Exam cycle** (or **Year · semester** for internal tests), choose the cycle. Internal tests show only the regular semester, not supplementary.
3. For internal tests, choose the **Test**, or keep **All**.
4. Choose **Examination date**. Use the arrow buttons for the previous or next exam day. Only days that have a timetable are shown.
5. Choose the **Session** (forenoon or afternoon).
6. Choose **Hall order**: **As selected**, **By name** or **By capacity**. This is the order in which halls are filled.

**Hall selection**
1. Click **Hall selection**. A window **Select halls** opens.
2. Tick halls on the left (**Available halls (seats)**) and click the **>>>** button to move them into the plan.
3. To remove, tick halls on the right (**Selected halls (fill order)**) and click **<<<**.
4. Use the up and down arrows to change the fill order.
5. Check the line "Required seats ... Available seats ...". It tells you if more seats are needed.
6. Click **Save** in the window (or **Close** to cancel).

**Pattern** (tick one only)
- **FIT** — students simply fill the seats one after another.
- **A,B → A,B** — two papers alternate on every bench.
- **A,B → B,A** — two papers alternate, and the order flips on every other bench.
- **A,A → B,B** — a whole bench goes to one paper, then the next bench to the other paper.

**Seed** (tick one only) — **None**, **Branch**, **Section** or **Gender**. Within a paper, students are arranged by this and then by register number.

**Question papers and Split-up tables**
- The **Question papers** table shows each paper and its number of chairs.
- In **Split-up**, drag a paper up or down, or use the up and down arrows, to change which paper is seated first.

**Auto-update, Run, Undo, Reset order**
1. **Auto-update** is ticked by default, so the seating changes as soon as you change a setting.
2. If you untick it, click **Run** to refresh the seating. The message "Settings changed. Choose Run..." reminds you.
3. **Undo** takes back your last change (up to 20 changes).
4. **Reset order** brings back the original paper order.
5. Seats that moved after your change are highlighted for a few seconds.

**Show only (filters)** — choose Branch, Section or Gender to see only those students. Kindly note: if a filter is on while saving, only those students will be in the plan.

**Save**
1. Check the **Galley** box: "Required", "Available" and "Seated" numbers.
2. Click **Save**.
3. If some students have no seat, you will be asked "Save anyway?". Choose carefully.
4. After saving, the status shows **SAVED**.

**Lock / Unlock**
1. Click **Lock** to freeze a saved plan. Status shows **LOCKED**.
2. Click **Unlock** to change it again.
3. Lock is disabled while you have unsaved changes ("Save first").

**Delete plan** — click it, confirm "Delete the saved plan for this session?". Not available for a locked plan.

**Print buttons** (enabled only after the plan is saved and has no unsaved changes)
- **Hall charts** — a seating chart of each hall with register numbers. Damaged seats show X.
- **Register list** — register number, name, hall and seat number.
- **Hall-wise lists** — for each hall: seat, register number, name and paper.

## Rules and restrictions
- Only dates and sessions that exist on the timetable are shown.
- A student who writes two papers in the same session is seated only once, with the first paper. The screen tells you how many such students there are.
- A student cannot be seated twice, and two students cannot share one seat.
- Damaged seats are never given to students.
- At least one hall is mandatory to save, and there must be at least one student seat.
- A locked plan cannot be saved, changed or deleted. Unlock it first.
- Print buttons stay disabled until the plan is saved.
- Saving replaces the earlier plan of that session.
- If you change the session or exam with unsaved changes, you are asked "Discard your unsaved changes?".

## Common messages and problems
- **"No exam has a date and session on the Exam Timetable for this cycle yet."** — Fill date and session in the Exam Timetable first.
- **"No internal test has a date and session on the Internal Test Timetable yet."** — Fill the Internal Test Timetable first.
- **"No exam is scheduled on ... "** — Pick one of the exam days listed in the message.
- **"No paper is set for this session."** — No subject is scheduled for that date and session.
- **"N student(s) have no seat: the selected halls are ... seats short"** — Select more halls, or use the **FIT** pattern.
- **"This plan is locked. Unlock it before saving changes."** — Click **Unlock**.
- **"This plan is locked. Unlock it before deleting it."** — Click **Unlock** first.
- **"A hall no longer exists. Reload the screen."** / **"A student no longer exists. Reload the screen."** — Refresh the page and try again.
- **"Choose at least one hall"** — Use **Hall selection**.

## Tips
- Select halls a little more than needed, because patterns like A,B leave some seats empty.
- Lock the plan once it is final so nobody changes it by mistake.
- Print only after saving.
