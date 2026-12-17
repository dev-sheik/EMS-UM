# Dummy Numbering

**Code:** EP-14 · **Menu:** Exam Process

## What this screen is for
Here you give each student who appeared in a paper a secret dummy number, so the answer script can be valued without the name. You can print stickers and the Book Reference (B.REF) sheet, and export the register number to dummy number list.

## Before you start
- An exam cycle must exist under Setup, Exam Settings. Set "scripts per cover" there too. If not set, 25 is used.
- Question paper codes must be assigned (Exam Preparation, Question Paper Code Assignment). Otherwise the screen says "No question paper codes are assigned for this cycle yet."
- The Nominal Roll must be saved.
- Complete **End Semester Attendance** first. Absent students get no dummy number.
- Access for this module is **Allow / Deny** only. There is no Read or Full level. Whoever is allowed can number, clear, print and see the register number to dummy number list. Kindly give this access to trusted staff only.

## How to use it, step by step

**Choose the paper**
1. Choose **Exam cycle**. Optionally choose **Exam date** and **Session**.
2. In the **Question papers** table, click a paper. The table shows Q.P. code, Subject name, Date, **Reg.**, **Abs.**, **App.** (appeared), **From**, **To** (dummy number range) and **B.R.No.**

**From and To**
1. Enter **From**, the starting dummy number (mandatory, 1 or more). If the paper is already numbered, its saved start is shown.
2. **To (optional)** — if you fill it, the range must be big enough for all students.
3. **B.R.No. (automatic)** — given by the system in order of exam date and session. You cannot type it. It looks like BR26ES001.
4. Below the fields you see the number of students and scripts per cover.

**Ordered** — gives numbers in register number order, starting from **From**.

**Random shuffle** — gives the same numbers in a random order. This is the usual choice. If Auto shuffle is on in Exam Settings, the screen reminds you.

**Sequence shuffle** — takes students ten at a time, gives each ten a run of ten consecutive numbers, and mixes the runs. It needs at least 20 students.

After clicking any of these, you see the numbers in the **Dummy No.** column and the status shows **EDITING**. Nothing is stored yet. You can click another button to try again.

**Save**
1. Click **Save** to store the numbers. It is enabled only when every student has a number.
2. Status shows **SAVED**.

**Clear** (red button) — removes the saved dummy numbers of this paper after you confirm "Clear the dummy numbers of ...?". It is enabled only if the paper has saved numbers.

**Sticker** — prints A4 sheets of dummy number stickers (12 rows of 4) with the Q.P. code and a barcode of the number.

**Print B.REF** — prints the Book Reference sheet: Controller of Examinations office heading, Q.P. code, exam date, course name, scripts, B.R.No., dummy number from and to, valuation date, and spaces for examiner and chief examiner names and signatures. The scripts are grouped cover by cover.

**Export** — downloads dummy-numbers.xlsx. Enabled only when numbers are saved.

## Rules and restrictions
- Only students who appeared (not absent) are numbered.
- A dummy number is used once in the whole cycle. Two papers cannot have overlapping numbers.
- If the paper already has numbers, you are asked "This paper already has dummy numbers. Number it again?"
- Sequence shuffle is refused if there are fewer than two full runs of ten students (less than 20 students).
- Saving replaces the earlier numbering of that paper.
- Up to 5000 students can be numbered at once.
- B.R.No. is automatic and is kept once saved.

## Common messages and problems
- **"Enter the starting number (From) first."** — Type a number in **From**.
- **"The range X to Y holds N numbers, but M students need one."** — Make **To** bigger or leave it blank.
- **"X to Y overlaps the numbers A to B already given to (paper). Start after B or choose another range."** — Choose a start number after the other paper's range.
- **"Sequence shuffle gives each ten students a run of ten consecutive numbers... Use Random shuffle instead."** — Use **Ordered** or **Random shuffle** for small papers.
- **"... are already given to ... in this cycle. Choose a starting number that is not used."** — Change **From**.
- **"Some of these numbers are already used by another paper in this cycle."** — Change **From**.
- **"That question paper has no registered students. Reload the screen."** / **"A student is not registered for this paper. Reload the screen."** — Refresh the page.
- **"Could not export the numbers."** — Try again later.

## Tips
- Plan number ranges before you start, for example 1001 for the first paper and the next free number for the next paper.
- Check the **Abs.** and **App.** columns against the invigilator's sheet.
- Keep the register number to dummy number list confidential.
