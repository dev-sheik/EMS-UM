# Semester Grade Scheme

**Code:** SU-05 · **Menu:** Setup

## What this screen is for
Here you set how semester marks are converted into a grade and grade point. Each scheme applies from a batch year onwards. A scheme has many marks ranges.

## Before you start
- No other module needs to be completed first.
- Keep the marks ranges and grade points ready, as per your college rules.
- You need **Full** access to add, change or delete. With **Read** access you can only view.

## How to use it, step by step
The list on the left shows each scheme as "<year> batch onwards" with the number of **Ranges**. The newest batch is shown first. The right side shows the **Batch** and the **Semester grades ranges** table.

**New batch** — adds a scheme for a new batch year.
1. Click **New batch**.
2. The ranges of the latest batch are copied for you. Change only what is different.
3. Type **With effect from (batch year)**, for example 2024.
4. Fill the table. Columns are **Marks from**, **Marks to**, **Classification**, **Grade** and **Grade point**.
5. Click the **+** button to add one more range row.
6. Click the **×** button at the end of a row to remove that row.
7. Click **Save**. The status shows **SAVED**.

**Change an existing scheme** — click a batch in the list, edit the batch year or the rows, then click **Save**.

**Save** — enabled only after you change something (status shows **EDITING**).

**Cancel** — throws away your changes.

**Delete** — removes the whole scheme of that batch.
1. Select the batch.
2. Click **Delete**.
3. Confirm: Delete the scheme for the <year> batch? This cannot be undone.

If you click another batch or **New batch** with unsaved changes, you are asked **Discard your unsaved changes?**

## Rules and restrictions
- Batch year is mandatory. It must be a whole number from 1990 to 2100.
- Only one scheme is allowed for one batch year.
- A scheme needs at least 1 range and can have at most 30 ranges.
- **Marks from**, **Marks to**, **Grade** and **Grade point** are mandatory in each row.
- Marks must be between 0 and 1000. Decimal values with 2 places are allowed.
- **Marks from** cannot be more than **Marks to**.
- Marks ranges must not overlap. A range whose start is equal to or less than the end of the earlier range is rejected.
- **Grade** can be up to 10 characters. **Classification** can be up to 30 characters (it can be left empty).
- **Grade point** must be between 0 and 20.
- Delete cannot be undone.
- Without **Full** access, the buttons are hidden and the fields are locked.

## Common messages and problems
| Message | What to do |
|---|---|
| Enter the batch year | Type the batch year. |
| The batch must be a whole number | Type a year like 2024. |
| Enter a valid batch year | Use a year between 1990 and 2100. |
| A scheme already exists for that batch. | Open that batch from the list and edit it. |
| Add at least one grade range | Click **+** and add a row. |
| A scheme can have up to 30 grade ranges | Remove extra rows. |
| Enter the marks from / Enter the marks to | Fill the marks in that row. |
| Marks cannot be negative / Marks cannot be more than 1000 | Correct the marks. |
| Marks: the "from" value cannot be more than the "to" value | Swap or correct the values. |
| Marks: this range overlaps another range | Change the marks so ranges do not overlap. |
| Enter the grade | Type the grade in that row. |
| Enter the grade point | Type the grade point in that row. |
| The grade point cannot be more than 20 | Correct the grade point. |
| Grade scheme not found | Someone else may have deleted it. Refresh the page. |

## Tips
- Use **New batch** to start from the latest scheme. It saves typing.
- Check that the end of one range and the start of the next range do not touch.
