# Internal Marks Processing

**Code:** EP-15 · **Menu:** Exam Process

## What this screen is for
Here you enter the internal marks of students, subject by subject, in one grid. For each student and subject you can type a mark, **AB** (absent) or **AS** (shortage of attendance). You can also fill the marks through an Excel file, export them, and print.

## Before you start
- The semester (exam cycle) must exist under Setup, Exam Settings. If not, the screen says "There is no semester yet."
- The Nominal Roll must be saved for the cycle, batch and branch. Otherwise the screen says "No nominal roll has been saved for this cycle, batch and branch yet. Build it under Exam Preparation → Nominal Roll first."
- Each subject should have its internal maximum mark set in the Subjects master. The grid shows it under the subject code as "max 50" or "max –".
- The number of decimal places allowed in a mark is set in Exam Settings.
- You need **Full** access to type, save or import. With **Read** access you can view, export and print only.

## How to use it, step by step

**Choose the class (top boxes)**
1. Choose **Year · semester**.
2. Choose **Batch**.
3. Choose **Programme / branch**. Only branches of that batch are listed.
4. Choose **Section**, or keep **All**.
5. If you have unsaved changes while changing these, you are asked "Discard your unsaved changes?".

**The grid** — each row is a student (S.No, Register No., Name). Each column is a subject (code and maximum). A shaded blank cell means the student is not registered for that subject. You cannot type there.

**Type marks**
1. Click a cell and type the mark, for example 42 or 38.5.
2. Type **AB** if the student was absent, or **AS** for shortage of attendance. Capital or small letters both work.
3. Leave the cell empty for no entry. Emptying a saved cell removes the saved mark when you Save.
4. Changed cells are shown in bold. A wrong entry turns red.
5. The status shows **EDITING**.

**Save** — saves only the cells you changed. It is disabled when there is no change or when any cell is red. After saving the status shows **SAVED**.

**Cancel** — throws away your unsaved changes.

**Export Blank** — downloads internal-marks-blank.xlsx, an empty template with students down the side and one column per subject.

**Import Excel**
1. Click **Import Excel**. A box opens. It is disabled when you have unsaved changes.
2. First fill the template from **Export Blank**. Keep the "Register no" column and subject code headings as they are.
3. Click choose file and select the .xlsx file.
4. Click **Check file** to test the file without saving. It tells you how many rows were read, how many marks are fine, unchanged, and the errors with row numbers.
5. If all is fine, click **Import** to save.
6. Tick **Skip rows with errors** if you want the good rows saved and the wrong rows ignored. Without this tick, nothing is saved if there is any error.
7. Empty cells in the file change nothing.

**Export Excel** — downloads internal-marks.xlsx with the marks of the chosen class. Disabled when there are unsaved changes.

**Print PDF** — opens the print window for the grid shown.

## Rules and restrictions
- A mark must be a number, **AB** or **AS**. Nothing else is accepted.
- A mark cannot be above the subject's internal maximum.
- Marks keep only the number of decimal places set in Exam Settings. Extra decimals are rounded.
- A mark can be between 0 and 1000.
- Only students registered for the subject in that cycle can get a mark.
- If any cell is refused, nothing at all is saved. The first few problems are shown.
- A file can have up to 5000 rows. At most 20000 marks can be saved at one time.
- Import accepts only .xlsx files.
- Import, Export Excel and Export Blank need a saved nominal roll.

## Common messages and problems
- **""x" is not a mark. Enter a number, AB or AS."** — Correct the cell.
- **"... is above the internal maximum of N."** — Enter a mark not above the maximum.
- **"... the student is not registered for this subject in this cycle."** — Check the nominal roll.
- **"There is no saved nominal roll for this cycle, batch and branch."** — Build the nominal roll first.
- **"Choose the exam cycle, batch and programme / branch first."** — Select all three.
- **"Choose an Excel file to upload."** — Select the file first.
- **"That file could not be read. Upload an Excel workbook (.xlsx)."** — Use .xlsx.
- **"The workbook is empty."** — The file has no data.
- **"The first row needs a "Register no" column."** — Use the template from **Export Blank**.
- **"No column heading matches a subject code of this roll. Use Export Blank to get the layout."** — Do not change the headings.
- **""..." is not on this roll."** — That register number is not in this class.
- **"A file can hold up to 5000 rows."** — Split the file.
- **"Could not download the file."** — Try again later.

## Tips
- Use **Export Blank**, fill the marks offline, then **Check file** before **Import**.
- Save often if you type many marks.
- Use **AS** only for shortage of attendance and **AB** for absent.
