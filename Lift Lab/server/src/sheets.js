import { google } from "googleapis";
import { getTabConfig, spreadsheetConfig } from "./spreadsheet-config.js";

const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function getSheetsClient() {
  if (!spreadsheetId) {
    throw httpError("GOOGLE_SHEETS_SPREADSHEET_ID is not configured.", 500);
  }
  const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS || "./credentials.json",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
  });
  return google.sheets({ version: "v4", auth });
}

function safeSheetName(name) {
  return `'${String(name).replace(/'/g, "''")}'`;
}

export function columnLetter(n) {
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "A";
}

function columnIndex(column) {
  let n = 0;
  for (const char of column) n = n * 26 + char.charCodeAt(0) - 64;
  return n - 1;
}

function hasValue(value) {
  return value !== undefined && value !== null && value !== "";
}

function toHeaders(values) {
  const headers = values.map((value, index) => String(value || `Column ${index + 1}`).trim());
  if (new Set(headers).size !== headers.length) {
    throw httpError("The configured header row contains duplicate column names.", 422);
  }
  return headers;
}

async function getActualTabs(sheets) {
  const result = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(title,sheetId)"
  });
  return (result.data.sheets || []).map(sheet => ({
    title: sheet.properties.title,
    sheetId: sheet.properties.sheetId
  }));
}

export async function listTabs() {
  const sheets = await getSheetsClient();
  return getActualTabs(sheets);
}

export async function getSpreadsheetStatus() {
  const tabs = await listTabs();
  const actualNames = new Set(tabs.map(tab => tab.title));
  const expectedNames = Object.keys(spreadsheetConfig.tabs);
  return {
    tabs,
    missingTabs: expectedNames.filter(name => !actualNames.has(name)),
    additionalTabs: tabs.map(tab => tab.title).filter(name => !expectedNames.includes(name) && !["Calc_Data", "Stock Movements"].includes(name))
  };
}

async function ensureTabExists(sheets, tab) {
  const tabs = await getActualTabs(sheets);
  if (!tabs.some(sheet => sheet.title === tab)) {
    throw httpError(`Worksheet "${tab}" is missing from the connected Google Sheet. No tabs were changed.`, 404);
  }
}

async function readDashboard(sheets, config) {
  const ranges = [
    ...config.ranges.map(range => `${safeSheetName("Dashboard")}!${range}`),
    `${safeSheetName("Customers")}!B4:G200`
  ];
  const result = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
    valueRenderOption: "UNFORMATTED_VALUE"
  });
  const [kpiRange = [], noteRange = [], _dashboardCustomerSnapshot = [], customerDirectory = []] =
    (result.data.valueRanges || []).map(range => range.values || []);

  const metrics = [];
  for (const row of kpiRange) {
    for (const offset of [0, 2, 4]) {
      if (hasValue(row[offset])) metrics.push({ label: String(row[offset]), value: row[offset + 1] ?? "" });
    }
  }
  const notes = noteRange
    .filter(row => hasValue(row[0]))
    .map(row => ({ label: String(row[0]), text: String(row[1] ?? "") }));

  const toRecords = values => {
    if (values.length < 2) return [];
    const header = values[0];
    const activeColumns = header.map((value, index) => ({ value, index }))
      .filter(item => hasValue(item.value));
    return values.slice(1)
      .filter(row => activeColumns.some(item => hasValue(row[item.index])))
      .map(row => Object.fromEntries(activeColumns.map(item => [String(item.value), row[item.index] ?? ""])));
  };

  const topCustomers = customerDirectory
    .filter(row => hasValue(row[0]))
    .map(row => ({
      name: String(row[0]),
      orders: Number(row[3] || 0),
      units: Number(row[5] || 0),
      spend: Number(row[4] || 0)
    }))
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 8)
    .map(customer => ({
      "Customer Name": customer.name,
      Orders: customer.orders,
      Units: customer.units,
      "Total Spend (MMK)": customer.spend
    }));

  return {
    kind: "dashboard",
    period: { startDate: "", endDate: "" },
    metrics,
    notes,
    monthlyTrend: [],
    productSales: topCustomers
  };
}

async function readFinancialReport(sheets, config) {
  const ranges = config.ranges.map(range => `${safeSheetName("Financial Reports")}!${range}`);
  const result = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
    valueRenderOption: "UNFORMATTED_VALUE"
  });
  const [kpiRange = [], monthlyRange = []] =
    (result.data.valueRanges || []).map(range => range.values || []);
  const metrics = kpiRange.slice(1)
    .filter(row => hasValue(row[0]))
    .map(row => ({ label: String(row[0]), value: row[1] ?? "" }));
  const headers = monthlyRange[0] || [];
  const monthlyTrend = monthlyRange.slice(1)
    .filter(row => row.some(hasValue))
    .map(row => Object.fromEntries(headers.map((header, index) => [String(header || `Column ${index + 1}`), row[index] ?? ""])));
  return { kind: "report", metrics, monthlyTrend };
}

