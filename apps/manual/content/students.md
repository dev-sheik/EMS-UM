# Students

**Code:** SU-03 · **Menu:** Setup

## What this screen is for
Here you keep the bio-data of every student, batch by batch and branch by branch.
You can add a student, upload a passport photo, add many students from Excel and give register numbers to a whole branch at once.

## Before you start
- Add the batch and regulation in **Entity Setting** first.
- Add the branch in **Programmes & Branches** first. The branch code must be 3 digits if you want to generate register numbers.
- For register numbers, enter the 4 digit institution code in **Institution Settings** first.
- You need **Read** access to view students. You need **Full** access to add, change, delete, upload photo, import, export and generate register numbers.
- Users with only Read access do not see parent contact details and government ID numbers. The screen says "These details are only shown to users with Full access to Students."

## How to use it, step by step

**Filters (left side)** — Choose which students you want to see.
1. Choose the **Academic year**.
2. Choose the **Programme / branch**.
3. Choose the **Status**: **All**, **Alive**, **Break** or **Discontinued**.
4. Type in **Search by name or number** to find a student by name, admission number or register number.
5. The table shows **S.No**, **Adm. no.**, **Student name**, **D.O.B.**, **G** and **Reg. no.** A student who is not Alive shows the status in brackets next to the name.
6. Click a student to see the bio-data on the right (**Biodata**).
7. If you have unsaved changes, a question "Discard your unsaved changes?" will come first.

**New student** — Adds a student in the batch and branch on screen.
1. Choose the **Academic year** and **Programme / branch** first.
2. Click **New student**.
3. Fill the form. **Admission no.** and **Full name** are mandatory.
4. Click **Save**.

**Name and personal information**
- **Full name** — Mandatory. Up to 120 characters.
- **Initial**, **Name in Tamil**, **Name in Unicode** — Optional.
- **Gender** — Tick **Male** or **Female**.
- **Blood group** — Choose from A+, A-, B+, B-, AB+, AB-, O+, O-.
- **Date of birth** — Pick a date from 01-01-1940 up to today.

**Student photo (right of the personal information)**
1. Click **Upload photo**.
2. Choose a JPEG, PNG or WebP picture. The system makes it passport size by itself.
3. For an existing student, the photo is saved at once. For a new student, it is saved along with the student when you click **Save**.
4. To replace it, click **Change**. To take it away, click **Remove** and confirm "Remove this photo?".
- The photo must be under 1 MB.

**Admission and academic identification**
- **Admission no.** — Mandatory. Up to 30 characters. It is changed to capital letters.
- **Admission date** — Pick a date.
- **Roll number** (up to 30), **Section** (up to 10), **Register number** (up to 30).

**Educational background**
- **Medium in HSC** — Tick **Tamil medium** or **Other medium**.
- **Part I selected** — Choose from the list. To add a new choice, click the **+** button, type the name and click **Add**.

**Demographic and community information**
- **Nationality**, **Religion**, **Community**, **Caste** — Up to 60 characters each.

**Parent and contact information** (Full access only)
- **Parent / guardian name**, **Parent relation (Father / Mother / Guardian)**, **Door number and street**, **Town / taluk**, **City / district**, **State**, **Country**, **PIN code**, **Phone number**, **Email address**.

**Government and education identification** (Full access only)
- **Aadhaar number** (12 digits), **Name in Aadhaar**, **EMIS number**, **UMIS number**, **NAD ABC ID**.

**Admission information**
- **Boarding status** — **Day scholar** or **Hosteller**.
- **Admission quota** — **Management**, **Government (merit)**, **Sports**, **7.5** or **Others**.
- **Mode of admission** — **Regular**, **Rejoin**, **Transfer**, **Lateral** or **Transfer cum rejoin**. The default is Regular.
- **Semester number admitted** — 1 to 20.
- **Regulation** — Choose from the list.
- **Status** — **Alive**, **Break** or **Discontinued**.
- **Semester (for the status)** — 1 to 20.
- **NCRF eligibility** — **HSC**, **Diploma**, **UG (3)** or **UG (4)**.
- **Remarks** — Up to 500 characters.
- **Specialization** — Up to 120 characters.

**Save** — Saves the student. It is greyed out until you change something. The status shows **EDITING**, then **SAVED**.

**Cancel** — Throws away your changes.

