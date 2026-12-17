-- Manual page for Setup → Documents (SU-18). Written to match the app's catalog; edit it later in /admin.
INSERT OR IGNORE INTO articles (section_id, slug, code, title, summary, body, status, sort_order)
VALUES ((SELECT id FROM sections WHERE slug='setup'), 'documents', 'SU-18', 'Documents', 'SU-18 in the Setup menu.', '# Documents

**Code:** SU-18 · **Menu:** Setup

## What this screen is for
Here you keep important documents in one place. Each document can hold two kinds of files: files **made by the application** (for example an Excel sheet or PDF you downloaded from EMS) and the **client''s own original** files. You download the current document from EMS, send it to the client, and when the client''s version comes back, you upload it here against the same document.

## Before you start
- No other module needs to be completed first.
- To store an application-generated file, first download it from the screen that makes it (for example a report or an Excel export). Keep it ready on your computer.
- You need **Full** access to add, upload or delete. With **Read** access you can view and download only.

## How to use it, step by step
The list on the left (**List of documents**) shows **S.No**, **Title**, **App** (how many application files), **Client** (how many client files) and the **Updated** date.

**New document** — adds a document to the list.
1. Click **New document**.
2. Type the **Title**, for example "Affiliation Letter 2026" (up to 150 characters).
3. Type some **Notes** if you want, for example "Sent for signature" (up to 1000 characters).
4. Click **Save**. The status shows **SAVED**.

**Upload file** — stores a file. You will see this button twice, one in each section.
1. Select the document in the list.
2. Under **Application-generated documents**, click **Upload file** to store a file made by EMS. Under **Client original documents**, click **Upload file** to store the client''s original.
3. Choose the file from your computer. It is stored at once and appears in the table.

**Current** — the newest file in each section carries the **Current** tag. Older files stay in the table as earlier versions.

**Download** — saves that file on your computer with its original name. Use it on the **Current** file to send it to the client, or on an older file to check an earlier version.

**Delete (next to a file)** — removes that one file.
1. Click **Delete** in the file''s row.
2. Confirm: Delete the file "<name>"? This cannot be undone.

**Change title or notes** — select the document, edit the fields and click **Save**.

**Save** — enabled only after a change (status **EDITING**).

**Cancel** — throws away your changes to the title or notes.

**Delete (top of the screen)** — removes the whole document and all the files under it.
1. Select the document.
2. Click **Delete** at the top.
3. Confirm the question. It tells you how many files will go.

If you select another document with unsaved changes, you are asked **Discard your unsaved changes?**

## Rules and restrictions
- **Title** is mandatory, up to 150 characters.
- **Notes** can be up to 1000 characters.
- A file can be up to **10 MB**. A bigger file is refused with a message showing its size.
- An empty file cannot be stored.
- Any type of file is accepted (PDF, Word, Excel, images and so on).
- A new document must be **Saved** before you can upload files to it.
- Uploading again never replaces the old file; the new one becomes **Current** and the old one stays.
- Deleting a file or a document cannot be undone.
- Every upload, delete and change is written to the audit log with the user''s name.
- Without **Full** access, **New document**, **Upload file**, **Save**, **Cancel** and both **Delete** buttons are not shown. **Download** always works.

## Common messages and problems
| Message | What to do |
|---|---|
| Enter the document title | Type the title and save again. |
| The title can be up to 150 characters | Shorten the title. |
| That file is empty. Choose a file with content. | Check that you chose the right file. |
| "<file>" is <size>. A file can be up to 10.0 MB. | Reduce the file size, for example save the PDF at a lower quality. |
| Save the document first, then upload its files. | Click **Save** on the new document. |
| The screen is missing from my menu | Ask an administrator for access in **Setup → User Privileges**. |

## Tips
- Use one document for one letter or form. Put the EMS copy and the client''s signed copy together, so both are found in one place.
- Put the year or the date in the title so the list is easy to search by eye.
- After the client returns the signed copy, upload it under **Client original documents** the same day.
', 'published', 16);
