# Internal Test Settings

**Code:** SU-15 · **Menu:** Setup

## What this screen is for
Here you set up the internal tests (for example CIA or model test) for each programme category. For each test you decide whether it has marks, TQA and attendance, and the maximum marks for theory, practical and project papers.

## Before you start
- At least one programme category (level) must exist in **Programmes & Branches**. If not, the screen says: There are no programme categories yet. Add a level under Programmes & Branches first.
- Keep ready: test code and name, maximum marks, prescribed attendance hours and closure date.
- You need **Full** access to add, change or delete. With **Read** access you can only view.

## How to use it, step by step
The list on the left (**Internal tests**) has a **Programme category** drop-down. The table shows **Test code**, **Test name**, and ticks under **Mark**, **TQA** and **ATT** (attendance).

**Programme category** — choose the category first. The list shows tests of that category only.

**New test** — adds a test in the chosen category.
1. Choose the **Programme category**.
2. Click **New test**.
3. Under **Test configuration**, type the **Test code** (up to 20 characters) and **Test name** (up to 80 characters).
4. Under **Components**, tick **Mark**, **TQA** and **Attendance** as needed. **Mark** is ticked by default.
5. Under **Assessment configuration**, fill the table for **Theory**, **Practical** and **Project**. The rows are **Maximum test mark**, **Maximum TQA mark** and **Maximum hours / mark**. The mark rows are open only if **Mark** or **TQA** is ticked.
6. Under **Attendance configuration**, choose the **Default attendance closure date** and type **Attendance prescribed hours**. These are open only if **Attendance** is ticked.
7. Under **General information**, type **General code** and **General name** (optional).
8. Click **Save**.

**Change a test** — click a row, edit and click **Save**. The programme category of a test cannot be changed.

**Save** — enabled only after a change (status **EDITING**). After saving, the status shows **SAVED**.

**Cancel** — throws away your changes.

**Delete** — removes the test.
1. Select the test.
2. Click **Delete**.
3. Confirm: Delete "<test name>"? This cannot be undone.

If you move to another category or test with unsaved changes, you are asked **Discard your unsaved changes?**

## Rules and restrictions
- **Test code** and **Test name** are mandatory.
- The same test code cannot be used twice in one programme category. It can be used in a different category.
- All mark and hour boxes need whole numbers from 0 to 1000. They can be left empty.
- **Maximum test mark** is disabled unless **Mark** is ticked. **Maximum TQA mark** is disabled unless **TQA** is ticked.
- The attendance boxes are disabled unless **Attendance** is ticked.
- A test cannot be deleted after marks or attendance are entered for it.
- Delete cannot be undone.
- Without **Full** access, **New test**, **Save**, **Cancel** and **Delete** are hidden and fields are locked.

## Common messages and problems
| Message | What to do |
|---|---|
| Enter the test code | Type a test code. |
| The code can be up to 20 characters | Shorten it. |
| Enter the test name | Type a test name. |
| The name can be up to 80 characters | Shorten it. |
| That test code is already used in this programme category. | Use another code. |
| The theory test mark must be a whole number | Do not use decimals. Same for other mark boxes. |
| ... cannot be negative / cannot be more than 1000 | Type a value from 0 to 1000. |
| Enter the closure date as a date | Choose a proper date. |
| Choose a programme category | Select a valid category from the list. |
| Marks or attendance have been entered for this test, so it cannot be deleted. | Keep the test. Edit it if needed. |
| Internal test not found | Someone may have deleted it. Refresh the page. |
| No internal tests here yet. | Use **New test** to add one. |

## Tips
- Set up all tests before staff start entering marks or attendance.
- Tick only the components you really use. This keeps the form simple.
