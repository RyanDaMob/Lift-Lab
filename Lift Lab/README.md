# Lift Lab Admin

A local, responsive admin website for managing Lift Lab through the existing Google Sheets workbook. The Google Sheet is the live data source; the local XLSX workbook is the reference for the intended layout.

## Included
- React + TypeScript + Vite frontend
- Express API with local admin sign-in
- Google Sheets read, append, and controlled cell updates
- Workbook-backed Dashboard summary
- Configured pages for Orders, Products, Inventory, Customers, Expenses, Purchases, Delivery, Financial Reports, Instructions, and Lists
- Formula columns are read-only in the API

## Requirements
- Node.js 20 or newer
- Google account with access to the target spreadsheet
- Google Cloud project with Google Sheets API enabled

## 1. Google Sheets access
1. Enable **Google Sheets API** in Google Cloud Console.
2. Create a service account and download its JSON key.
3. Put the key in this folder as `server/credentials.json` (or set `GOOGLE_APPLICATION_CREDENTIALS` to its path).
4. Share the target Google Sheet with the service-account email as an Editor.
5. Copy the spreadsheet ID from the Google Sheet URL: the value between `/d/` and `/edit`.

Never commit the service-account JSON key or share it in chat.

## 2. Environment configuration
From the `Lift Lab` project folder, copy the example file:

```bash
cp server/.env.example server/.env
```

Edit `server/.env` locally and set:
- `GOOGLE_SHEETS_SPREADSHEET_ID` to the target Google Sheet ID
- `ADMIN_USERNAME` and a strong `ADMIN_PASSWORD`
- `JWT_SECRET` to a long, random, unique secret
- `GOOGLE_APPLICATION_CREDENTIALS` if your key is not at `server/credentials.json`

Keep `server/.env` and the service-account JSON private. They are excluded by Git ignore rules.

## 3. Install and run
Run these commands from the `Lift Lab` folder:

```bash
npm install
npm run dev
```

The Vite development server runs on port 5173 and proxies `/api` requests to the Express API on port 4000.

- Website: http://localhost:5173
- API health check: http://localhost:4000/api/health

Sign in with the `ADMIN_USERNAME` and `ADMIN_PASSWORD` values from `server/.env`.

## 4. Workbook layout expected by the current code
The code does **not** assume that headers are in row 1:
- Most data worksheets use headers in **row 4**, with records beginning in row 5.
- **Financial Reports** uses headers in **row 7**, with report rows beginning in row 8.
- **Dashboard** is a formula-backed summary layout and is read from configured cell ranges rather than as a normal table.
- The configured write ranges currently stop at row 504 for data tabs and row 19 for Financial Reports.

The app is configured for these worksheet names:
- Dashboard
- Orders
- Inventory
- Products
- Customers
- Expenses
- Purchases
- Delivery
- Financial Reports
- Instructions
- Lists

The API reports missing expected tabs and extra existing tabs without creating, deleting, renaming, or repurposing worksheets. Keep any additional tabs (for example, `Daily Tasks` or `Calc_Data`) until their purpose is confirmed.

**Important:** the local XLSX workbook and connected Google Sheet have previously shown different tab lists. Before changing workbook data or relying on a column mapping, compare the live Google Sheet headers and formulas with the intended XLSX structure.

## 5. Data safety and current limitations
- The API only permits configured editable columns; formula-driven columns are rejected.
- The app does not delete spreadsheet rows.
- Inventory quantities are calculated by the workbook formulas. Do not add a second stock deduction in the website.
- The app is an early local admin tool, not a production-hardened public service. It does not yet provide audit logs, role management, or full business validation.
- Keep the backend private and use the app only on a trusted computer/network. Do not expose the local API or development server to the public internet.
