# Nominal Roll
**Code:** EP-01 · **Menu:** Exam Preparation

## What this screen is for
Nominal Roll shows which subjects each student will write in an exam. You choose the exam, the batch and the branch. Then the system builds the list for you. You can change it and save it.
It also shows the fees each student has to pay.

## Before you start
- The exam (for example Odd Semester, End Semester) must be added under **Setup → Exam Settings**.
- The branch and the academic years must be added under **Setup → Programmes & Branches**. The exam fees must also be filled there. If not, the fee is counted as zero.
- The subjects must be added under **Setup → Subjects**. Fees for each subject are also set there. For optional courses, set Subject type as **Optional**.
- Students must already be added for that batch and branch.

## How to use it, step by step

**Choosing the exam, batch and major**
1. Select the year in **For the exam held**.
2. Tick **Odd Semester** or **Even Semester**.
3. Tick **End Semester** or **Supplementary**.
4. Select the **Batch** (the year the students joined).
5. Select the **Major** (the branch).
The saved roll for these choices opens by itself. If nothing is saved, the screen tells you to click **Auto**.

**Auto** — builds the roll for the batch.
1. Choose the exam, batch and major.
2. Click **Auto**.
3. The roll appears with the status EDITING. Nothing is saved yet.
4. Check it and click **Save**.
Kindly note: subjects that someone added by hand earlier (arrears, improvements, extra courses) are kept when you click Auto again.

**Edit** — opens the tools to change the roll. It has three tabs.
- **Edit by student** — pick a student in **Register number** (use **‹ Prev** and **Next ›** to walk through the list). Tick or untick the subjects. The fee of that student is shown below.
- **Edit by subject** — pick one subject. Tick or untick the students who write it. Use **Tick all** or **Untick all** to do it for everyone at once.
- **Add improvement / additional** — pick a student. Tick the optional subjects of the student's semester or earlier semesters.
You can also click a student's name in the main table to edit that student.

**Save** — stores the roll.
1. Make your changes.
2. Click **Save**. The status changes to SAVED.
The Save button works only when there is something unsaved.

**Load** — shows the saved roll again.
1. Click **Load**.
2. If you have unsaved changes, you are asked **Discard your unsaved changes?** Confirm to continue.

**Export #1** — downloads an Excel file with one row per student, papers in columns, number of subjects and fees.
**Export #2** — downloads an Excel file with a list per student, per semester, with subjects, total subjects and fees payable.
You can export only after the roll is saved.

**Print** — prints the roll with student photos. You can also save it as PDF from the print window.

**Options** — registration rules.
1. Click **Options**.
2. In **No. of additional credit courses allowed per semester**, enter a whole number from 0 to 20. Leave it blank for no limit.
3. For **Enrol regular and arrear subjects mandatorily**, choose **Yes** or **No**.
4. Click **Save**, then **Close**.
The same options are in **Setup → Exam Settings → Registration**.

## Rules and restrictions
- You need **Full** access to see Auto, Edit and Save. With **Read** access you can only view, Load, Export and Print.
- Auto needs a batch to be chosen and the exam to exist.
- In a Supplementary exam, a normal tick is counted as an Arrear.
- If **Enrol regular and arrear subjects mandatorily** is Yes, a student's regular subjects of the semester and arrears cannot be unticked (a lock icon is shown). Optional courses can still be added or removed. To swap a regular subject, record a subject change.
- If a limit is set for additional courses, you cannot add more than that number for one student in a semester.
- A student can have up to 40 subjects. A roll can hold up to 3000 students.
- A student or subject cannot be listed twice.
- Students admitted in a later semester (lateral entry) appear only from the semester they joined.
- Students of the 7.5 quota pay only the additional arrear fee for arrear papers.
- If you change the exam, batch or major with unsaved changes, you are asked to discard them.
- If another person saves the same roll after you opened it, your save is refused.

## Common messages and problems
- **No Odd semester End semester exam has been set up for ...** — add the exam under Setup → Exam Settings.
- **There are no exam cycles yet.** — add one under Setup → Exam Settings.
- **There are no branches yet.** — add under Setup → Programmes & Branches.
- **There are no students in this programme / branch yet.** — add students first.
- **No nominal roll has been saved for this cycle, batch and branch yet. Click Auto to build it.** — click **Auto**.
- **Choose the exam cycle, batch and programme / branch first.** — select all the filters.
- **This roll was changed by someone else after you opened it. Reload the screen...** — click **Load**, then make your changes again.
- **Regular subjects must be registered ... The roll was not saved:** — a student is missing a regular subject. Tick it, or set the option to No.
- **... has N improvement / additional courses; up to N are allowed in a semester.** — untick extra courses or raise the limit in **Options**.
- **A student on the roll has moved to another batch or branch. Reload the screen.** — click **Load**.
- **Could not export the roll. Save it first, then try again.** — click **Save**, then export.
- A yellow line saying a fee is not set — fill the fee under Programmes & Branches or Subjects. Until then it is counted as zero.

## Tips
- Always click **Save** after Auto or Edit. The status EDITING means not saved.
- Hover the mouse over the Fees number to see the fee split semester-wise.
- Check **Options** before you start editing.
