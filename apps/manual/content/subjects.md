# Subjects

**Code:** SU-02 · **Menu:** Setup

## What this screen is for
Here you keep the list of subjects (papers) for each batch and branch.
For every subject you enter the code, name, type, marks scheme, credits, fees and course outcomes.
You can also add many subjects from Excel, carry subjects to another batch or branch (migration) and download them to Excel.

## Before you start
- Add the batch and regulation in **Entity Setting** first. Also add **Boards** and **Departments** there if you want to choose them.
- Add the branch in **Programmes & Branches** first. If no branch exists, this screen shows "There are no branches yet. Add one under Programmes & Branches first."
- If the batch has no branch set up, you will see "No branch is set up for 2026 yet. Add the batch's branches under Programmes & Branches first."
- You need **Read** access to view and export. You need **Full** access to add, change, clone, delete, import or migrate.

## How to use it, step by step

**Filters (left side)** — Choose which subjects you want to see.
1. Choose the **Academic year**. It lists the batches from Entity Setting.
2. Choose the **Programme / branch**. Only the branches of that batch are shown.
3. Choose the **Semester**, or keep **All**.
4. The table shows **S.No**, **Sem**, **Code**, **Title** and **Credit**. With **All** semesters the S.No runs one after another. With one semester it shows the serial number you typed for the subject.
5. Click a subject to see its details on the right (**Dashboard**).
6. If you have unsaved changes, a question "Discard your unsaved changes?" will come first.

**New subject** — Adds a subject in the batch and branch on screen.
1. Choose the **Academic year** and **Programme / branch** first.
2. Click **New subject**.
3. Fill the form (see the sections below).
4. Click **Save**.

**Basic subject information**
- **Semester no.** — Mandatory. Whole number from 1 to 20. If you chose a semester in the filter, it is filled for you.
- **Part no.** — Optional. 0 to 99.
- **Serial no.** — Optional. 0 to 9999. It decides the order inside the semester.
- **Paper no.** — Optional. Up to 20 characters.
- **Subject code** — Mandatory. Up to 30 characters.
- **Alias name** — Optional. Up to 60 characters.
- **Subject name** — Mandatory. Up to 250 characters.
- **Subject type** — Tick **Common** or **Optional**. Only one can be ticked.
- **Regulation** — Choose from the list. It can be left blank.

**Subject classification**
- **Category** — Tick one: **Theory**, **Practical**, **Theory cum practical**, **Internship / inplant / soft skill**, **Project / viva voce**, **Extension activities (no marks)** or **NPTEL/SWAYAM (online course)**.
- **Prescribed hours** — 0 to 1000.
- **Number of experiments in lab** — 0 to 100.
- **Subject components** — Tick the components that apply: LNG, ENG, CORE, IDC, ITDC, AOC, TDC, EVS, CC, LOF, CCA, EXA, SFA, ALC. You can tick many.
- Kindly note: a subject with the component **ALC** does not add its credits to the CGPA.

**Scheme of examination** — A small table with **Maximum** and **Minimum** rows. The columns are named as your college names them (normally Internal, External, Total).
1. Type the Internal and External marks. All marks must be whole numbers from 0 to 1000.
2. The **Total** maximum is filled automatically when both Internal and External maximum are typed.
3. For each column, minimum cannot be more than maximum.

**External valuation**
- **Valued out of** — Tick **Ext. max.** or one of 100, 80, 75, 70, 65, 60, 55, 50, 45, 40.
- **Valuation mode** — Whole number 0 to 99. Normal value is 1.
- **Less: online exam, max. mark of** — Whole number 0 to 1000. Keep 0 if there is no online exam.

**Credit and fee configuration**
- **Lecture (L)**, **Tutorial (T)**, **Practical (P)** — Hours, up to 100. Decimals are allowed.
- **Credits (C)** — Up to 50. Decimals are allowed.
- **Exam fee** — Mandatory. Enter 0 if there is no fee.
- **Arrear fee** — Mandatory. Enter 0 if there is no fee.

**Reattempt configuration**
- Tick **Every semester** or **Respective odd / even semester**.
- **Ignore in this semester** — Tick if this subject should be ignored in the semester.

**Board and department**
- **Board** and **Department** — Choose from the lists. New names are added under Entity Setting.

**Course outcome and programme outcome mapping**
1. Click the **+** button (Add the next course outcome). A row CO1, CO2 and so on is added.
2. Type the **PO mapping**, for example PO1, PO2, PO5. Up to 100 characters.
3. Choose the **BT level** from K1 to K6, or leave it blank.
4. To remove a row, tick the round button of that row and click the **×** button (Remove the selected outcome).
5. A subject can have up to 20 course outcomes.

