APAC Scrims | Windows local edition

Start the board
Run Start.cmd with Node.js 24 installed. Open http://127.0.0.1:3867/ and keep the server window open. Press Ctrl+C in that window to stop. If a server is already running, the launcher opens it. Data lives in apac.sqlite. Back up the file with the server stopped.

First visit
The sample board opens as Gravity FC. Use the account menu to switch fictional captains, sign in or create a local account. Demo activity is shared between demo captains and stored separately from registered teams. Sessions expire after 12 hours or a server restart. If signed out, choose Explore demo or sign in again.

Set up a local administrator
Register the intended owner in the browser. Stop the server and run this command in the project folder, replacing Captain with the exact registered username.

    node server.js --grant-admin "Captain"

Start the server again and sign in. Existing admins retain their permissions. The owner may submit a roster and review it under Admin. Check regional eligibility manually. S, A, B, C and D correspond to top 4, 8, 16, 32 and 64. U is unseeded.

Bookings
Eligible only hides matches outside your tier and slots that conflict with bookings. Requests do not reserve a slot. Host acceptance closes competing requests. Schedule offers a calendar file for each upcoming booking. Calendar files are snapshots. Remove cancelled matches from your calendar manually.

Offline version
APAC-Scrims.html runs separately in Chrome or Edge. Keep it in one location. Browser storage is readable and editable by anyone using the profile. Use fictional credentials. The first offline account has admin access. Offline records never sync with the server.

Development
Edit app.js, theme.css, art.svg and index.html. page.js assembles the page. Run node build.js to regenerate APAC-Scrims.html after changes. Run node test.js for in-memory checks. Run node browser-test.cjs with Playwright on the Node module path and Chrome installed in Program Files for an isolated browser test on port 3988.

Keep this development server on localhost. Public hosting, HTTPS, external identity verification, notifications and managed backups are outside this local edition.

Administration
Open http://127.0.0.1:3867/#admin or select Admin in the navigation. A fresh profile opens the demo. For the registered site, use the account menu to sign in with the existing administrator account. Check the workspace label before changing anything.

Overview links to applications, teams, accounts, listings, requests and bookings. Search records by name and filter by status. Admins can grant or remove admin access for other accounts. Remove admin access before suspending a captain. Suspension cancels active matches and requests. Restoring access leaves cancellations in place. Captains retain responsibility for accepting requests. Settings controls the announcement and pauses new activity. Activity shows the latest 500 admin changes in that workspace.

The panel lives in admin.js, loaded before app.js by page.js. Authorization and validation run in server.js. Run node build.js after edits to refresh the standalone file.
