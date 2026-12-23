# Bug Tracking System

A small team can use this app to report bugs, assign them to people and track them through review. React handles the screens. One Express server serves the app and the REST API. MongoDB Atlas stores the data.

## Run the app

Use Node.js 22.13 or newer and npm. Run the commands from the folder containing `package.json`.

1. Follow the [Atlas connection guide](https://www.mongodb.com/docs/atlas/driver-connection/) to allow your IP address and copy the Node.js connection string. Give the database user read and write access to `bug_tracking_system`.
2. Create a private file named `.env` next to `server.js`. Put your actual connection string after `MONGODB_URI=`. Keep this file out of Git and any copy you share.
3. Run the following commands.

```sh
npm ci
npm start
```

Open [Bug Tracking System](http://127.0.0.1:3000/). The first person to set up the workspace becomes its admin. Create a project, add a member under **Team**, then create a ticket.

For development, run `npm run dev` and refresh the browser to pick up React and CSS changes. With `npm start`, Express compiles React once at startup. Restart the server after editing `server.js`, `database.js` or `.env`.

Choose one command at a time. Both serve the frontend and API on port 3000. Press Ctrl+C to stop the server before switching commands. Set `PORT` in `.env` to change the port.

## Deploy the frontend on Cloudflare Workers

The Worker serves the static React build and forwards `/api` requests to the Express server. Deploy the API separately to a Node.js host; it requires MongoDB Atlas and cannot run as a static Cloudflare deployment.

1. Deploy this app's API to a Node.js 22.13+ host. Configure `MONGODB_URI` and a private, persistent `JWT_SECRET`. Set `HOST=0.0.0.0` so the host can receive requests, and make its HTTPS origin reachable.
2. Set the Worker variable `API_ORIGIN` in Cloudflare to the API's HTTPS origin (for example, `https://bugs-api.example.com`, without a path). Configure it for both production and preview environments if you use previews.
3. Configure the Cloudflare Workers build command as `npm run build` and the deploy command as `npx wrangler deploy`. The Wrangler config publishes `public/` and routes `/api` to the API origin.

To build locally, run `npm ci` and `npm run build`. The `public/` folder contains the HTML, JavaScript, CSS and font assets.

## Deploy the full app on Vercel

Vercel runs the Express app as a function and serves the frontend assets from `public/`. Import the repository in Vercel, keep the root directory at the project root, and set `MONGODB_URI`, `JWT_SECRET` and `HOST=0.0.0.0` as environment variables. `vercel.json` runs `npm run build` before deployment. In MongoDB Atlas, allow connections from Vercel's outbound IP addresses; those addresses are static only when the Vercel project has Static IPs enabled.

## Assignment emails

Express uses the [EmailJS REST API](https://www.emailjs.com/docs/rest-api/send/) to notify a ticket's new assignee. This works when you create an assigned ticket, assign a previously unassigned ticket or change the assignee. Demo mode always skips email.

1. In the [EmailJS dashboard](https://dashboard.emailjs.com/), connect a sending account under **Email Services**. Copy its service ID.
2. Under **Email Templates**, create a template. Set **To Email** to `{{to_email}}` so each message goes to the assigned member. Set the subject to `Bug Tracking System | {{ticket_id}} assigned to you`. Save the template and copy its ID. Use this message body.

   ```text
   Hi {{to_name}},

   {{assigned_by}} assigned {{ticket_id}} to you in {{project_name}}.
   {{ticket_title}}

   Priority: {{priority}}
   Status: {{status}}

   Open Bug Tracking System and select My tickets to view the details.
   ```

3. In **Account → Security**, select **Server-side** or **Hybrid** for [Node.js access](https://www.emailjs.com/docs/examples/nodejs/). Check whether your setting requires a private key.
4. Fill in these fields alongside `MONGODB_URI` in the server's private `.env` file. Leave the private key blank if your setting allows it. Keep these values out of React and Git.

   ```dotenv
   EMAILJS_SERVICE_ID=
   EMAILJS_TEMPLATE_ID=
   EMAILJS_PUBLIC_KEY=
   EMAILJS_PRIVATE_KEY=
   ```

5. Restart with `npm run dev` or `npm start`. To test, create a ticket assigned to an account whose inbox you control. Check the save notice, EmailJS history and that inbox. Edit only the status and check that no second email appears.

The server compares the old and new assignee IDs inside the MongoDB transaction. It contacts EmailJS once after the transaction commits. If the provider rejects the request or takes longer than five seconds, the ticket stays saved. Check the server terminal and EmailJS history before contacting the assignee yourself.

## Practice a demo

Run `npm run demo` to use the separate `bug_tracking_system_demo` database on the server specified by `MONGODB_URI`. This requires read and write access to that database. Use sample data only. The demo creates five users, four projects and 24 tickets on its first run.

1. Open the [demo workspace](http://127.0.0.1:3001/#demo) as Alex, the admin. Search for `Safari`, then reset the search.
2. Create a high-priority ticket in Web App and assign it to Sarah Chen.
3. Sign out and sign in as `sarah@example.com`. All sample accounts use `tracker123`. The sample admin is `alex@example.com`.
4. Open **My tickets**, click the new ticket, change its status to **In progress** and save. Point out that members can edit tickets, while only admins can delete them.

## How to explain it

> When I submit a ticket, React sends the form as JSON to Express. Express checks my login, validates the fields and confirms that the project and assignee exist. MongoDB stores the ticket with their IDs. React then reloads the lists and updates the screen. Search and filters work on that shared data, so typing in the search box doesn't send another request.

| File | What to show |
| --- | --- |
| `App.js` | React Context shares the signed-in user, projects, team and tickets. The ticket list keeps its search, filters and pagination in local state. |
| `forms.js` | The login screen and a shared dialog for creating, editing and deleting records. |
| `styles.css` | Table layout, status colors and the phone layout. |
| `server.js` | Express routes, JWT authentication, role checks, validation, database operations and EmailJS assignment emails. |
| `database.js` | MongoDB connection, indexes, password hashing, numeric ID counters and demo data. |

## API and data rules

For each of `/api/tickets`, `/api/projects` and `/api/users`, use `GET` to list records and `POST` to create one. Append an ID to read, replace or delete a single record with `GET`, `PUT` or `DELETE`. Send JSON for writes. For example, `PUT /api/tickets/24` accepts the complete ticket form.

- `POST /api/setup` creates the first admin. `POST /api/login` signs in, `GET /api/session` checks the session and `POST /api/logout` signs out.
- The server hashes passwords with scrypt and stores an eight-hour JWT in an HTTP-only cookie. Signing out invalidates that user's sessions. By default, restarting the server also ends sessions. A private, random `JWT_SECRET` in `.env` keeps the signing key stable across restarts.
- Members can read all three lists and create or edit tickets. Admins also manage projects and accounts and can delete tickets.
- A ticket references one project and optionally one user. Deleting a user unassigns their tickets within the same transaction. Projects with tickets must be emptied before deletion.
- The server uses MongoDB transactions. For local development, use a replica set. The app loads all tickets into React, which keeps this small workspace simple. A larger deployment could move filtering and pagination into MongoDB queries.

#### p.s i have generated this readme based on the commit history for better flow understanding
