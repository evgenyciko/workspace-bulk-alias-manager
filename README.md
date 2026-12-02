# Google Workspace Bulk Alias Manager

Add or remove email aliases for many Google Workspace users at once, from a simple CSV file.
Built with Node.js and the Google Admin SDK Directory API.

## Features

- Add or remove aliases in bulk (`add` / `remove` per row)
- Dry run by default: shows what would change before touching anything
- Validates every row and skips bad data instead of stopping
- Saves a CSV report of every change (`ok`, `failed`, `skipped`)
- Small delay between calls to stay inside Google API quotas
- Uses a service account with domain-wide delegation, so no admin password is shared

## CSV format

```csv
user,alias,action
anna@example.com,sales@example.com,add
carla@example.com,old-team@example.com,remove
```

## Setup

1. In Google Cloud, create a project, enable the Admin SDK API, and create a service account with a JSON key.
2. In the Google Workspace Admin console, go to Security > API controls > Domain-wide delegation and add the service account client ID with this scope:
   `https://www.googleapis.com/auth/admin.directory.user.alias`
3. Save the key as `service-account.json` in this folder (it is ignored by git).
4. Install and run:

```bash
npm install
node index.js aliases.csv                    # dry run
ADMIN_EMAIL=admin@yourdomain.com node index.js aliases.csv --apply
```

On Windows PowerShell:

```powershell
$env:ADMIN_EMAIL="admin@yourdomain.com"; node index.js aliases.csv --apply
```

## Example output

```
5 rows read from aliases.csv
Mode: APPLY (changes will be made)

Done: 4 ok, 0 failed, 1 skipped
Report saved: report-1733112345678.csv
```

## Safety notes

- Remove the domain-wide delegation entry when the job is finished.
- Never commit the service account key.
- This tool only manages aliases of existing users in your own domain.

## Need this done for your domain?

I build and run Google Workspace admin automations (aliases, domains, users from CSV, signatures, reports).
Contact me on Fiverr.

License: MIT