**Delete** — Removes the student.
1. Click **Delete**.
2. Confirm: Delete "<name>"? This cannot be undone.
3. If the student has registrations or results, deletion is refused. Set the **Status** to **Discontinued** instead.

**Three dots menu (top of the list)** — Has these options (Full access only).

**Import students from Excel**
1. Click **Import students from Excel**.
2. Click **Download blank template**, fill it, then click **Select Excel file** and choose the .xlsx file.
3. The file is checked at once. Nothing is saved yet. Read the problems table.
4. If some rows are wrong, fix them and select the file again. Or tick "Import the correct rows and skip the ones with problems".
5. Click **Import**. You will see "Imported N students."
- Required columns: **Admission no**, **Year**, **Major** (the branch code), **Name**.
- Date columns must be in DD-MM-YYYY format.

**Register numbers**
1. Choose the year and branch, then click **Register numbers**.
2. Choose **Mode of admission**, **Order by** (Student name or Admission number) and **Direction** (Ascending or Descending).
3. The **Starting number** is suggested for you. You may change it (001 to 999).
4. Check the boxes: **Institution code**, **Year (last 2 digits)**, **Branch code** and **Prefix**. Check also the list of numbers shown.
5. Tick "I have checked that the prefix ... and the numbers above are correct."
6. Click **Generate N regular register numbers**. You will see "Numbered N students: first to last."
- The register number is institution code (4 digits) + year (2 digits) + branch code (3 digits) + serial (3 digits).
- Each mode of admission starts in its own range: Regular 001 to 200, Lateral entry 301 to 500, Rejoin 501 to 700, Transfer 701 to 900, Transfer cum rejoin from 901.
- Students who already have a register number are never changed.

**Export this branch to Excel** / **Export all branches to Excel** — Downloads the students of this year. Full access is needed because it has parent contact and ID numbers.

## Rules and restrictions
- Admission number must be unique across all students. Capital and small letters are treated as the same.
- Register number must be unique, if given.
- Date of birth must be a real date between 01-01-1940 and today.
- Email must look like name@example.com. Aadhaar must be 12 digits (spaces are allowed).
- The batch and branch of a student cannot be changed by editing. Use **Transfer and Rejoin Handling** for that.
- The batch and regulation must be from the Entity Setting lists.
- A student with registrations or results cannot be deleted.
- Register number generation needs a 4 digit institution code and a 3 digit branch code. Otherwise a red message appears and the button stays disabled.
- Register numbers of a mode cannot go beyond its range. Lateral entry cannot pass 500, for example.
- Photo must be JPEG, PNG or WebP and under 1 MB.
- Users with Read access can see the student list and personal details but cannot change anything.

## Common messages and problems
- **Enter the admission number** / **Enter the student name** — Fill the mandatory field. If Save does nothing, check these two first.
- **That admission number is already used by another student.** — Use a different admission number.
- **That register number is already used by another student.** — Use a different register number.
- **Enter a valid date of birth (that date does not exist)** — Check the date.
- **The date of birth must be between 01-01-1940 and today** — Check the year.
- **Enter a valid email address** — Correct the email.
- **The Aadhaar number must be 12 digits** — Correct the number.
- **This student has registrations or results, so cannot be deleted. Set the status to Discontinued instead.** — Change the status.
- **The student was saved, but the photo could not be uploaded. Choose it again.** — Upload the photo again.
- **The photo is too large. Use a passport-size picture under 1 MB.** — Choose a smaller picture.
- **The institution code is not set. Enter the 4-digit code in Institution Settings first.** — Set it and try again.
- **The branch code "..." is not 3 digits. Correct it under Programmes & Branches first.** — Correct the branch code.
- **Every regular student here already has a register number.** — Nothing left to number.
- **The prefix is now ..., not .... Check it again before running.** — Check the boxes again.
- **One of those register numbers is already used by another student. Change the starting number and check again.** — Change the starting number.
- **The first row must hold the column names. Missing: ...** (import) — Add the missing columns.
- **This admission no is already saved.** (import) — That student already exists.
- **Could not load this screen.** — Refresh the page.

## Tips
- Use the import for a new batch. Then use **Register numbers** to number all students together.
- Search by name or number to find a student quickly.
- Do not delete a student who has left. Change the status to **Break** or **Discontinued**.
