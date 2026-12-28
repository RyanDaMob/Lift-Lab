const reportFormulaColumns = [];

export const spreadsheetConfig = {
  pages: [
    { id: "Dashboard", label: "Dashboard", tab: "Dashboard", icon: "dashboard" },
    { id: "Orders", label: "Orders", tab: "Orders", icon: "orders" },
    { id: "Products", label: "Products", tab: "Products", icon: "products" },
    { id: "Inventory", label: "Inventory", tab: "Inventory", icon: "inventory" },
    { id: "Purchases", label: "Purchases", tab: "Purchases", icon: "purchases" },
    { id: "Customers", label: "Customers", tab: "Customers", icon: "customers" },
    { id: "Expenses", label: "Expenses", tab: "Expenses", icon: "expenses" },
    { id: "Reports", label: "Financial Reports", tab: "Financial Reports", icon: "reports" },
    { id: "DailyTasks", label: "Daily Tasks", tab: "Daily Tasks", icon: "tasks" },
    { id: "Settings", label: "Lists", tab: "Lists", icon: "settings" }
  ],
  tabs: {
    Dashboard: {
      kind: "dashboard",
      ranges: ["A3:F9", "A11:B13", "I23:N30"]
    },
    Orders: {
      headerRow: 3, startColumn: "A", endRow: 500,
      formulaColumns: ["G", "K", "O", "P", "Q", "S", "T", "U"],
      editableColumns: ["A", "B", "C", "D", "E", "F", "H", "I", "J", "L", "M", "N", "R", "V"],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "C", "F"]
    },
    Products: {
      headerRow: 5, startColumn: "B", endRow: 50,
      formulaColumns: ["L", "M", "N", "O"],
      editableColumns: ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "P", "Q"],
      sensitiveColumns: [],
      presenceColumns: ["B", "C"]
    },
    Inventory: {
      headerRow: 3, startColumn: "A", endRow: 6,
      formulaColumns: ["B", "D", "E", "F", "G", "H", "I", "J"],
      editableColumns: ["C"],
      sensitiveColumns: [],
      presenceColumns: ["A"]
    },
    Purchases: {
      headerRow: 3, startColumn: "A", endRow: 500,
      formulaColumns: ["A", "E", "H"],
      editableColumns: ["B", "C", "D", "F", "G", "I", "J"],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "D"]
    },
    Customers: {
      headerRow: 3, startColumn: "A", endRow: 500,
      formulaColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "I"],
      editableColumns: [],
      sensitiveColumns: [],
      presenceColumns: ["B"]
    },
    Expenses: {
      headerRow: 3, startColumn: "A", endRow: 500,
      formulaColumns: ["A"],
      editableColumns: ["B", "C", "D", "E", "F", "G"],
      sensitiveColumns: [],
      presenceColumns: ["B", "C", "D", "E"]
    },
    "Financial Reports": {
      kind: "report",
      ranges: ["A3:B18", "A21:G33"]
    },
    "Daily Tasks": {
      headerRow: 3, startColumn: "A", endRow: 15,
      formulaColumns: [],
      editableColumns: ["B"],
      sensitiveColumns: [],
      presenceColumns: ["A"]
    },
    Lists: {
      headerRow: 2, startColumn: "A", endRow: 8,
      formulaColumns: [],
      editableColumns: [],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "C", "D", "E", "F", "G"]
    }
  }
};

export function getTabConfig(tab) {
  return spreadsheetConfig.tabs[tab] || null;
}

export function getPages() {
  return spreadsheetConfig.pages.map(page => ({
    ...page,
    ...spreadsheetConfig.tabs[page.tab]
  }));
}
