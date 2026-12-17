# Individual Mark Entry
**Code:** RS-02 · **Menu:** Results

## What this screen is for
Use this screen to see and change the marks of ONE student for an exam cycle. You can correct CIA marks, end semester (ESE) marks and the attendance status of each paper.
Total, grade, grade point and result are worked out by the system when you save.

## Before you start
- The student must be on the nominal roll of the exam cycle, with subjects registered.
- The results of the cycle must NOT be published.
- You need **Full** access to edit. With **Read** access you can only view.

## How to use it, step by step

**GET** — shows the student.
1. Choose the **Exam cycle**. The current cycle is chosen for you.
2. Type the **Register number / roll number**.
3. Click **GET**.
4. The student's name, register number, Programme, Batch, Semester and Roll no. show on top. Below that, one row for each registered subject.

If you have unsaved changes and click GET again, the system asks "Discard your unsaved changes?".

**Entering marks**
1. In **CIA Mark** type a number, or AB (absent), or AS (shortage of attendance).
2. In **ESE Mark** type a number, or AB (absent), or WH (withheld).
3. Leave it empty if there is no mark yet.
4. Wrong entries turn red and Save stays disabled.
5. Changed cells appear in bold and the tag **EDITING** shows.

**Status** — attendance of the paper. Choose **Present** or **Absent**. Papers with the same question paper code share the same attendance. This is disabled when the paper has no question paper code in the exam timetable.

**Save** — saves all your changes.
1. Click **Save**.
2. The tag **SAVED** shows. Total (TOT Mark), Grade, GP and Result are updated. The Result shows Pass, Re-appear, Absent, Withheld or Pending.

**Cancel** — throws away the changes you typed and has not saved.

The columns Cr., CIA Max, CIA Min, ESE Max, ESE Min, TOT Max, TOT Min cannot be edited. **Mod.** shows moderation marks given (for example +2).

## Rules and restrictions
- Only a student on the nominal roll of the chosen cycle can be opened.
- The marks cannot cross the maximum of the subject. CIA cannot be more than CIA Max. ESE cannot be more than ESE Max.
- CIA accepts a number, AB or AS only. ESE accepts a number, AB or WH only.
- Marks are rounded to the number of decimals set in Setup.
- Attendance cannot be changed for a paper without a question paper code.
- After the results are published, the whole table is locked.
- Users with Read access cannot see Save and Cancel and cannot type.

## Common messages and problems
| Message | What to do |
| --- | --- |
| Enter a register number or roll number and choose GET. | Type the number and click GET. |
| No student with register or roll number "..." is on the nominal roll of this exam cycle. | Check the number and the exam cycle. |
| More than one student has the number "...". Use the register number. | Type the register number. |
| "..." is not a mark. Enter a number, AB or AS. | Correct the CIA entry. |
| "..." is not a mark. Enter a number, AB or WH. | Correct the ESE entry. |
| ...: the internal mark ... is above the maximum of ... | Reduce the mark. |
| ...: the end semester mark ... is above the maximum of ... | Reduce the mark. |
| Attendance cannot be set for ...: it has no question paper code in the exam timetable. | Assign the Q.P. code in the exam timetable. |
| The results of this exam cycle are published, so marks cannot be changed. | Unpublish under Setup → Result Publication. |
| This student has no registered subjects in this cycle. | Register subjects on the nominal roll. |
| A subject is not registered for this student in this cycle. Reload the screen. | Click GET again. |

## Tips
- Use this screen for one or two corrections. For a full batch use **Mark Entry**.
- Rows with moderation marks are lightly highlighted.
