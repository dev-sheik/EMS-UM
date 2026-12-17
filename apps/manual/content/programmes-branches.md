# Programmes & Branches

**Code:** SU-01 · **Menu:** Setup

## What this screen is for
Here you build the course structure of the college. It has three steps: **Level** (for example Under Graduate), **Category** under a level (for example Engineering), and **Branch** under a category (for example Civil).
For each batch you also keep the number of years, semesters and the default exam fees.
Subjects and students are always attached to a branch, so this screen must be done first.

## Before you start
- Add the batches and regulations first in **Entity Setting** (Setup). The **Batch** and **Regulation year** drop-downs on this screen show only those lists.
- You need **Read** access to view this screen. You need **Full** access to add, change, clone or delete.
- The **New Batch** button also needs Full access on Entity Setting. Otherwise it stays greyed out.

## How to use it, step by step

**Left side list** — Shows all levels, with their categories and branches inside.
1. Choose the **Batch** at the top of the list. Only the programmes of that batch are shown.
2. Use **Search programmes and branches** to find a name, code or short name.
3. Click the small arrow next to a level to open or close it. Each level shows how many branches it has.
4. Click any level, category or branch name to see its details on the right side (**Dashboard**).
5. If you have unsaved changes, a question "Discard your unsaved changes?" will come first.

**New level** — Adds a top level, for example Under Graduate.
1. Click **New level**.
2. Fill in the **Basic information** and **Academic details** (see the fields below).
3. Click **Save**.

**+ category** — Adds a category under a level.
1. Click **+ category** next to the level.
2. The new category starts with the fees of its level. Change only what is different.
3. Fill **Code** and **Full name**, then click **Save**.

**+ branch** — Adds a branch under a category.
1. Click **+ branch** next to the category.
2. The new branch starts with the fees of its category.
3. Fill **Code** and **Full name**, then click **Save**.
4. A branch cannot have anything under it.

**Fields on the right side**
- **Code** — Mandatory. Up to 20 characters.
- **Full name** — Mandatory. Up to 200 characters.
- **Programme (parent)** — Shows where this record sits. You cannot type here.
- **Branch** — Shows the branch name for a branch. Shows "Not applicable" for level and category.
- **Batch** — The batch these details belong to. Choose from the list.
- **Regulation year** — The regulation this batch follows. You cannot choose a year later than the batch.
- **Short name** — Optional. Up to 40 characters.
- **Number of years** — Whole number from 1 to 10.
- **Semesters** — Whole number from 1 to 20.
- **Default exam fee structure** — Amounts for Application fee, Theory fee, Practical fee (regular hours), Practical fee (special hours), Theory cum practical fee, Project / viva voce fee, Internship / inplant / soft skill fee, Additional fee to arrears per paper, Semester marksheet fee, Consolidated marksheet fee, Improvement fee, Late fee, College certificates fee, University certificates fee, Miscellaneous fee and Other fee.

**New Batch** — Goes to Entity Setting to add a new batch year.
1. Click **New Batch**. The Entity Setting screen opens on the Batches list.
2. Type the year and click **Add**.
3. Click **Back to Programmes & Branches**. The screen opens on the new batch.
4. To bring the levels, categories and branches into the new batch, use the arrow button described below.

**Bring down arrow button (square with a down arrow)** — Appears next to a level or category.
1. Select the batch in the **Batch** list.
2. Click the arrow button next to the level (or category).
3. Confirm the question, for example "Give every category under "Under Graduate" its own details for 2026, with this level's fees?"
4. Every category (or branch) under it gets its own details for that batch, with the fees of the parent.
5. A message shows how many were brought in and how many already had details.
6. The button appears only when the level or category already has its own details for that batch and something under it does not.

**Save** — Saves the details.
1. Change the fields. The status at the top shows **EDITING**.
2. Click **Save**. The status shows **SAVED**.
3. The button is greyed out until you change something.

**Cancel** — Throws away your changes and shows the saved details again.

