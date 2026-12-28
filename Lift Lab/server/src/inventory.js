import { google } from "googleapis";
import { readRows } from "./sheets.js";

const TAB = "Stock Movements";
const HEADERS = ["Date", "Product ID", "Product Name", "Movement Type", "Quantity", "Status", "Reference", "Notes"];
const INITIAL_COUNTS = [
  { match: /on|optimum nutrition/i, quantity: 3 },
  { match: /whey/i, quantity: 0 },
  { match: /wellcore/i, quantity: 0 }
];

function error(message, statusCode = 400) {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
}

async function client() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!spreadsheetId) throw error("GOOGLE_SHEETS_SPREADSHEET_ID is not configured.", 500);
  const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS || "./credentials.json",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
  });
  return { api: google.sheets({ version: "v4", auth }), spreadsheetId };
}

async function ensureLedger(api, spreadsheetId) {
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: "sheets.properties(sheetId,title)" });
  let sheet = (meta.data.sheets || []).find(item => item.properties.title === TAB);
  if (sheet) return sheet.properties.sheetId;

  const inventory = await readRows("Inventory");
  const products = inventory.rows.map(row => ({
    id: String(row["Product ID"] || ""),
    name: String(row["Product Name"] || "")
  })).filter(p => p.id && p.name);
  const orders = await readRows("Orders");
  const lastOrderRow = orders.rows.reduce((max, row) => Math.max(max, row._rowNumber), orders.headerRow);

  const created = await api.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests: [{ addSheet: { properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } } }] }
  });
  const sheetId = created.data.replies[0].addSheet.properties.sheetId;
  const today = new Date().toISOString().slice(0, 10);
  const rows = [HEADERS];
  for (const product of products) {
    const rule = INITIAL_COUNTS.find(item => item.match.test(product.name));
    rows.push([today, product.id, product.name, "OPENING_COUNT", rule?.quantity ?? 0, "ACTIVE", `Baseline order row: ${lastOrderRow}`, "Initial physical count confirmed by owner"]);
  }
  await api.spreadsheets.values.update({
    spreadsheetId,
    range: `'${TAB}'!A1:H${rows.length}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: rows }
  });
  return sheetId;
}

async function readLedger(api, spreadsheetId) {
  await ensureLedger(api, spreadsheetId);
  const result = await api.spreadsheets.values.get({
    spreadsheetId, range: `'${TAB}'!A1:H1000`, valueRenderOption: "UNFORMATTED_VALUE"
  });
  const values = result.data.values || [];
  const headers = values[0] || HEADERS;
  return values.slice(1).map((cells, index) => ({
    _rowNumber: index + 2,
    ...Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""]))
  })).filter(row => row["Product ID"]);
}

export function calculatePhysicalStock({ baselineQuantity = 0, received = 0, adjustments = 0, returns = 0, damaged = 0, soldAfterCount = 0 }) {
  return Number(baselineQuantity) + Number(received) + Number(adjustments) + Number(returns) - Number(damaged) - Number(soldAfterCount);
}

function baselineRow(ledger, productId) {
  return ledger.find(row => row["Product ID"] === productId && row["Movement Type"] === "OPENING_COUNT");
}

export async function getInventoryOverview() {
  const { api, spreadsheetId } = await client();
  const [inventory, ledger, orders] = await Promise.all([
    readRows("Inventory"),
    readLedger(api, spreadsheetId),
    readRows("Orders")
  ]);
  const products = inventory.rows.map(row => {
    const id = String(row["Product ID"] || "");
    const baseline = baselineRow(ledger, id);
    const baselineQuantity = Number(baseline?.Quantity || 0);
    const baselineOrderRow = Number(String(baseline?.Reference || "").match(/(\d+)/)?.[1] || 0);
    const movements = ledger.filter(m => m["Product ID"] === id && m["Movement Type"] !== "OPENING_COUNT");
    const received = movements.filter(m => m["Movement Type"] === "INCOMING" && m.Status === "Received")
      .reduce((sum, m) => sum + Number(m.Quantity || 0), 0);
    const adjustments = movements.filter(m => m["Movement Type"] === "ADJUSTMENT")
      .reduce((sum, m) => sum + Number(m.Quantity || 0), 0);
    const returns = movements.filter(m => m["Movement Type"] === "RETURN")
      .reduce((sum, m) => sum + Number(m.Quantity || 0), 0);
    const damaged = movements.filter(m => m["Movement Type"] === "DAMAGE")
      .reduce((sum, m) => sum + Number(m.Quantity || 0), 0);
    const soldAfterCount = orders.rows.filter(order =>
      order._rowNumber > baselineOrderRow &&
      String(order["Product ID"] || "") === id &&
      /^(confirmed|dispatched|delivered)$/i.test(String(order["Order Status"] || ""))
    ).reduce((sum, order) => sum + Number(order.Quantity || 0), 0);
    const incoming = movements.filter(m => m["Movement Type"] === "INCOMING" && m.Status !== "Received")
      .reduce((sum, m) => sum + Number(m.Quantity || 0), 0);
    return {
      productId: id,
      productName: String(row["Product Name"] || ""),
      physicalStock: calculatePhysicalStock({ baselineQuantity, received, adjustments, returns, damaged, soldAfterCount }),
      incomingStock: incoming,
      baselineDate: baseline?.Date || "",
      movements: movements.length
    };
  });
  return { products, ledger };
}

export async function addInventoryMovement(input) {
  const { api, spreadsheetId } = await client();
  await ensureLedger(api, spreadsheetId);
  const allowed = ["INCOMING", "ADJUSTMENT", "RETURN", "DAMAGE"];
  const type = String(input.type || "").toUpperCase();
  const productId = String(input.productId || "");
  const quantity = Number(input.quantity);
  if (!allowed.includes(type)) throw error("Choose an incoming shipment, adjustment, return, or damage movement.");
  if (!productId) throw error("Choose a product.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw error("Quantity must be greater than zero.");
  if (type === "ADJUSTMENT" && !["ADD", "REMOVE"].includes(String(input.direction || "").toUpperCase())) throw error("Choose whether stock is added or removed.");
  const inventory = await readRows("Inventory");
  const product = inventory.rows.find(row => String(row["Product ID"]) === productId);
  if (!product) throw error("Product not found in the Inventory worksheet.", 404);
  const signedQuantity = type === "ADJUSTMENT" && String(input.direction).toUpperCase() === "REMOVE" ? -quantity : quantity;
  const status = type === "INCOMING" ? "Pending" : "Active";
  const row = [
    new Date().toISOString().slice(0, 10), productId, String(product["Product Name"] || ""),
    type, signedQuantity, status, String(input.reference || ""), String(input.notes || "")
  ];
  const result = await api.spreadsheets.values.append({
    spreadsheetId, range: `'${TAB}'!A:H`, valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS", requestBody: { values: [row] }
  });
  return { updatedRange: result.data.updates?.updatedRange || "" };
}

export async function receiveInventoryShipment(rowNumber) {
  const { api, spreadsheetId } = await client();
  await ensureLedger(api, spreadsheetId);
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < 2) throw error("Invalid shipment row.");
  const result = await api.spreadsheets.values.get({ spreadsheetId, range: `'${TAB}'!A${row}:H${row}` });
  const cells = result.data.values?.[0];
  if (!cells || cells[3] !== "INCOMING") throw error("Incoming shipment not found.", 404);
  if (cells[5] === "Received") throw error("This shipment has already been received.");
  await api.spreadsheets.values.update({
    spreadsheetId, range: `'${TAB}'!F${row}`, valueInputOption: "USER_ENTERED",
    requestBody: { values: [["Received"]] }
  });
  return { rowNumber: row, received: true };
}
