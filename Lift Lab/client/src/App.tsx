import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  BarChart3,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShoppingCart,
  Users,
  X,
  type LucideIcon
} from "lucide-react";

type CellValue = string | number | boolean;
type Row = Record<string, CellValue | undefined> & { _rowNumber: number };

type PageConfig = {
  id: string;
  label: string;
  tab: string;
  icon: string;
  available: boolean;
  kind?: "dashboard" | "report" | "table";
  headerRow?: number;
  editableColumns?: string[];
  sensitiveColumns?: string[];
};

type SchemaResponse = {
  pages: PageConfig[];
  tabs: string[];
  missingTabs: string[];
  additionalTabs: string[];
};

type TableData = {
  kind: "table";
  headerRow: number;
  headers: string[];
  formulaColumns: string[];
  editableColumns: string[];
  sensitiveHeaders: string[];
  rows: Row[];
};

type DashboardMetric = { label: string; value: CellValue };
type DashboardRecord = Record<string, CellValue>;
type DashboardData = {
  kind: "dashboard";
  period: { startDate: CellValue; endDate: CellValue };
  metrics: DashboardMetric[];
  notes: { label: string; text: string }[];
  monthlyTrend: DashboardRecord[];
  productSales: DashboardRecord[];
};

type ReportData = { kind: "report"; metrics: DashboardMetric[]; monthlyTrend: DashboardRecord[] };
type InventoryProduct = { productId: string; productName: string; physicalStock: number; incomingStock: number; baselineDate: string; movements: number };
type InventoryMovement = Record<string, CellValue> & { _rowNumber: number };
type InventoryData = { products: InventoryProduct[]; ledger: InventoryMovement[] };
type SheetData = TableData | DashboardData | ReportData;

const icons: Record<string, LucideIcon> = {
  dashboard: BarChart3,
  orders: ShoppingCart,
  inventory: Boxes,
  products: Package,
  customers: Users,
  expenses: CircleDollarSign,
  purchases: ClipboardList,
  reports: Activity,
  tasks: ClipboardList,
  settings: SettingsIcon
};

async function apiRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function columnLetter(n: number) {
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function formatValue(value: CellValue | undefined, header = "") {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "number" && /%|margin/i.test(header)) return `${(value * 100).toFixed(1)}%`;
  if (typeof value === "number" && /date|month|arrival|settlement/i.test(header)) {
    const date = new Date(Date.UTC(1899, 11, 30) + value * 86_400_000);
    if (!Number.isNaN(date.getTime())) {
      return /month/i.test(header)
        ? new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(date)
        : date.toISOString().slice(0, 10);
    }
  }
  if (typeof value === "number") return new Intl.NumberFormat("en").format(value);
  return String(value);
}

