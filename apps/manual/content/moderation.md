# Moderation
**Code:** RS-01 · **Menu:** Results

## What this screen is for
Moderation gives a few extra marks to a student who has failed in only one subject in the semester, so that the student can pass. This screen shows who is eligible, lets you apply the marks, and lets you take them back.
**BM** means Before Moderation. **AM** means After Moderation.

## Before you start
- Marks must already be entered for the batch (see Mark Entry).
- The results of the exam cycle must NOT be published.
- You need **Full** access to apply or reverse. With **Read** access you can only run and view.

## How to use it, step by step

**Choosing the filters**
1. Choose the **Exam cycle**.
2. Choose the **Batch**.
3. Choose the **Degree**.
4. Choose the **Semester** (1 to 12).
5. In **Marks allowed per semester** type the maximum marks you can give (a number from 1 to 50). The starting value is 5.
6. In **Subject to max. (optional)** type a limit for one subject, if you want. Leave it empty if there is no such limit.

Changing any choice clears the screen. Click **Run** again.

**Run** — finds the eligible students.
1. Click **Run**.
2. See the boxes: **Total registered**, **Passed**, **Pass %**, **Beneficiary**, **After moderation**.
3. See the list **Eligible students**. **REQ.** is the marks needed. **Applied** shows marks already given.
4. See **Course-wise analysis** and **Subject-wise analysis** below. Columns: Reg'd, Passed BM, Pass %, Passed AM, Total AM, Pass %.

**Update** — gives the marks. Full access only.
1. Run first.
2. All eligible rows are ticked in **Selection**. Untick the students you do not want to give.
3. Click **Update**.
4. The message "Moderation marks were added to the selected rows." comes. The tag **APPLIED** shows at the top.

**Reverse** — takes back the latest moderation. Full access only.
1. Click **Reverse**. It is enabled only when moderation is applied.
2. Confirm the question "Reverse the latest moderation for this batch, degree and semester?".
3. The message "The latest moderation was reversed." comes.

**PDF** — prints the eligibility report. Click **PDF** and use the print window to save as PDF. It is enabled after Run.

## Rules and restrictions
- A student is eligible only if exactly ONE subject of the semester is failed and all other subjects are passed.
- The failed subject must have an end semester mark. Absent or withheld papers are not eligible.
- If the subject has CIA marks, the student must have a CIA mark, and it must be at least the CIA minimum.
- The marks needed must be more than 0 and not more than **Marks allowed per semester**. If a subject limit is given, not more than that too.
- Marks needed is the higher of (ESE minimum - ESE mark) and (Total minimum - total).
- Moderation can be applied only once for a batch, degree and semester. Reverse it before applying again.
- After the results are published, Update and Reverse are disabled.
- The tick boxes are disabled for Read-only users and when moderation is already applied.

## Common messages and problems
| Message | What to do |
| --- | --- |
| Choose the exam cycle, batch, degree and semester. | Select all four filters. |
| Change the choices above and choose Run to see who is eligible. | Click **Run**. |
| No student is eligible: eligible means exactly one failed subject in the semester, needing no more than the allowed marks. | Check marks entered, or raise the allowed marks. |
| The results of this exam cycle are published, so moderation cannot be changed. | Unpublish under Setup → Result Publication. |
| Moderation has already been applied for this batch, degree and semester. Reverse it first to apply it again. | Click **Reverse**, then Update. |
| None of the selected rows is eligible any more. Run moderation again. | Click **Run** again. |
| There is no applied moderation to reverse for this batch, degree and semester. | Nothing to reverse. |

## Tips
- Check the list carefully before clicking **Update**.
- Moderation marks show with a small plus sign on the Mark Entry and Individual Mark Entry screens.
