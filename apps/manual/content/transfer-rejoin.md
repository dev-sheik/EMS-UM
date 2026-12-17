# Transfer and Rejoin Handling

**Code:** SU-09 · **Menu:** Setup

## What this screen is for
Here you move a student to another academic year or branch (transfer), or bring back a student who was on a break or discontinued (rejoin). Every move is saved as history for that student.

## Before you start
- The student must already be added in the **Students** module.
- The batch (academic year) and the regulation you want to use must already exist under Setup → Entity Setting.
- The branch must already exist in **Programmes & Branches**.
- You need **Full** access to record a move. With **Read** access you can only see the student and the history.

## How to use it, step by step
The list on the left (**Students**) has filters: **Academic year**, **Status**, **Programme / branch**, and a search box (name, admission number or register number). Click a student to open the details on the right.

**Student details** — the right side shows **Name**, **Admission no.**, **Register no.** and **Status** of the student.

**Transfer student** — for a student whose status is Alive (active).
1. Select the student in the list. The section is named **Record a transfer**.
2. Choose the **Date** of the move.
3. Choose **Moves to academic year**.
4. Choose **Moves to branch**. Only the branches of that year are shown.
5. If needed, type **Semester joined** (1 to 20).
6. If the regulation changes, choose it under **Regulation (if it changes)**. Keep **No change** otherwise.
7. Type **Order / reference no.** (optional, up to 80 characters).
8. Type **Remarks** (optional, up to 500 characters).
9. Click **Transfer student** and confirm the question: Transfer <name>? This moves the student to the chosen year and branch.
10. A green message shows the new year and branch of the student. The status shows **SAVED**.

**Rejoin student** — for a student whose status is Break or Discontinued.
1. Select the student. The section is named **Record a rejoin**.
2. Fill the fields as above. The labels are **Rejoins academic year** and **Rejoins branch**.
3. Click **Rejoin student** and confirm.
4. The student becomes active again in the new year and branch.

**History** — a table of old moves: **Date**, **Type**, **From**, **To**, **Sem.**, **Reference** and **Remarks**. If there is no move, you see "No transfers or rejoins recorded for this student."

## Rules and restrictions
- Only an active student can be transferred. A student on a break or discontinued must use Rejoin.
- Only a student on a break or discontinued can rejoin. An active student cannot.
- A transfer to the same academic year and same branch is not allowed.
- The target must be a branch.
- The target year must be in the batch list, and the regulation must be in the regulation list (Setup → Entity Setting).
- After a transfer or rejoin, the student is active in the new year and branch. The semester joined and the regulation are updated only if you filled them.
- Semester must be a whole number from 1 to 20.
- Regulation can be up to 40 characters, reference up to 80, remarks up to 500.
- **Date** is mandatory.
- The **Transfer student** or **Rejoin student** button is disabled until a branch is chosen.
- History is kept and cannot be edited or deleted from this screen.
- Without **Full** access, the form and button are not shown.

## Common messages and problems
| Message | What to do |
|---|---|
| Only an active student can be transferred. Use Rejoin for a student on a break or discontinued. | Choose another student, or change the student status first in **Students**. |
| Only a student on a break or discontinued can rejoin. | Use Transfer for an active student. |
| The student is already in that academic year and branch. | Choose a different year or branch. |
| Choose a branch | Select a valid branch. |
| Batch <year> is not in the list of batches. Add it under Setup → Entity Setting first. | Add the batch, then try again. |
| Regulation "<text>" is not in the list of regulations... | Choose from the list, or add it first. |
| Choose the date | Pick the date. |
| The semester must be at least 1 / cannot be more than 20 | Correct the semester. |
| Student not found | Refresh the page. |
| No students in this year and branch. | Change the filters. |
| There are no branches yet. | Add branches in **Programmes & Branches**. |

## Tips
- Use the search box to find the student quickly.
- Write the order number in **Order / reference no.** for audit.
- Check the **History** table after the move.
