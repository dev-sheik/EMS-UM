# Exam Halls

**Code:** SU-10 · **Menu:** Setup

## What this screen is for
Here you keep the list of examination halls and how the seats are arranged in each hall. You can see a live picture of the seating and mark damaged seats. Seating plans use this data later.

## Before you start
- No other module needs to be completed first.
- Keep ready: hall name, number of rows and columns, and how many students sit in the hall.
- You need **Full** access to add, change or delete. With **Read** access you can only view.

## How to use it, step by step
The list on the left (**Examination halls**) shows **Hall name**, **Seats** and **Available**. The right side shows **Hall configuration** and **Seating arrangement preview**.

**New hall** — adds a hall.
1. Click **New hall**.
2. Type the **Hall name** (up to 60 characters).
3. In **Dimension (rows × columns)**, type the number of rows and columns.
4. Type **No. of occupants**. This is the number of seats actually used.
5. Choose **Numbering order**: **Vertical** (numbers go down each column) or **Horizontal** (numbers go along each row).
6. Choose **Direction**: **Straight** or **Curved**. Curved reverses every second column (or row), so the numbering continues from where the last one ended.
7. Look at the **Seating arrangement preview**. It changes as you type. The front of the hall is at the top.
8. Click **Save**.

**Mark damaged seats** — in the preview, click a seat to mark it damaged. Click it again to restore it. The preview shows **Total seats**, **Damaged** and **Available capacity**. Then click **Save**.

**Open an existing hall** — click a row in the list.

**Save** — enabled only after a change (status **EDITING**). It stays disabled if rows or columns are invalid.

**Cancel** — throws away your changes.

**Delete** — removes the hall.
1. Select the hall.
2. Click **Delete**.
3. Confirm: Delete "<hall name>"? This cannot be undone.

If you move to another hall with unsaved changes, you are asked **Discard your unsaved changes?**

## Rules and restrictions
- **Hall name** is mandatory, up to 60 characters. Two halls cannot have the same name.
- Rows and columns must be whole numbers from 1 to 50.
- **No. of occupants** is mandatory, a whole number, at least 1.
- Occupants cannot be more than rows multiplied by columns.
- A damaged seat is remembered by its place (row and column), not by its number. If you change numbering, the damaged place stays the same.
- Damaged seats are not given to students. **Available** = occupants minus damaged seats.
- A hall used in seating plans cannot be deleted.
- Delete cannot be undone.
- Without **Full** access, buttons are hidden, fields are locked and seats cannot be clicked.

## Common messages and problems
| Message | What to do |
|---|---|
| Enter the hall name | Type the hall name. |
| The name can be up to 60 characters | Shorten the name. |
| A hall with that name already exists. | Use a different name. |
| Enter the number of rows / columns | Fill the box. |
| The number of rows (columns) must be a whole number | Do not use decimals. |
| There must be at least 1 row (column) | Type 1 or more. |
| There cannot be more than 50 rows (columns) | Type 50 or less. |
| Enter the number of occupants | Fill the occupants box. |
| There must be at least 1 occupant | Type 1 or more. |
| The hall has only N seats (R × C) | Reduce occupants or increase rows or columns. |
| This hall is used by seating plans and cannot be deleted. | Remove it from seating plans first, or keep the hall. |
| Enter the rows and columns to see the seating. | Type valid rows and columns. |
| Hall not found | Someone may have deleted it. Refresh the page. |

## Tips
- If rows or columns show a red message, the preview still shows the last valid size. Correct the value to continue.
- Mark damaged seats before you make seating plans.