function formatMetric(metric: DashboardMetric) {
  if (typeof metric.value !== "number") return formatValue(metric.value);
  if (/margin/i.test(metric.label)) return `${(metric.value * 100).toFixed(1)}%`;
  const value = new Intl.NumberFormat("en").format(metric.value);
  return /sales|revenue|cost|profit|expenses|value|balances|received|payment|average order value/i.test(metric.label) ? `${value} MMK` : value;
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("lift_token") || "");
  const [username, setUsername] = useState("admin");
  const [pages, setPages] = useState<PageConfig[]>([]);
  const [missingTabs, setMissingTabs] = useState<string[]>([]);
  const [additionalTabs, setAdditionalTabs] = useState<string[]>([]);
  const [pageId, setPageId] = useState("Dashboard");
  const [tableData, setTableData] = useState<TableData | null>(null);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [inventoryData, setInventoryData] = useState<InventoryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const currentPage = pages.find(page => page.id === pageId);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setSchemaLoading(true);
    apiRequest<SchemaResponse>("/api/schema", token)
      .then(data => {
        if (!active) return;
        setPages(data.pages);
        setMissingTabs(data.missingTabs);
        setAdditionalTabs(data.additionalTabs);
        if (!data.pages.some(page => page.id === pageId)) setPageId("Dashboard");
      })
      .catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Could not load spreadsheet configuration.");
      })
      .finally(() => {
        if (active) setSchemaLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token || !currentPage) return;
    let active = true;
    setError("");
    setQuery("");
    setTableData(null);
    setDashboardData(null);
    setReportData(null);
    setInventoryData(null);

    if (!currentPage.available) {
      setLoading(false);
      setError(`Worksheet "${currentPage.tab}" is missing from the connected Google Sheet. No tabs were created or renamed.`);
      return;
    }

    setLoading(true);
    const request = currentPage.id === "Inventory"
      ? apiRequest<InventoryData>("/api/inventory", token)
      : apiRequest<SheetData>(`/api/sheets/${encodeURIComponent(currentPage.tab)}`, token);
    request
      .then(data => {
        if (!active) return;
        if (currentPage.id === "Inventory") setInventoryData(data as InventoryData);
        else if ((data as SheetData).kind === "dashboard") setDashboardData(data as DashboardData);
        else if ((data as SheetData).kind === "report") setReportData(data as ReportData);
        else setTableData(data as TableData);
      })
      .catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Could not load spreadsheet data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token, currentPage, reloadKey]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await apiRequest<{ token?: string; username?: string }>(
        "/api/auth/login",
        "",
        {
          method: "POST",
          body: JSON.stringify({
            username: form.get("username"),
            password: form.get("password")
          })
        }
      );
      if (!result.token) throw new Error("Login response did not include a token.");
      localStorage.setItem("lift_token", result.token);
      setToken(result.token);
      setUsername(result.username || "admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    }
  }

  async function saveRecord(record: Record<string, CellValue>) {
    if (!currentPage || !tableData) return;
    const path = editing
      ? `/api/sheets/${encodeURIComponent(currentPage.tab)}/${editing._rowNumber}`
      : `/api/sheets/${encodeURIComponent(currentPage.tab)}`;
    await apiRequest(path, token, {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify({ record })
    });
    setShowAdd(false);
    setEditing(null);
    setReloadKey(value => value + 1);
  }

  function signOut() {
    localStorage.removeItem("lift_token");
    setToken("");
    setPages([]);
    setTableData(null);
    setDashboardData(null);
    setReportData(null);
    setInventoryData(null);
    setPageId("Dashboard");
    setError("");
  }

  const visibleHeaders = tableData
    ? tableData.headers.filter(header => !tableData.sensitiveHeaders.includes(header))
    : [];
  const filteredRows = useMemo(() => {
    if (!tableData || !query.trim()) return tableData?.rows || [];
    const needle = query.trim().toLowerCase();
    return tableData.rows.filter(row =>
      visibleHeaders.some(header => String(row[header] ?? "").toLowerCase().includes(needle))
    );
  }, [tableData, query, visibleHeaders]);

  if (!token) {
    return (
      <div className="login-wrap">
        <form className="login-card" onSubmit={login}>
          <div className="brand-mark">LL</div>
          <p className="eyebrow">LIFT LAB</p>
          <h1>Admin sign in</h1>
          <p className="muted">Your local business management workspace.</p>
          <label>Username<input name="username" defaultValue="admin" required /></label>
          <label>Password<input name="password" type="password" required /></label>
          {error && <p className="error">{error}</p>}
          <button className="primary full">Sign in</button>
          <small>Local access only · Keep your password private</small>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">LL</div>
          <div><b>LIFT LAB</b><small>ADMIN WORKSPACE</small></div>
          <button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X /></button>
        </div>
        <div className="nav-label">WORKSPACE</div>
        {pages.map(page => {
          const Icon = icons[page.icon] || BarChart3;
          return (
            <button
              key={page.id}
              className={`nav-item ${pageId === page.id ? "active" : ""}`}
              onClick={() => { setPageId(page.id); setMobileOpen(false); }}
              aria-current={pageId === page.id ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{page.label}</span>
              {!page.available && <span className="missing-mark" title={`Missing worksheet: ${page.tab}`}>!</span>}
            </button>
          );
        })}
        <div className="sidebar-bottom">
          <div className="admin-chip"><div className="avatar">A</div><div><b>{username}</b><small>Administrator</small></div></div>
          <button className="nav-item" onClick={signOut}><LogOut size={18} />Sign out</button>
        </div>
      </aside>
      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div><p className="eyebrow">LIFT LAB / MANAGEMENT</p><h2>{currentPage?.label || "Loading"}</h2></div>
          <div className="top-actions">
            <span className="status-dot">● Local system</span>
            <button className="icon-btn" title="Refresh" onClick={() => setReloadKey(value => value + 1)} aria-label="Refresh"><RefreshCw size={18} /></button>
          </div>
        </header>

        {(missingTabs.length > 0 || additionalTabs.length > 0) && (
          <div className="notice warning" role="status">
            {missingTabs.length > 0 && <p><b>Missing expected worksheets:</b> {missingTabs.join(", ")}. No tabs were created, deleted, or renamed.</p>}
            {additionalTabs.length > 0 && <p><b>Other existing worksheets preserved:</b> {additionalTabs.join(", ")}.</p>}
          </div>
        )}
        {error && <div className="notice error" role="alert">{error}</div>}

        {schemaLoading || loading ? <div className="empty">Loading spreadsheet…</div> :
          dashboardData ? <Dashboard data={dashboardData} pages={pages} onOpen={setPageId} /> :
            reportData ? <FinancialReport data={reportData} /> :
              inventoryData ? <InventoryManager data={inventoryData} token={token} onRefresh={() => setReloadKey(value => value + 1)} /> :
            tableData && currentPage ? (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h3>{currentPage.label} records</h3>
                    <p className="muted">{tableData.rows.length} rows · headers from spreadsheet row {tableData.headerRow}</p>
                  </div>
                  {tableData.editableColumns.length > 0 && !["Inventory", "DailyTasks"].includes(currentPage.id) && (
                    <button className="primary" onClick={() => { setEditing(null); setShowAdd(true); }}>+ Add record</button>
                  )}
                </div>
                <div className="toolbar">
                  <div className="search"><Search size={17} /><input placeholder={`Search ${currentPage.label.toLowerCase()}...`} value={query} onChange={event => setQuery(event.target.value)} /></div>
                  <button className="secondary" onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={16} />Refresh</button>
                </div>
                {filteredRows.length === 0 ? (
                  <div className="empty">No records found.</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr>
                        {visibleHeaders.map(header => (
                          <th key={header}>
                            {header}
                            {tableData.formulaColumns.includes(columnLetter(tableData.headers.indexOf(header) + 1)) && <small className="formula-label">Calculated</small>}
                          </th>
                        ))}
                        {tableData.editableColumns.length > 0 && <th>Action</th>}
                      </tr></thead>
                      <tbody>
                        {filteredRows.map(row => (
                          <tr key={row._rowNumber}>
                            {visibleHeaders.map(header => <td key={header}>{formatValue(row[header], header)}</td>)}
                            {tableData.editableColumns.length > 0 && (
                              <td><button className="text-btn" onClick={() => { setEditing(row); setShowAdd(true); }}>Edit</button></td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ) : !error ? <div className="empty">Loading spreadsheet configuration…</div> : null}

        {showAdd && tableData && currentPage && (
          <RecordModal
            title={editing ? `Edit ${currentPage.label} record` : `Add ${currentPage.label} record`}
            headers={tableData.headers.filter((_, index) =>
              tableData.editableColumns.includes(columnLetter(index + 1)) &&
              (!editing || !tableData.sensitiveHeaders.includes(tableData.headers[index]))
            )}
            initial={editing || undefined}
            onClose={() => { setShowAdd(false); setEditing(null); }}
            onSave={saveRecord}
          />
        )}
        <footer>Lift Lab Admin · Spreadsheet formulas remain read-only in the website</footer>
      </main>
    </div>
  );
}


function InventoryManager({ data, token, onRefresh }: { data: InventoryData; token: string; onRefresh: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState("INCOMING");
  const [productId, setProductId] = useState(data.products[0]?.productId || "");
  const [quantity, setQuantity] = useState("1");
  const [direction, setDirection] = useState("ADD");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busyRow, setBusyRow] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function saveMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      await apiRequest("/api/inventory/movements", token, {
        method: "POST",
        body: JSON.stringify({ type, productId, quantity: Number(quantity), direction, reference, notes })
      });
      setShowForm(false); setQuantity("1"); setReference(""); setNotes("");
      setMessage(type === "INCOMING" ? "Incoming shipment recorded. It is not included in available stock until received." : "Stock movement saved.");
      onRefresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save stock movement."); }
    finally { setSaving(false); }
  }

  async function receive(rowNumber: number) {
    setBusyRow(rowNumber); setError(""); setMessage("");
    try {
      await apiRequest(`/api/inventory/shipments/${rowNumber}/receive`, token, { method: "POST" });
      setMessage("Shipment received and added to available stock.");
      onRefresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not receive shipment."); }
    finally { setBusyRow(null); }
  }

  const pending = data.ledger.filter(row => row["Movement Type"] === "INCOMING" && row.Status !== "Received");
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div><h3>Live stock position</h3><p className="muted">Physical count baseline plus received stock and recorded movements. Historical sales are preserved.</p></div>
          <button className="primary" onClick={() => setShowForm(true)}>+ Record stock movement</button>
        </div>
        <div className="kpi-grid dashboard-metrics">
          {data.products.map(product => (
            <div className="kpi" key={product.productId}>
              <div className="kpi-top"><span>{product.productName}</span><Boxes size={18} /></div>
              <strong>{formatValue(product.physicalStock, "Stock")}</strong>
              <small className="muted">Available now · {product.incomingStock} incoming</small>
            </div>
          ))}
        </div>
        <div className="table-wrap">
          <table><thead><tr><th>Product</th><th>Available now</th><th>Incoming</th><th>Last physical count</th><th>Movements</th></tr></thead>
            <tbody>{data.products.map(p => <tr key={p.productId}><td>{p.productName}</td><td><b>{p.physicalStock}</b></td><td>{p.incomingStock}</td><td>{formatValue(p.baselineDate, "Date")}</td><td>{p.movements}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      {pending.length > 0 && <section className="panel">
        <h3>Incoming shipments</h3><p className="muted">These quantities do not count as available stock until you mark them received.</p>
        <div className="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Quantity</th><th>Reference</th><th>Action</th></tr></thead>
          <tbody>{pending.map(row => <tr key={row._rowNumber}><td>{String(row.Date || "—")}</td><td>{String(row["Product Name"] || "")}</td><td>{String(row.Quantity || 0)}</td><td>{String(row.Reference || "—")}</td><td><button className="text-btn" disabled={busyRow === row._rowNumber} onClick={() => receive(row._rowNumber)}>{busyRow === row._rowNumber ? "Receiving…" : "Mark received"}</button></td></tr>)}</tbody>
        </table></div>
      </section>}

      <section className="panel">
        <h3>Stock movement history</h3>
        <div className="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Quantity</th><th>Status</th><th>Reference</th></tr></thead>
          <tbody>{data.ledger.slice().reverse().map(row => <tr key={row._rowNumber}><td>{String(row.Date || "—")}</td><td>{String(row["Product Name"] || "")}</td><td>{String(row["Movement Type"] || "")}</td><td>{String(row.Quantity ?? "")}</td><td>{String(row.Status || "")}</td><td>{String(row.Reference || "—")}</td></tr>)}</tbody>
        </table></div>
      </section>

      {(message || error) && <div className={error ? "notice error" : "notice"} role="status">{error || message}</div>}
      {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={saveMovement}>
        <div className="modal-head"><h3>Record stock movement</h3><button type="button" className="icon-btn" onClick={() => setShowForm(false)} aria-label="Close"><X /></button></div>
        <p className="muted">Incoming quantities stay separate until you mark the shipment received.</p>
        <label>Movement type<select value={type} onChange={e => setType(e.target.value)}><option value="INCOMING">Incoming shipment</option><option value="ADJUSTMENT">Stock adjustment</option><option value="RETURN">Resalable return</option><option value="DAMAGE">Damaged stock</option></select></label>
        <label>Product<select value={productId} onChange={e => setProductId(e.target.value)}>{data.products.map(p => <option key={p.productId} value={p.productId}>{p.productName}</option>)}</select></label>
        {type === "ADJUSTMENT" && <label>Adjustment direction<select value={direction} onChange={e => setDirection(e.target.value)}><option value="ADD">Add stock</option><option value="REMOVE">Remove stock</option></select></label>}
        <label>Quantity<input type="number" min="1" step="1" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
        <label>Supplier / reference (optional)<input value={reference} onChange={e => setReference(e.target.value)} /></label>
        <label>Notes (optional)<input value={notes} onChange={e => setNotes(e.target.value)} /></label>
        {error && <p className="notice error">{error}</p>}
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button><button className="primary" disabled={saving || !productId}>{saving ? "Saving…" : "Save movement"}</button></div>
      </form></div>}
    </>
  );
}

function Dashboard({ data, pages, onOpen }: { data: DashboardData; pages: PageConfig[]; onOpen: (pageId: string) => void }) {
  const quickPages = pages.filter(page => ["Orders", "Products", "Inventory", "Expenses"].includes(page.id));
  return (
    <>
      <div className="welcome">
        <div><p className="eyebrow">WORKBOOK SUMMARY</p><h1>Business overview</h1><p className="muted">Formula-backed values from the Dashboard worksheet.</p></div>
        {(data.period.startDate || data.period.endDate) && (
          <span className="date-pill">{formatValue(data.period.startDate)} – {formatValue(data.period.endDate)}</span>
        )}
      </div>
      <div className="kpi-grid dashboard-metrics">
        {data.metrics.map(metric => (
          <div className="kpi" key={metric.label}>
            <div className="kpi-top"><span>{metric.label}</span><BarChart3 size={18} /></div>
            <strong>{formatMetric(metric)}</strong>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        {data.monthlyTrend.length > 0 && <DataTable title="Monthly trend" rows={data.monthlyTrend} />}
        <DataTable title="Top customers" rows={data.productSales} />
      </div>
      {data.notes.length > 0 && (
        <section className="panel">
          <h3>Workbook notes</h3>
          {data.notes.map(note => (
            <p key={note.label}><b>{note.label}:</b> {note.text}</p>
          ))}
        </section>
      )}
      <section className="panel quick-panel">
        <h3>Quick actions</h3>
        <div className="quick-actions">
          {quickPages.map(page => (
            <button key={page.id} className="quick-link" onClick={() => onOpen(page.id)}>{page.label}<span>→</span></button>
          ))}
        </div>
      </section>
    </>
  );
}

function FinancialReport({ data }: { data: ReportData }) {
  return (
    <>
      <div className="welcome">
        <div><p className="eyebrow">WORKBOOK SUMMARY</p><h1>Financial performance</h1><p className="muted">Figures and caveats are read from the Financial Reports worksheet.</p></div>
      </div>
      <div className="kpi-grid dashboard-metrics">
        {data.metrics.map(metric => (
          <div className="kpi" key={metric.label}>
            <div className="kpi-top"><span>{metric.label}</span><BarChart3 size={18} /></div>
            <strong>{formatMetric(metric)}</strong>
          </div>
        ))}
      </div>
      <DataTable title="Monthly performance" rows={data.monthlyTrend} />
    </>
  );
}

function DataTable({ title, rows }: { title: string; rows: DashboardRecord[] }) {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="muted">No summary rows available.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr>{headers.map(header => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => (
              <tr key={`${title}-${index}`}>{headers.map(header => <td key={header}>{formatValue(row[header], header)}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RecordModal({
  title,
  headers,
  initial,
  onClose,
  onSave
}: {
  title: string;
  headers: string[];
  initial?: Row;
  onClose: () => void;
  onSave: (record: Record<string, CellValue>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(headers.map(header => [header, initial?.[header] === undefined ? "" : String(initial[header])]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(values);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={submit}>
        <div className="modal-head"><h3>{title}</h3><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X /></button></div>
        <p className="muted">Calculated columns are excluded. Existing spreadsheet formulas and formatting are preserved.</p>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="form-grid">
          {headers.map(header => (
            <label key={header}>{header}
              <input value={values[header] ?? ""} onChange={event => setValues(current => ({ ...current, [header]: event.target.value }))} />
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="primary" disabled={saving}>{saving ? "Saving…" : "Save to Google Sheets"}</button>
        </div>
      </form>
    </div>
  );
}