**Save** — Saves the subject. It is greyed out until you change something. The status shows **EDITING**, then **SAVED**.

**Cancel** — Throws away your changes.

**Clone** — Copies the selected subject in the same batch and branch.
1. Click the subject, then **Clone**.
2. The copy gets the name "<name> (copy)" and the code "<code>-COPY". If that code is already used, "-COPY2", "-COPY3" and so on.
3. Change the code and name, then **Save**.

**Delete** — Removes the subject.
1. Click **Delete**.
2. Confirm the question: Delete "<name>"? This cannot be undone.

**Three dots menu (top of the list)** — Has these options.

**Import subjects from Excel** (Full access)
1. Click **Import subjects from Excel**.
2. Click **Download blank template** and fill the Excel file. The sheet "How to fill" explains each column.
3. Click **Select Excel file** and choose your .xlsx file. The file is checked at once. Nothing is saved yet.
4. Read the table of problems. Fix them in Excel and select the file again.
5. If some rows are wrong, you may tick "Import the correct rows and skip the ones with problems".
6. Click **Import**. You will see "Imported N subjects."
- Required columns: **Year**, **Major** (the branch code), **SemesterNo**, **Code**, **Name**. Fees and ArrearFees are also needed for each row.
- If a board or department name is new, it is added to the list.

**Migrate subjects to another year / course** (Full access)
1. Click **Migrate subjects to another year / course**. The window "Subjects migration" opens.
2. Under **From**, choose the year, course and (if you want) semester.
3. For each subject, the **Migrate** button shows **Yes** or **No**. Use **All Yes** or **All No** to change all rows.
4. Under **Migrate to**, type the year and choose the course.
5. Give each subject its **New code**. Tick **Also copy handling staff** if needed.
6. Click **Migrate N subjects**. You will see "Migrated N subjects to 2027 · <course>."

**Export this branch to Excel** — Downloads the subjects of this branch and year. Read access is enough.

**Export all branches to Excel** — Downloads the subjects of all branches for this year.

## Rules and restrictions
- Subject code must be unique for the same batch and branch.
- The batch must be one added in Entity Setting. The regulation must also be from that list, or blank.
- Total maximum must equal Internal maximum plus External maximum.
- Marks minimum cannot be more than the maximum.
- Exam fee and Arrear fee cannot be left blank. Zero is allowed.
- The batch and branch of a subject cannot be changed by editing. Use migration to move subjects.
- A subject cannot be deleted if students are registered for it.
- Migration is all or nothing. If any row has a problem, nothing is migrated.
- In migration, the new code must not be empty, must not be repeated in the same migration, and must not already exist in the target batch and branch.
- Import: the file must be .xlsx. An old .xls file or a CSV renamed to .xlsx is not accepted.
- Import: the same code twice in the file for the same year and branch is refused.
- Import SubjectType: 0 = Common, 1 = Optional. ReAttemptRepeatsIn: A = every semester, R = respective odd / even semester. IgnoreInThisSem: 0 or 1. LTPC like 3-0-2-4.
- Users with Read access see the details but cannot change anything.

## Common messages and problems
- **Enter the subject code** / **Enter the subject name** / **Enter the semester number** — Fill the mandatory field.
- **Enter the exam fee** / **Enter the arrear fee** — Type the amount. Use 0 if none.
- **Total maximum must equal the internal maximum plus the external maximum** — Correct the marks.
- **Internal: the minimum cannot be more than the maximum** (same for External and Total) — Correct the marks.
- **That subject code is already used for this academic year and branch.** — Use a different code.
- **Choose one of the listed marks** — Choose a value in External valuation.
- **A subject can have up to 20 course outcomes** — Remove extra outcomes.
- **Students are registered for this subject, so it cannot be deleted.** — You cannot delete it.
- **Batch 2027 is not in the list of batches. Add it under ... first.** — Add the batch in Entity Setting.
- **Regulation "..." is not in the list of regulations...** — Choose from the list or add it in Entity Setting.
- **The code 101 already exists in the course and year you are migrating to.** — Give a new code.
- **Nothing was migrated. Fix the rows marked in red and try again.** — Look at the red notes under New code.
- **The first row must hold the column names. Missing: ...** — Add the missing columns in your Excel file.
- **Year: batch 2027 is not in the list of batches...** (import) — Add the batch first.
- **This code is already saved for this year and branch.** (import) — Remove that row or change the code.
- **Could not load this screen.** — Refresh the page.

## Tips
- Clone a similar subject and change the code, name and marks. It saves typing.
- Use the migration window at the start of a new batch to carry the old subject list forward.
- Always check the import table before clicking **Import**.
