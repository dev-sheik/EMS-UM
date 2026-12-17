# Student Strength Abstract
**Code:** RP-01 · **Menu:** Reports

## What this screen is for
This report shows how many students are on the nominal roll of an exam cycle. The count is given for each programme and batch, as male, female and total. You can download it in Excel or print it.

## Before you start
- At least one exam cycle must be created under Setup → Exam Settings.
- The nominal roll of the cycle must be saved. Only students on saved nominal rolls are counted.
- Read access is enough. There is nothing to edit here.

## How to use it, step by step

**Exam cycle** — choose the cycle from the list. The report changes at once. There is no Run button.
The heading shows "Students strength" with the cycle name. Columns: S.No, Degree / Branch, Batch, M, F, TOT. The last row **Total** gives the grand totals.
The column **Not stated** shows only when some students have no gender entered.

**Excel** — downloads the report as a file named student-strength.xlsx.
1. Choose the exam cycle.
2. Click **Excel**.

**PDF** — prints the report. Click **PDF** and save from the print window.

## Rules and restrictions
- Excel and PDF are disabled when the list is empty.
- The count depends only on the nominal roll of the chosen cycle. Students who are not on the roll are not counted.
- Students without gender are counted under **Not stated**, and included in TOT.

## Common messages and problems
| Message | What to do |
| --- | --- |
| There are no exam cycles yet. Add one under Setup → Exam Settings first. | Create the exam cycle. |
| No students are on the nominal rolls of this exam cycle. | Prepare and save the nominal roll for this cycle. |
| Could not load this report. | Refresh and try again. |
| Could not export the report. | Try the Excel button again. |

## Tips
- If the numbers look low, check that the nominal roll of every programme is saved.
- Use **Not stated** to find students whose gender is missing in the student record.
