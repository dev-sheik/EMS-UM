# Mark Entry
**Code:** RS-04 · **Menu:** Results

## What this screen is for
Use this screen to put in the marks of a whole batch and major for one exam cycle. Marks go in through an Excel sheet. First you download the sheet, then fill it, then upload it.
The screen also shows the result of every paper, such as Pass, RA (re-appear) or AB (absent).

## Before you start
- The exam cycle must be created under Setup (Exam Settings).
- The students must be on the **nominal roll** of that exam cycle.
- Every paper must have a **Q.P.Code** in the exam timetable.
- Dummy numbering must be done under Exam Preparation → Dummy Numbering. The upload needs the dummy numbers.
- Credits must be set for each subject under Setup → Subjects.
- The Semester Grade Scheme must be set under Setup, or grade and grade point will stay empty.
- The results of this cycle must NOT be published.
- You need **Full** access to upload. With **Read** access you can only view and export.

## How to use it, step by step

**Choosing what to see**
1. Choose the year in **For the exam's held**.
2. Tick **Odd Semester** or **Even Semester**. Only one can be ticked.
3. Tick **End Semester** or **Supplementary**. Only one can be ticked.
4. Choose the **Batch** and the **Major**.
5. Tick **Regular**, **Arrear** or **Both** under **Papers**.
6. If you want one paper only, choose it in **QP. Code**. **ALL** shows every paper.

The table below shows one line for each student and paper. Arrear papers show **(A)** after the subject code. The line above the table tells how many papers are Pass, RA, absent and without marks.

**Export** — downloads the mark sheet in Excel for the students and papers you chose.
1. Choose cycle, batch, major, papers and QP. Code.
2. Click **Export**.
3. Open the downloaded file. Fill the marks in it.

The button stays disabled if the list is empty.

**Upload** — sends the filled sheet back. Only users with Full access can see this button.
1. Click **Upload**. A window **Upload mark sheet** opens.
2. Click **Select Excel file** and pick your .xlsx file. If you have no sheet, click **Download blank template**.
3. The file is checked first. Read the table with columns Row, Register Number, Paper, Goes to and Problems / notes.
4. If everything is correct, the button shows **Import ... marks**. Click it.
5. Click **Close** when done.

**What to fill in the sheet**
- **CIA Mark** — a mark, or AB, or AS. Do not leave it empty if the subject has CIA marks.
- **VAL Mark** — a mark, or AB (absent), or WH (withheld). Mandatory.
- **OEX Mark** — needed only when the subject has an online exam.
- **Dummy Number** — must be the same number given to that student for that paper.
- Do not change the Max, Min, CR. and SEM columns. They must match the subject.
- CON Mark, ESE Mark, TOT Mark, RES., GR. and G.P. can be left empty. If you fill them, they must match what the system works out.

## Rules and restrictions
- Nothing is saved unless every row is correct. One wrong row stops the whole upload.
- Marks cannot be uploaded after the results of the cycle are published. Unpublish them under Setup → Result Publication first.
- The sheet can have up to 10000 rows.
- Only an Excel .xlsx file is accepted. It needs a header row starting with **Register Number**.
- The register number must be on this cycle's nominal roll for the chosen batch and major.
- The Batch and Major in the sheet must be the same as chosen on the screen.
- Each student and subject can come only once in the sheet.
- The Q.P.Code in the sheet must be the paper code of that subject in this cycle.
- A mark cannot be more than its Max (CIA Max, VAL Max, OEX Max).
- If the student was marked absent in the End Semester Attendance, VAL Mark must be AB.
- Moderation marks given earlier are kept and added into the total.
- **Upload** is disabled when results are published or when batch, major or cycle is not chosen.

## Common messages and problems
| Message | What to do |
| --- | --- |
| There is no end semester exam cycle for the odd semester of the year | Choose another year, semester or term, or create the cycle in Setup. |
| The results of this exam cycle are published, so marks cannot be uploaded. | Unpublish under Setup → Result Publication. |
| ... is not on the nominal roll of this exam cycle | Add the student to the nominal roll or remove the row. |
| ... is a student of batch ..., not of the batch and major chosen on the screen | The row belongs to another batch or major. Upload it there. |
| ... has no question paper code in this cycle's timetable. Assign it first. | Give a Q.P. code in the exam timetable. |
| Dummy Number ... is not the one given to ... | The marks may be on the wrong line. Check the dummy number. |
| ... has no dummy number for ... | Do dummy numbering first. |
| CIA Mark is empty. Enter the mark, AB or AS. | Fill the CIA mark. |
| VAL Mark is empty. Enter the valuation mark, AB (absent) or WH (withheld). | Fill the VAL mark. |
| ... is above ... Max | Correct the mark. It cannot cross the maximum. |
| The sheet ... is missing these columns | Use the sheet from Export or the template. |
| Some columns are empty because their data is not in yet | Follow the lines shown: dummy numbering, credits, grade scheme or marks. |
| No students of this batch and major are registered... | Check the nominal roll of this cycle. |

## Tips
- Export first. The sheet then comes with students already listed.
- Upload department by department using the **QP. Code** filter.
- Always read the checking table before clicking Import.
