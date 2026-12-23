# How to use Bug Tracking System

For a practice run, use **Demo**. For your own projects, use **Workspace**. Both run in your browser on the computer where you start the app.

## 1. Start the app

If the server is already running, open the matching link below. Otherwise, open a terminal in the folder containing `package.json`.

1. Install Node.js 22.13 or newer. Run `npm ci` once to install the project dependencies.
2. Create a private `.env` file next to `server.js`. Add one line, `MONGODB_URI=your_connection_string`, replacing the placeholder with your MongoDB Atlas connection string. See the [setup notes](README.md#run-the-app) for database access. Keep this file out of screenshots and shared copies.
3. Run one command from the table and leave the terminal open.

| Mode | Command | Open in your browser |
| --- | --- | --- |
| Workspace | `npm start` | [Create your account or sign in](http://127.0.0.1:3000/) |
| Development | `npm run dev` | [Open the same workspace](http://127.0.0.1:3000/) and refresh after editing the UI |
| Demo | `npm run demo` | [Open the sample workspace](http://127.0.0.1:3001/#demo) |

The workspace uses `bug_tracking_system`. Demo uses `bug_tracking_system_demo` on the MongoDB server named in `MONGODB_URI`. The database user needs read and write access to the database you choose. Demo adds sample records on the first run. Your edits persist when you restart.

**To stop the server**, press **Ctrl+C** in its terminal. Stop the server before switching between `npm start` and `npm run dev` because both use port 3000. If you set a custom `PORT`, use the address printed in the terminal.

## 2. Get into the workspace

**First time in your own workspace**

1. Enter your full name, email address and a password of 8 to 128 characters. Select **Create account**. This first account is the admin.
2. Select **New project**, enter a name such as *Web App* and select **Create project**.
3. Open **Team** and select **Add member**. Enter a name, email address and password, choose a role and select **Add member**. Share the sign-in details privately. The app does not email invitations.

**Trying the demo**

The demo link signs you in as Alex if you are signed out and the sample credentials are unchanged. To switch accounts, use the sign-out icon beside your name at the bottom of the sidebar.

| Sample account | Email | Demo password |
| --- | --- | --- |
| Alex Morgan, admin | `alex@example.com` | `tracker123` |
| Sarah Chen, member | `sarah@example.com` | `tracker123` |

On a phone, tap the menu in the top right to open the sidebar.

## 3. Report and update a bug

Open **All tickets** and select **New ticket**. Try this example in the demo.

| Field | Example |
| --- | --- |
| Title | Save button stays disabled after editing a profile |
| Description | Open Profile, change the display name and try to save. I expected Save to become clickable. It stayed disabled. |
| Project | Web App |
| Assignee | Sarah Chen, or **Unassigned** if nobody has picked it up |
| Status | Open |
| Priority | High |

1. Select **Create ticket** and note the generated ticket ID.
2. Sign in as Sarah if you assigned it to her. Open **My tickets** and click the title or pencil icon.
3. Change **Status** to **In progress** and select **Save changes**. Open the ticket again to change priority, move it to another project or reassign it.
4. When a fix is ready, choose **In review**. After verifying it, choose **Closed**. These are suggested steps. You can reopen a ticket by choosing **Open** again.

**Priority** indicates urgency. **Status** indicates progress. Closing a ticket keeps it searchable. Deleting it permanently removes it.

### Who gets an email?

With [EmailJS set up](README.md#assignment-emails), saving a ticket with a new assignee emails that person at the address listed under **Team**. This includes new tickets and reassignments. Changing only the status, keeping the same person or choosing **Unassigned** skips email. Demo mode never sends email.

The save notice says whether EmailJS accepted the request. **Assignment email is off** means the server needs configuration. **Email unconfirmed** means the ticket is saved and the email may have failed. Check with the assignee or ask an admin to check EmailJS history. Saving again with the same assignee won't resend the message.

## 4. Find a ticket

- Press `/` or click **Search tickets**. Enter a ticket ID such as `BUG-024`, part of the title or a word from the description.
- Combine **Project**, **Priority** and **Assignee** with a status tab. Select **Unassigned** to see work that needs an owner.
- Select a project in the sidebar to see only its tickets. **My tickets** shows tickets assigned to your signed-in account.
- On desktop, select **Updated** to reverse the order. Use the page numbers to browse more than eight matches.
- If a ticket disappears after an edit, open **All tickets**, select **Reset** if visible and search by ID. Refresh the page to see changes made by someone else.

## 5. Manage records

Both roles can view the team and projects and create or edit any ticket. Admins also have the following controls.

| Task | Where to go |
| --- | --- |
| Edit a project | **Manage projects** → pencil icon → **Save changes** |
| Change a member's role or reset a password | **Team** → pencil icon → **Save changes**. Leave the password blank to keep the existing one. |
| Delete a ticket, member or project | Open its editor, select **Delete**, check the name or title, then confirm. |

Deleting a member leaves their tickets unassigned. Move or delete all tickets in a project before deleting that project. Closed tickets count too. You cannot delete your own account or remove your own admin role.

## If something goes wrong

| Symptom | What to check |
| --- | --- |
| The browser cannot open the page | Start the server and use the exact URL printed in the terminal. |
| MongoDB setup fails | Check the private connection string, database user's permissions and Atlas IP access list. Restart after changing `.env`. |
| You see **New project** instead of **New ticket** | An admin needs to create the first project. |
| You cannot find the demo tickets | Check that you started `npm run demo` and opened the demo address. |
| You are asked to sign in again | Sessions last up to eight hours. Signing out ends that account's other sessions too. |