**Clone** — Makes a copy of the selected record in the same place.
1. Select the level, category or branch.
2. Click **Clone**.
3. A copy is made with the name "<name> (copy)" and the code "<code>-COPY". Only the details of the batch on screen are copied. Items under it are not copied.
4. Change the code and name of the copy, then click **Save**.

**Remove <year>** (for example **Remove 2026**) — Removes only the details of that batch.
1. Select the batch in the list.
2. Click **Remove 2026**. It works only if the record has its own details for that batch and also details for at least one other batch.
3. Confirm the warning. The details of that year for this record and everything under it are deleted. Students and subjects are not deleted.
4. That year will then follow the previous year's details.

**Delete** — Removes the record.
1. Select the record and click **Delete**.
2. If the record has details for other batches, the question says "Remove "<name>" from 2026? Its details for other academic years are kept." Only that batch is removed.
3. Otherwise the question says "Delete "<name>" with the details of every academic year? This cannot be undone."
4. Confirm to continue.

## Rules and restrictions
- Level holds categories. Category holds branches. A branch cannot hold anything.
- The **Code** must be unique among records under the same parent.
- The **Batch** must be one added in Entity Setting. The **Regulation year** also must be from that list, and cannot be later than the batch.
- Fee amounts cannot be negative and cannot be more than 100,000,000. You can leave a fee blank.
- A record cannot be deleted while it still has categories or branches under it. Delete or remove those first.
- A record cannot be deleted if it is used by students, subjects, internal tests, nominal rolls, transfer or rejoin records, or moderation runs.
- A record must keep details for at least one batch. To remove the last one, use **Delete**.
- If you change the **Batch** of a record to a year where it already has details, saving is refused.
- Users with only Read access can see all details but cannot change anything. The buttons **New level**, **Clone**, **Delete**, **Save** and the plus buttons are hidden for them.
- The valuation scheme and examination term captions are not asked on this screen.

## Common messages and problems
- **Enter a code** / **Enter the full name** — Fill the mandatory field.
- **The code can be up to 20 characters** / **The name can be up to 200 characters** / **The short name can be up to 40 characters** — Shorten the text.
- **Years must be at least 1** / **Years cannot be more than 10** — Check the Number of years.
- **Semesters must be at least 1** / **Semesters cannot be more than 20** — Check the Semesters.
- **Amounts cannot be negative** / **That amount is too large** — Correct the fee.
- **That code is already used here.** — Another record under the same parent has this code. Use a different code.
- **Batch 2027 is not in the list of batches. Add it under ... first.** — Add the batch in Entity Setting.
- **Regulation "2030" is not in the list of regulations...** — Add it in Entity Setting or choose another.
- **A batch cannot be under a regulation that starts later (2030).** — Choose a regulation year equal to or earlier than the batch.
- **This record already has details for 2026. Choose another year, or remove those details first.** — You tried to move to a year that already has details.
- **Remove what is under it first: this one still has categories or branches.** — Delete the inner records first.
- **"<name>" cannot be deleted because it is used in other academic years (...)** — Students or subjects use it. The message shows how many, year by year.
- **A record needs details for at least one academic year. Delete the record instead.** — You tried to remove the only batch.
- **2026 cannot be removed: "<name>" exists only from 2026 and is used (...). Remove what uses it first.** — Remove the students or subjects that use it.
- **Save the details of 2026 for "<name>" first...** — Click Save for the parent for that batch before using the bring down arrow.
- **Nothing under "<name>" is offered in 2026 yet.** — No inner record is available for that batch.
- **It has no details for 2026 to copy.** — Clone works only for a batch the record has details for.
- **There are no programmes yet.** / **No programmes yet. Use "New level" to add the first one, for example Under Graduate.** — Start with **New level**.
- **Nothing matches.** — Change your search words.

## Tips
- Fill the level fees properly first. Categories and branches take them as the starting point.
- After adding a new batch, use the bring down arrow to avoid typing everything again.
- Check the **EDITING** status before you leave the screen, so no work is lost.
