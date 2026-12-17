# Internal Test Timetable
**Code:** EP-08 · **Menu:** Exam Preparation

## What this screen is for
Here you set the date and session (FN or AN) of each paper for an internal test, such as a Cycle Test. The screen shows a grid. Each row is a programme / branch. Each column is a paper number. You can fill the dates by hand, or fill them automatically from a start date.

## Before you start
- Add the semester (its End Semester exam) under **Setup → Exam Settings**.
- Add the internal tests under **Setup → Internal Test Settings**.
- Students must be added for the batch. Subjects must be added under **Setup → Subjects** for the semester that the batch is studying.
- Add holidays in the Holidays module so Sundays and holidays are flagged.

## How to use it, step by step

**Choosing what to schedule**
1. Select **Year · semester**.
2. Select **Test**. It shows the level, test code and test name.
3. Select **Batch** (the year students joined).
The grid shows the subjects of the semester that the batch is studying now. Each cell shows the subject code and name, a date box and a session box.

**Setting a date by hand**
1. In a cell, pick the date in the date box.
2. Choose **FN** (forenoon) or **AN** (afternoon).
3. Click **Save**.
If the date is a Sunday or a holiday, a note **Holiday: ...** is shown in the cell.

**Fill dates** — fills all papers automatically.
1. Pick a date in **Start date**.
2. Click **Fill dates**.
3. Paper #1 gets the first working day, Paper #2 the next working day, and so on. Sundays and full-day holidays are skipped. The same dates are used for every branch. The session is FN unless already set.
4. If dates are already set, you are asked **Replace the dates already set for these papers?**
5. Check and click **Save**. Nothing is saved before that.

**Save** — stores the dates. The status shows SAVED.
**Cancel** — drops unsaved changes.
**Clear Ex.Date** — removes every date and session shown.
1. Save or cancel your changes first.
2. Click **Clear Ex.Date**.
3. Confirm **Clear every date and session shown?**
**Export** — downloads an Excel file. Save first.
**Print** — prints the timetable with the heading (test name, semester, batch).

## Rules and restrictions
- You need **Full** access to see Start date, Fill dates, Clear Ex.Date, Cancel and Save. With **Read** access you can view, Export and Print.
- Every paper that has a date must also have a session (FN or AN).
- A date must be a real date.
- A paper cannot be listed twice. Up to 5000 papers can be saved at once.
- If a paper has no date and no session, its entry is removed.
- Export and Clear Ex.Date work only when there are no unsaved changes. Export and Print need at least one date to be set.
- Subjects of the type excluded from timetables are not shown.
- Changing the year, test or batch with unsaved changes asks **Discard your unsaved changes?**
- Sundays and holidays are only flagged. They are not blocked when you type a date by hand.

## Common messages and problems
- **Choose the session (FN or AN) for every paper that has a date** — pick a session for the cell.
- **Choose a real test date** — type a proper date.
- **A paper is listed twice** — reload the screen.
- **A subject no longer exists. Reload the screen.** — refresh the page.
- **Choose the exam cycle, test and batch first.** — select all three.
- **Could not export the timetable.** — try again after saving.
- **There is no semester yet. Add its end-semester exam cycle under Setup → Exam Settings first.**
- **There are no internal tests yet. Add them under Setup → Internal Test Settings first.**
- **No subjects are set up for semester N of YEAR for this batch.** — add subjects in Setup → Subjects.
- **There are no branches or papers for these choices.** — check the filters.

## Tips
- Use **Fill dates** first, then change single cells by hand.
- Check the **Holiday:** notes before saving.
