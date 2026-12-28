import assert from "node:assert/strict";
import test from "node:test";
import { columnLetter, getWritableFields } from "./sheets.js";

const orderHeaders = [
  "Order ID", "Order Date", "Customer Name", "Phone Number", "Delivery Address",
  "Product ID", "Product Name", "Quantity", "Unit Selling Price (MMK)",
  "Discount (MMK)", "Total Sale (MMK)", "Order Status", "Payment Method",
  "Payment Status", "Unit Purchase Cost (MMK)", "Total Cost (MMK)",
  "Gross Profit (MMK)", "Notes", "Amount Received (MMK)",
  "Unique Order Flag", "Order ID Check", "Packing Status"
];

test("maps editable order fields to the workbook's original columns", () => {
  assert.deepEqual(
    getWritableFields("Orders", orderHeaders, { "Order Date": "2026-12-27", Quantity: 2, "Packing Status": "Packed" }),
    [
      { column: "B", value: "2026-12-27" },
      { column: "H", value: 2 },
      { column: "V", value: "Packed" }
    ]
  );
});

test("rejects formula-driven order calculations", () => {
  assert.throws(
    () => getWritableFields("Orders", orderHeaders, { "Total Sale (MMK)": 100 }),
    (error) => error.message === 'Formula-driven column "Total Sale (MMK)" is read-only.'
  );
  assert.throws(
    () => getWritableFields("Orders", orderHeaders, { "Product Name": "Creatine" }),
    (error) => error.message === 'Formula-driven column "Product Name" is read-only.'
  );
});

test("maps Products fields from column B because its header starts in B5", () => {
  const productHeaders = [
    "Product ID", "Product Name", "Brand", "Category", "Size", "Flavour", "SKU",
    "Legacy Unit Cost (MMK) - Review", "Original Price (MMK)", "Current Selling Price (MMK)",
    "Discount %", "Profit / Unit (MMK)", "Units Sold", "Total Revenue (MMK)",
    "Minimum Stock", "Status"
  ];
  assert.deepEqual(
    getWritableFields("Products", productHeaders, { "Current Selling Price (MMK)": 94000, Status: "Active" }),
    [
      { column: "K", value: 94000 },
      { column: "Q", value: "Active" }
    ]
  );
});

test("allows editing customer contact details while keeping calculated fields read-only", () => {
  assert.deepEqual(
    getWritableFields("Customers", [
      "Customer ID", "Customer Name", "Phone Number", "Address",
      "Total Orders", "Total Spending (MMK)", "Total Units Purchased",
      "Last Purchase Date", "Customer Type"
    ], { "Customer Name": "Example Customer", "Phone Number": "09123456789", Address: "Yangon" }),
    [
      { column: "B", value: "Example Customer" },
      { column: "C", value: "09123456789" },
      { column: "D", value: "Yangon" }
    ]
  );
  assert.throws(
    () => getWritableFields("Customers", ["Customer ID", "Customer Name"], { "Customer ID": "CUST99999" }),
    /Formula-driven column "Customer ID" is read-only/
  );
});

test("keeps financial reports, dashboard, and Lists read-only", () => {
  assert.throws(
    () => getWritableFields("Financial Reports", ["Business KPI", "Value"], { Value: 100 }),
    /read-only/
  );
  assert.throws(
    () => getWritableFields("Dashboard", [], { "Total Revenue": 100 }),
    /read-only/
  );
  assert.throws(
    () => getWritableFields("Lists", ["Order Status"], { "Order Status": "Pending" }),
    /read-only/
  );
});

test("allows changing Daily Tasks status only", () => {
  assert.deepEqual(
    getWritableFields("Daily Tasks", ["Today's To-Dos", "Status"], { Status: "Completed" }),
    [{ column: "B", value: "Completed" }]
  );
});

test("converts spreadsheet column positions correctly", () => {
  assert.equal(columnLetter(1), "A");
  assert.equal(columnLetter(26), "Z");
  assert.equal(columnLetter(27), "AA");
});
