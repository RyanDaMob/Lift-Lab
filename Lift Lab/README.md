# Lift Lab Admin (local starter)

A responsive local admin website for managing the existing Lift Lab Google Sheets workbook.

## What is included
- Responsive React + TypeScript admin interface
- Local admin login
- Express backend (Google credentials stay on the server)
- Reads Google Sheet tabs and displays rows
- Adds and edits rows in existing tabs
- Dashboard snapshot and quick navigation

## Requirements
- Node.js 20 or newer
- A Google account with access to the spreadsheet
- Google Cloud project with Google Sheets API enabled

## 1. Configure Google Sheets access
1. Open Google Cloud Console and create/select a project.
2. Enable **Google Sheets API**.
3. Create a **Service Account** and generate a JSON key.
4. Save the downloaded JSON file as `server/credentials.json`.
5. Open your Google Sheet and share it with the service account email (Editor access).
6. Copy the spreadsheet ID from its URL. It is the text between `/d/` and `/edit`.

## 2. Configure environment
Copy `server/.env.example` to `server/.env`.
Set:
- `GOOGLE_SHEETS_SPREADSHEET_ID`
- `ADMIN_PASSWORD` to a strong password
- `JWT_SECRET` to a long random secret

Keep `credentials.json` and `.env` private. Never upload them to GitHub or share them in chat.

## 3. Install and run
From this folder:

```bash
npm install
npm run dev
```

Open:
- Website: http://localhost:5173
- API health check: http://localhost:4000/api/health

Sign in using `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `server/.env`.

## 4. Important sheet requirements
The first row of each tab must contain column headers. The starter uses these tab names:
- Orders
- Products
- Inventory
- Purchases
- Customers
- Expenses
- Financial Reports

If a tab name differs, update the section list in `client/src/App.tsx`.

## Important limitations before using for real business records
- This is a starter admin app, not yet a production-hardened system.
- It does not yet implement role-based access, audit logs, automatic stock deduction, or advanced financial calculations.
- The current table displays the first seven columns to keep mobile use manageable; edit forms use all headers.
- Do not edit formula-driven rows or columns until we map your exact sheet structure.
- It does not delete rows; this is intentional to reduce accidental data loss.
- Dashboard totals are basic summaries and may need adjustment to match your exact headers/status rules.
- Use only on a trusted computer/network. Do not expose the local server to the public internet.
