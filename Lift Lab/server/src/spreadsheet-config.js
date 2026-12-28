const reportFormulaColumns = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];

export const spreadsheetConfig = {
  pages: [
    { id: "Dashboard", label: "Dashboard", tab: "Dashboard", icon: "dashboard" },
    { id: "Orders", label: "Orders", tab: "Orders", icon: "orders" },
    { id: "Inventory", label: "Inventory", tab: "Inventory", icon: "inventory" },
    { id: "Products", label: "Products", tab: "Products", icon: "products" },
    { id: "Customers", label: "Customers", tab: "Customers", icon: "customers" },
    { id: "Expenses", label: "Expenses", tab: "Expenses", icon: "expenses" },
    { id: "Purchases", label: "Purchases", tab: "Purchases", icon: "purchases" },
    { id: "Delivery", label: "Delivery", tab: "Delivery", icon: "delivery" },
    { id: "Reports", label: "Reports", tab: "Financial Reports", icon: "reports" },
    { id: "Instructions", label: "Instructions", tab: "Instructions", icon: "instructions" },
    { id: "Settings", label: "Settings", tab: "Lists", icon: "settings" }
  ],
  tabs: {
    Dashboard: {
      kind: "dashboard",
      ranges: ["A4:B9", "D4:E4", "E10:F14", "A20:C32", "E20:F30"]
    },
    Orders: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["A", "H", "J", "K", "L", "M", "N", "T", "Z"],
      editableColumns: ["B", "C", "D", "E", "F", "G", "I", "O", "P", "Q", "R", "S", "U", "V", "W", "X", "Y"],
      sensitiveColumns: ["D", "E"],
      presenceColumns: ["B", "C", "D", "E", "F", "G", "I", "O", "P", "Q", "R", "S", "U", "V", "W", "X", "Y"]
    },
    Products: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["K", "N", "O", "P", "Q"],
      editableColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "L", "M", "R"],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "L", "M", "R"]
    },
    Inventory: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["A", "B", "C", "E", "F", "J", "K", "L", "N"],
      editableColumns: ["D", "G", "H", "I", "M", "O", "P"],
      sensitiveColumns: [],
      presenceColumns: ["A", "D", "G", "H", "I", "M", "O", "P"]
    },
    Customers: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["F", "G", "H", "I", "J", "K"],
      editableColumns: ["A", "B", "C", "D", "E", "L"],
      sensitiveColumns: ["C", "D"],
      presenceColumns: ["A", "B", "C", "D", "E", "L"]
    },
    Expenses: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["A"],
      editableColumns: ["B", "C", "D", "E", "F", "G", "H"],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "C", "D", "E", "F", "G", "H"]
    },
    Purchases: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["A", "I", "O"],
      editableColumns: ["B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P"],
      sensitiveColumns: [],
      presenceColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P"]
    },
    Delivery: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: ["M"],
      editableColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "N", "O"],
      sensitiveColumns: ["C"],
      presenceColumns: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "N", "O"]
    },
    "Financial Reports": {
      headerRow: 7,
      endRow: 19,
      formulaColumns: reportFormulaColumns,
      editableColumns: [],
      sensitiveColumns: [],
      presenceColumns: ["A"]
    },
    Instructions: {
      headerRow: 4,
      endRow: 504,
      formulaColumns: [],
      editableColumns: [],
      sensitiveColumns: [],
      presenceColumns: ["A", "B"]
    },
    Lists: {
      headerRow: 4,
      endRow: 504,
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
