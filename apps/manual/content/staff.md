# Staff

**Code:** SU-07 · **Menu:** Setup

## What this screen is for
Here you keep the details of staff members, both internal staff of your college and external staff.
You record their department, contact and bank details, examination preferences (valuation, practical, Q.P. setting, viva) and the subjects they handle.
Other screens such as examiner appointments and duty allotments use this list.

## Before you start
- Add **Departments** and **Boards** in **Entity Setting** if you want to choose them. You can also add a new one with the **+** button on this screen.
- To give subjects to a staff member, the subjects must already be added in the **Subjects** screen.
- You need **Read** access to view staff. You need **Full** access to add, change, delete, import and export.
- Users with only Read access do not see contact details and bank details. The screen says "These details are only shown to users with Full access to Staff."

## How to use it, step by step

**Filters (left side)** — Find a staff member.
1. Choose **Staffs of**: **All**, **Internal** or **External**.
2. Choose the **Department**. External staff belong to a board, so choosing a department also finds the staff of the board with the same name.
3. Type in **Search by name or code**.
4. The table shows **S.No**, **Staff name**, **Department / board** and **College**. A person who is not Active shows the status in brackets, for example (relieved).
5. Click a person to see the details on the right (**Dashboard**).
6. If you have unsaved changes, a question "Discard your unsaved changes?" will come first.

**New staff** — Adds a staff member.
1. Click **New staff**.
2. Fill the form. **Name of staff** is mandatory. All other fields are optional.
3. Click **Save**.

**Personal and professional information**
- **Category** — Tick **Internal** or **External**. The default is Internal.
- **Name of staff** — Mandatory. Up to 120 characters.
- **Code** — Up to 30 characters.
- **Gender** — **Male** or **Female**.
- **Date of birth** and **Date of retirement** — Pick dates. Retirement date cannot be before the date of birth.
- **Qualification**, **Designation** — Up to 120 characters.
- **Years of experience** — Number from 0 to 80. One decimal is allowed.

**Department and institution**
- **Department** and **Board** — Choose from the list. To add a new one, click the **+** button, type the name and click **Add**.
- **Institution** — Up to 200 characters. It is shown in the **College** column of the list.
- **Location** — Up to 120 characters.
- **Fare / travelling allowance** — Amount, 0 or more.
- **Distance (kms)** — Whole number, 0 or more.

**Address and contact information** (Full access only)
- **College address**, **College PIN code**, **College contact number**, **College email**.
- **Residential address**, **Residential PIN code**, **Residential contact number**, **Residential email**.
- **Preferred contact** — **College** or **Residential**.

**Examination preferences**
- A small table with the rows **Valuation**, **Practical**, **Q.P. setting** and **Viva**. Tick **UG** or **PG** (or both) for each activity this person can do.

**Subjects handling**
- The table shows **Year**, **Course**, **Code**, **Subject** and **Sec.** for the subjects already assigned. The heading shows how many are assigned.
- To add subjects:
1. Under **Add subjects**, choose the **Year** and the **Course**.
2. Use **Search** (code or name) if needed.
3. Tick the subjects. You can use **Tick all shown**. Use **Clear** to untick.
4. Choose the **Section** (A to H) or keep **All**. **All** means every section.
5. Click **Add N selected**. The rows appear in the table.
6. Click **Save** at the top. The subjects are saved together with the staff record.
- To change a section, use the **Sec.** drop-down of that row. To remove a subject, click the **×** button of that row.
- A subject already assigned shows "assigned" and cannot be ticked again.

**Bank information** (Full access only)
- **Bank A/c. number**, **Bank A/c. name**, **Bank name**, **Branch**, **IFSC code**.

**Login and status information**
- **Login ID** — Up to 40 characters.
- **Status** — **Active**, **Relieved** or **Retired**.
- **Internal mark entry** — **Strict mode** or **Legacy mode**.
- **Attendance entry** — **Strict mode** or **Legacy mode**.

**Save** — Saves the staff member. It is greyed out until you change something. The status shows **EDITING**, then **SAVED**.

**Cancel** — Throws away your changes.

**Delete** — Removes the staff member.
1. Click **Delete**.
2. Confirm: Delete "<name>"? This cannot be undone.
3. If the person handles subjects or has question paper or examiner appointments, deletion is refused. Set the **Status** to **Relieved** or **Retired** instead.

**Three dots menu (top of the list)** — Full access only.

**Import staff from Excel**
1. Click **Import staff from Excel**.
2. Click **Download blank template**, fill it, then click **Select Excel file** and choose the .xlsx file.
3. The file is checked at once. Nothing is saved yet. Read the problems table.
4. If some rows are wrong, fix them and select the file again. Or tick "Import the correct rows and skip the ones with problems".
5. Click **Import**. You will see "Imported N staff."
- The only required column is **Name**.
- Dates must be in DD-MM-YYYY format. A department or board name that is new is added to the list.

**Export staff to Excel** — Downloads the staff list as an Excel file. Full access is needed because it has contact and bank details.

## Rules and restrictions
- Name is mandatory. Every other field is optional.
- Login ID must be unique. Two staff cannot have the same Login ID.
- Retirement date cannot be before the date of birth.
- Email addresses must look like name@example.com.
- The same subject and section cannot be listed twice for one person.
- A person can have up to 300 subject rows.
- A staff member who handles subjects, or has question paper or examiner appointments, cannot be deleted. Change the status instead.
- Department and board must be chosen from the list.
- Users with Read access can see the list and basic details but cannot change anything, and cannot see contact and bank details.
- Import: duplicate staff code or login ID inside the file, or already saved, is refused.

## Common messages and problems
- **Enter the staff name** — Fill the name.
- **That login ID is already used by another staff member.** — Use a different Login ID.
- **The retirement date cannot be before the date of birth** — Correct the dates.
- **Enter a valid email address** — Correct the email.
- **Experience cannot be more than 80 years** — Correct the experience.
- **The same subject and section is listed twice** — Remove one row or change the section. The row also shows "Listed twice" in red.
- **One of the chosen subjects no longer exists. Reload the screen and choose again.** — Refresh the page and add the subjects again.
- **This person handles subjects or has question paper or examiner appointments, so cannot be deleted. Set the status to Relieved or Retired instead.** — Change the status.
- **Choose the department and board from the lists.** — Pick from the drop-down.
- **The first row must hold the column names. Missing: Name.** (import) — Add the Name column.
- **This login id is already used by a saved staff member.** / **This staff code is already used by a saved staff member.** (import) — That person already exists.
- **Could not load this screen.** — Refresh the page.

## Tips
- Use the import to add all staff at the start.
- When a person leaves, set the status to **Relieved** or **Retired**. Do not delete.
- Use the department filter to find all staff of one department quickly.
