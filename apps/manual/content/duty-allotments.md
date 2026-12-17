# Duty Allotments and Claims

**Code:** EP-11 · **Menu:** Exam Process

## What this screen is for
Here you give exam duties to staff (for example hall duty) on a date and session. The screen then works out how much each person can claim, and shows a day-wise abstract of duties. You can also print claim sheets.

## Before you start
- An exam cycle must exist under Setup, Exam Settings.
- Staff must be present in the Staff master.
- Duty types and their rates must be set under Setup, Institution Settings. If a rate is missing, that duty is counted as zero in claims.
- Halls and subjects must exist if you want to choose them. Halls with a saved Seating Plan for the same date and session are suggested to you.
- You need **Full** access to add, edit or delete. With **Read** access you can view, export and print.

## How to use it, step by step

**Top filters** — **Exam cycle**, **From** and **To** dates, **Duty**, **Staff** (All, Internal, External) and **Name** (type part of a name). The list, claims and abstract all follow these filters.

**Tabs** — **Duties**, **Claims** and **Abstract**. Click a tab to switch.

**Export (Excel)** — downloads exam-duties.xlsx for the cycle. It is disabled when there are no duties.

**Duties tab — New**
1. Click **New**. The form **New duty** opens on the right.
2. Choose **Staff member** (mandatory).
3. Choose **Duty** (mandatory).
4. Choose **Date (first day)** (mandatory).
5. If the same duty is needed on many days, fill **Last day (optional)**. The duty is added for each working day from the first to the last day.
6. Choose **Session** (FN or AN).
7. Choose **Hall** (optional). Halls with a seating plan on that date and session come first, with the number of students and "no duty yet" or the duties already given. A small note lists halls that have no duty yet.
8. Choose **Subject** (optional).
9. Enter **Quantity**. If the duty is paid per unit (not per day), it becomes **Quantity (required)**.
10. Click **Save**. Status shows **SAVED**. For a date range, a message tells you "N day(s) added" and how many were skipped.

**Edit a duty** — click a row in the table. Change the details and click **Save**. The status shows **EDITING** while the form is open. When editing, the "Last day" field is not shown.

**Delete** — open the duty, click **Delete**, confirm "Delete this duty?".

**Cancel** — closes the form without saving.

**Claims tab**
1. Shows each staff member with number of Duties, **Claim**, **D.A.** and **Total**, and a grand total for **All staff**.
2. Click **Print claim sheets (N)** to print an "Examination duty claim" sheet for each person. It has signature lines for the claimant, Controller of Examinations and Principal.
3. Claims follow your filters. So filter by date to claim for a period only.

**Abstract tab** — a table of date and session against each duty type, with counts and totals.

## Rules and restrictions
- Staff member, Duty and Date are mandatory.
- The same person cannot have two duties in the same date and session.
- Range of days: Sundays and full-day holidays are skipped. People who already have a duty that day and session are skipped too. The last day cannot come before the first day. A range can cover at most 400 days.
- Quantity must be a whole number from 1 to 100000. For per-unit duties quantity is mandatory.
- A duty cannot be moved to another exam cycle.
- How claim is worked out: for per-day duties, one session gives the half-day rate; both sessions on the same day for the same duty give the full-day rate (or double the half-day rate if no full-day rate is set). D.A. follows the same rule. For per-unit duties, claim is quantity times the per-unit rate.
- Claims are calculated by the screen from duties and rates. They are not typed in.

## Common messages and problems
- **"Choose the staff member" / "Choose the duty" / "Choose the date of the duty" / "Choose the session"** — Fill the field.
- **"... is paid per unit, so enter the quantity."** — Type the quantity.
- **"The quantity must be at least 1"** — Enter 1 or more.
- **"This person already has a duty in that date and session."** — Change the date, session or person.
- **"This person already has a duty in that session on every one of those days."** — Nothing to add for that range.
- **"Every day in that range is a Sunday or a holiday."** — Choose working days.
- **"The last date cannot come before the first"** — Correct the dates.
- **"Choose the duty from the list." / "Choose the staff member from the list." / "Choose the hall from the list." / "Choose the subject from the list."** — Pick from the drop-down.
- **"Rate not set for ...; those duties count as zero. Set the rates under Setup → Institution Settings."** — Ask the admin to set rates.
- **"This duty no longer exists. Reload the screen."** — Refresh the page.
- **"Could not export the duties."** — Try again later.

## Tips
- First save the Seating Plans, so the hall suggestions appear while giving hall duty.
- Use **Last day** to save time for long duties.
- Check the **Claims** tab for missing-rate warnings before printing.