export async function readRows(tab) {
  const config = getTabConfig(tab);
  if (!config) throw httpError(`Worksheet "${tab}" is not configured for this application.`, 404);

  const sheets = await getSheetsClient();
  await ensureTabExists(sheets, tab);

  if (config.kind === "dashboard") return readDashboard(sheets, config);
  if (config.kind === "report") return readFinancialReport(sheets, config);

  const startColumn = config.startColumn || "A";
  const startColumnIndex = columnIndex(startColumn);
  const result = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${safeSheetName(tab)}!${startColumn}${config.headerRow}:ZZ`,
    valueRenderOption: "UNFORMATTED_VALUE"
  });
  const values = result.data.values || [];
  if (!values.length) {
    throw httpError(`Worksheet "${tab}" does not contain its configured header row ${config.headerRow}.`, 422);
  }

  const headers = toHeaders(values[0]);
  const sensitiveColumns = new Set(config.sensitiveColumns);
  const presenceIndexes = config.presenceColumns.map(column => columnIndex(column) - startColumnIndex);
  const rows = values.slice(1).map((cells, index) => {
    const record = { _rowNumber: config.headerRow + index + 1 };
    const present = presenceIndexes.some(i => i >= 0 && hasValue(cells[i]));
    if (!present) return null;
    headers.forEach((header, i) => {
      const absoluteColumn = columnLetter(startColumnIndex + i + 1);
      if (!sensitiveColumns.has(absoluteColumn)) record[header] = cells[i] ?? "";
    });
    return record;
  }).filter(Boolean);

  return {
    kind: "table",
    headerRow: config.headerRow,
    headers,
    formulaColumns: config.formulaColumns.map(column => columnLetter(columnIndex(column) - startColumnIndex + 1)),
    editableColumns: config.editableColumns.map(column => columnLetter(columnIndex(column) - startColumnIndex + 1)),
    sensitiveHeaders: headers.filter((_, index) => sensitiveColumns.has(columnLetter(index + 1))),
    rows
  };
}

export function getWritableFields(tab, headers, record) {
  const config = getTabConfig(tab);
  if (!config) throw httpError(`Worksheet "${tab}" is not configured for this application.`, 404);
  if (!config.editableColumns?.length) {
    throw httpError(`Worksheet "${tab}" is read-only in this application.`, 403);
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw httpError("Expected a record object.", 400);
  }

  const entries = Object.entries(record);
  if (!entries.length) throw httpError("Provide at least one editable field.", 400);

  const startColumnIndex = columnIndex(config.startColumn || "A");
  return entries.map(([header, value]) => {
    const index = headers.indexOf(header);
    if (index < 0) throw httpError(`Unknown column "${header}" for worksheet "${tab}".`, 400);
    const column = columnLetter(startColumnIndex + index + 1);
    if (config.formulaColumns.includes(column)) {
      throw httpError(`Formula-driven column "${header}" is read-only.`, 400);
    }
    if (!config.editableColumns.includes(column)) {
      throw httpError(`Column "${header}" is not editable.`, 400);
    }
    if (value !== null && typeof value === "object") {
      throw httpError(`Column "${header}" must contain a scalar value.`, 400);
    }
    return { column, value: value ?? "" };
  });
}

async function writeFields(sheets, tab, rowNumber, fields) {
  const data = fields.map(({ column, value }) => ({
    range: `${safeSheetName(tab)}!${column}${rowNumber}`,
    values: [[value]]
  }));
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data
    }
  });
}

export async function appendRow(tab, record) {
  const config = getTabConfig(tab);
  if (!config) throw httpError(`Worksheet "${tab}" is not configured for this application.`, 404);

  const sheet = await readRows(tab);
  if (sheet.kind !== "table") throw httpError(`Worksheet "${tab}" cannot accept records.`, 403);
  const fields = getWritableFields(tab, sheet.headers, record);
  const lastUsedRow = sheet.rows.reduce((last, row) => Math.max(last, row._rowNumber), config.headerRow);
  const rowNumber = lastUsedRow + 1;
  if (rowNumber > config.endRow) {
    throw httpError(`Worksheet "${tab}" has no preformatted input rows remaining through row ${config.endRow}; no data was written.`, 409);
  }

  const sheets = await getSheetsClient();
  await writeFields(sheets, tab, rowNumber, fields);
  return { rowNumber };
}

export async function updateRow(tab, rowNumber, record) {
  const config = getTabConfig(tab);
  if (!config) throw httpError(`Worksheet "${tab}" is not configured for this application.`, 404);
  if (!Number.isInteger(rowNumber) || rowNumber <= config.headerRow) {
    throw httpError(`Row number must be greater than header row ${config.headerRow}.`, 400);
  }

  const sheet = await readRows(tab);
  if (sheet.kind !== "table") throw httpError(`Worksheet "${tab}" cannot be edited.`, 403);
  const fields = getWritableFields(tab, sheet.headers, record);
  if (!sheet.rows.some(row => row._rowNumber === rowNumber)) {
    throw httpError(`No record exists at spreadsheet row ${rowNumber}.`, 404);
  }

  const sheets = await getSheetsClient();
  await writeFields(sheets, tab, rowNumber, fields);
  return { rowNumber };
}
