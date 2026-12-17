# Practical Exam Schedules

**Code:** EP-10 · **Menu:** Exam Process

## What this screen is for
Here you fix each practical exam sitting: course, date, session, time, venue, register number range, examiners and strength. You can also download a consolidated report in Excel and print a cover sheet for every sitting.

## Before you start
- An exam cycle must exist under Setup, Exam Settings.
- The Nominal Roll of that cycle must be built. Only practical courses that have registered students are shown. If not, the screen says "No practical course has registered students in this cycle. Build the nominal roll first."
- Staff (internal and external) must be added in the Staff master, with department, if you want to choose examiners.
- You need **Full** access to add, edit or remove. With **Read** access you can only view, download and print.

## How to use it, step by step

**Choose what to see (filters)**
1. Choose the **Exam cycle**.
2. Optionally narrow the list with **Batch**, **Programme / branch**, **Course** and **Section**. Keep **All** to see everything.

**New** — adds a new practical sitting.
1. Click **New**. The window **New sitting** opens.
2. Choose **Department** (optional) and **Batch**. These reduce the course list.
3. Choose the **Course** (mandatory). Only practical courses are shown.
4. Enter **Section (blank = all)**. Keep it blank if the sitting is for all sections.
5. Choose **Date** (mandatory) and **Session** (FN or AN).
6. Enter **From** and **To** time (optional), for example 09:30.
7. Enter the **Venue** (up to 100 letters).
8. Enter **Reg. no. from** and **Reg. no. to** to limit the sitting to a register number range. Leave both blank for all students.
9. Choose **Internal examiner** and **External examiner**. The lists show staff of the same department as the course. Internal list has internal staff, external list has external staff.
10. **Strength (blank = count)** — if both register numbers are numbers, the strength is filled automatically as the size of the range. Otherwise it is counted from students in the range. If you leave it blank, students are counted when you save. You can type your own number.
11. Click **Save**. The message **SAVED** appears.

**Edit a sitting** — click any row in the table. The window opens as **Edit sitting**. Change what you need and click **Save**.

**Remove** — inside **Edit sitting**, click **Remove** and confirm "Remove this sitting?".

**Cancel** — closes the window without saving.

**Consolidated report (Excel)** — downloads the file practical-schedules.xlsx for the selected cycle. It is disabled when no sitting is shown.

**Cover sheets (N)** — prints one cover sheet for each sitting shown in the table (N is the count). Each sheet has course, programme, batch, date and session, venue, register numbers, number of students, examiners, an attendance and marks summary table, and signature lines for Internal examiner, External examiner and Chief superintendent. Use the filters first to print only some sittings.

**The table** shows S.No, Batch, Department, Code, Course name, Section, Date, Session, From, To, Reg. from, Reg. to, Internal, External, Venue and Strength.

## Rules and restrictions
- Course, Batch, Date and Session are mandatory.
- Time must be in hh:mm format, for example 09:30. **To** time must be after **From** time.
- Register number "to" cannot come before register number "from".
- Section can be up to 20 characters, venue up to 100, register number up to 30.
- Internal and external examiner must be different people.
- Only practical courses can be chosen.
- The same venue cannot be used by two sittings on the same date and session.
- An examiner cannot be on two sittings on the same date and session.
- Two sittings of the same course and batch cannot cover the same students. Their sections or register number ranges must not overlap. A blank section means all sections.
- A sitting cannot be moved to another exam cycle.
- Strength must be a whole number from 0 to 100000.

## Common messages and problems
- **"Choose the course" / "Choose the date of the practical exam" / "Choose the session"** — Fill the mandatory field.
- **"Enter the time as hh:mm, for example 09:30"** — Correct the time format.
- **"The session must end after it starts"** — Make **To** later than **From**.
- **"The last register number cannot come before the first"** — Swap or correct the numbers.
- **"The internal and external examiners must be different people"** — Choose another person.
- **"... is already used for ..."** — Another sitting uses this venue at that time. Change the venue, date or session.
- **"An examiner you chose is already on duty for ..."** — Choose another examiner or change the time.
- **"Another sitting of this course already covers some of these students. Change the section or the register number range."** — Fix the section or range.
- **"Choose a practical course from the list." / "Choose the examiners from the list."** — Pick from the drop-down only.
- **"This sitting no longer exists. Reload the screen."** — Someone else removed it. Refresh the page.
- **"Could not export the schedule."** — Try again after some time.
- **"No practical sitting has been scheduled yet. Choose New to add one."** — The list is empty for this cycle.

## Tips
- To split a big batch into two labs, make two sittings with different register number ranges.
- Select the cycle first, then add sittings. The list is per cycle.
- Print cover sheets only after all details are final.
