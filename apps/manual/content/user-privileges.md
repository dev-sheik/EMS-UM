# User Privileges

**Code:** SU-16 · **Menu:** Setup

## What this screen is for
Here you create login accounts for staff and decide what each person can do. You give roles, and you can change access for one module for one person (override). You can also limit sign-in to certain computers (addresses).

## Before you start
- Roles must already exist. You pick roles on this screen but cannot create them here.
- Keep ready: the person's login ID, name, starting date and a first password.
- This module has only **Allow** or **Deny** access. Give **Allow** only to trusted people, because they can change anyone's access.

## How to use it, step by step
The list on the left (**Users**) shows each login ID, name, roles and a status tag: **Active**, **Inactive**, **Expired** or **Not started**. Use the box **Search login ID or name** to find a user.

**New user** — adds an account.
1. Click **New user**.
2. Under **Account**, type **Login ID** (letters, numbers, dot, dash, underscore).
3. Type **Name**.
4. Choose **Commences on** (start date). Choose **Expires on (optional)** if the account should stop on a date.
5. Type **Password** (at least 8 characters).
6. Keep **Active** ticked. Tick **Must change password at next sign-in** if the user should set a new password.
7. Under **Roles**, tick one or more roles.
8. Under **Module access**, check the table (see below).
9. Click **Save**.

**Change a user** — click the user, edit and click **Save**. To change the password, type it in **New password**. Leave it blank to keep the old one.

**Login restrictions** — choose one:
- **Allow sign-in from any address** — no limit.
- **Only from these addresses** — type an IP address or a subnet (for example 192.168.10.0/24) in the box and click **Add**. Click **×** on an address to remove it.

**Roles** — a role is a ready-made set of access levels. If a user has many roles, the highest level is used.

**Module access** — the table has **Module**, **Type**, **From role**, **Access**. Menus can be opened or closed by clicking the menu name. For each module:
- Leveled modules show **None**, **Read**, **Full**.
- Toggle modules show **Deny** and **Allow**.
- The level from the role is selected first. Pick a different level to create an **Override**. A row appears with **Until** (date) and **Reason** (up to 250 characters).
- Click **reset** to remove the override.
- **Set all** with **Deny**, **Read** or **Full** changes all modules of that menu at once. Read becomes Deny for Allow/Deny modules.

**Save** — enabled only after a change (status **EDITING**).

**Cancel** — throws away your changes.

If you open another user with unsaved changes, you are asked **Discard your unsaved changes?**

## Rules and restrictions
- **Login ID** needs at least 3 characters and only letters, numbers, dots, dashes and underscores. It must be unique.
- **Name** is mandatory.
- Password needs at least 8 characters. For a new user it is mandatory. For an old user it is optional.
- **Expires on** cannot be before **Commences on**.
- If you choose **Only from these addresses**, you must add at least one IP address or subnet.
- A MAC address can be saved but is not enforced. The address is checked when the user signs in.
- Be careful when you restrict an administrator. A wrong address can lock them out.
- Allow/Deny modules cannot be given Read.
- A module can have only one override per user.
- At least one active Super Administrator must always remain. You cannot save a change that removes the last one.
- Changing a password or making a user inactive signs the user out everywhere at once.
- Users cannot be deleted on this screen. Untick **Active** to stop an account.

## Common messages and problems
| Message | What to do |
|---|---|
| Login ID needs at least 3 characters | Type a longer login ID. |
| Use letters, numbers, dots, dashes and underscores only | Remove spaces and other symbols. |
| That login ID is already in use. | Choose a different login ID. |
| Name is required | Type the name. |
| Password needs at least 8 characters | Type a longer password. |
| Use a valid date | Choose a proper date. |
| Expiry must not be before the start date | Correct the dates. |
| Enter an IP address, a subnet such as 192.168.10.0/24, or a MAC address. | Correct the address before clicking **Add**. |
| Add at least one IP address or subnet, or allow sign-in from any address | Add an address or choose **Allow sign-in from any address**. |
| ... can only be Allow or Deny | Choose **Allow** or **Deny** for that module. |
| At least one active Super Administrator is required. | Keep one Super Administrator active. |
| One of the selected roles does not exist | Refresh the page and choose the roles again. |
| User not found | Refresh the page. |
| The user could not be saved. | Read the lines below it and correct them. |

## Tips
- Prefer roles for normal access. Use overrides only for special cases, with a **Reason** and an **Until** date.
- Check the **From role** column to see why a module has a certain level.
- Use **Expires on** for temporary staff.
