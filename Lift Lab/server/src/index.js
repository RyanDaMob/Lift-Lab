import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import { getPages } from "./spreadsheet-config.js";
import { appendRow, getSpreadsheetStatus, listTabs, readRows, updateRow } from "./sheets.js";
import { addInventoryMovement, getInventoryOverview, receiveInventoryShipment } from "./inventory.js";

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

function requireAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    if (!token) throw new Error("Missing token");
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Please sign in again." });
  }
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Incorrect username or password." });
  }
  const token = jwt.sign({ username }, process.env.JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, username });
});

app.use("/api", requireAuth);

app.get("/api/schema", async (_req, res) => {
  try {
    const status = await getSpreadsheetStatus();
    const actualTabs = new Set(status.tabs.map(tab => tab.title));
    res.json({
      pages: getPages().map(page => ({
        ...page,
        available: actualTabs.has(page.tab)
      })),
      tabs: status.tabs.map(tab => tab.title),
      missingTabs: status.missingTabs,
      additionalTabs: status.additionalTabs
    });
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.get("/api/inventory", async (_req, res) => {
  try {
    res.json(await getInventoryOverview());
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.post("/api/inventory/movements", async (req, res) => {
  try {
    res.status(201).json({ ok: true, ...await addInventoryMovement(req.body || {}) });
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.post("/api/inventory/shipments/:rowNumber/receive", async (req, res) => {
  try {
    res.json({ ok: true, ...await receiveInventoryShipment(req.params.rowNumber) });
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.get("/api/tabs", async (_req, res) => {
  try {
    res.json(await listTabs());
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.get("/api/sheets/:tab", async (req, res) => {
  try {
    res.json(await readRows(req.params.tab));
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.post("/api/sheets/:tab", async (req, res) => {
  try {
    const { record } = req.body || {};
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return res.status(400).json({ error: "Expected a record object." });
    }
    const result = await appendRow(req.params.tab, record);
    res.status(201).json({ ok: true, ...result });
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

app.put("/api/sheets/:tab/:rowNumber", async (req, res) => {
  try {
    const { record } = req.body || {};
    const rowNumber = Number(req.params.rowNumber);
    if (!record || typeof record !== "object" || Array.isArray(record) || !Number.isInteger(rowNumber)) {
      return res.status(400).json({ error: "Invalid row update." });
    }
    const result = await updateRow(req.params.tab, rowNumber, record);
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: e.message });
  }
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Lift Lab API running at http://localhost:${port}`));
