# Lift Lab Admin

Responsive local admin website designed to match the worksheet structure in `Lift Lab Sale.xlsx`.

## Stack
- React + TypeScript + Vite frontend
- Node.js + Express backend
- Google Sheets API as the live database
- Local administrator sign-in

## Workbook layout supported
The application expects a Google Sheets version of the workbook with these tabs and layouts:

| Tab | Layout |
|---|---|
| Dashboard | Custom KPI cards and top-customer summary |
| Orders | Headers on row 3; records begin row 4 |
| Products | Headers on row 5, columns B:Q; records begin row 6 |
| Inventory | Headers on row 3; calculated stock values remain formula-driven |
| Purchases | Headers on row 3 |
| Customers | Headers on row 3; name, phone and address are editable; IDs and lifetime metrics are formula-driven |
| Expenses | Headers on row 3 |
| Financial Reports | KPI section at A3:B18 and monthly performance at A21:G33 |
| Daily Tasks | Headers on row 3; task status is editable |
| Lists | Headers on row 2; reference values are read-only |

The hidden `Calc_Data` tab is used by workbook formulas and is not shown as an admin page. The website does not expect a Delivery or Instructions tab.

## Google Sheets setup
1. Open Google Cloud Console and create/select a project.
2. Enable **Google Sheets API**.
3. Create a Service Account and generate a JSON key.
4. Save the JSON key privately as `server/credentials.json`.
5. Open the Google Sheets copy of the workbook and share it with the service-account email as **Editor**.
6. Copy the spreadsheet ID from the URL (the text between `/d/` and `/edit`).

**Important:** `Lift Lab Sale.xlsx` is an Excel workbook. The website connects to Google Sheets, not directly to an XLSX file. Import/copy the workbook into Google Sheets first, check that its formulas converted correctly, and then connect that Google Sheet. Do not point the app at an older sheet with a different layout.

## Environment
Copy `server/.env.example` to `server/.env`, then set:
- `GOOGLE_SHEETS_SPREADSHEET_ID`
- `GOOGLE_APPLICATION_CREDENTIALS=./credentials.json` (or the private path to your key)
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD` to a strong unique password
- `JWT_SECRET` to a long random secret
- `CLIENT_ORIGIN=http://localhost:5173`

Never commit `.env`, service-account JSON, or business workbooks. The workbook contains customer contact information.

## Run locally
Use Node.js 20 or newer. From this folder:

```bash
npm install
npm run dev
```

- Website: http://localhost:5173
- API health check: http://localhost:4000/api/health

## Data safety and limitations
- The website reads and writes only configured editable columns in the connected Google Sheet.
- Formula-driven columns are read-only in the website; formulas remain the source of truth for calculations.
- Customer and order contact fields are visible to the signed-in local administrator. Keep the app on a trusted computer/network and do not expose it publicly.
- Dashboard and financial report KPIs continue to use workbook formulas. The website Inventory page uses the separate Stock Movements ledger for the current physical count; the workbook's original Inventory formulas and history are left untouched.
- Customer formulas exported from Google Sheets may not behave correctly in Excel. Confirm the customer summary in Google Sheets itself before relying on it.
- No rows are deleted by the website, reducing accidental data loss.
- This is a local starter app, not a production-hardened public service.


## Inventory management

The Inventory page uses a separate `Stock Movements` ledger in the connected Google Sheet. On its first load, the server creates this tab and records the owner-confirmed physical starting count (ON Creatine: 3; Whey Protein: 0; Wellcore Creatine: 0), together with the last existing Orders row as the baseline. This avoids replaying old sales against today's physical count and leaves the original Inventory formulas and historical orders untouched.

- Incoming shipments are recorded as Pending and do not increase available stock.
- Marking a shipment Received adds its quantity to available stock.
- Adjustments, resalable returns, and damaged quantities are recorded as separate movements.
- Confirmed, Dispatched, and Delivered orders entered after the baseline are deducted from the physical count.
- The ledger is an internal worksheet and is excluded from the unexpected-tabs warning.

The initial physical count is a baseline, not a claim about historical units sold. Do not sort or insert rows into Orders outside the website; the baseline tracks the last existing order row so that only new order rows are deducted.
