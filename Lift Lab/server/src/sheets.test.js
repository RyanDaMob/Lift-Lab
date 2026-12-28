import assert from "node:assert/strict";
import test from "node:test";
import { columnLetter, getWritableFields } from "./sheets.js";

const orderHeaders = [
  "Order ID",
  "Order Date",
  "Customer Name",
  "Phone",
  "Address",
  "Product ID",
  "Quantity",
  "Unit Price (MMK)"
];

test("maps editable order fields to their original spreadsheet columns", () => {
  assert.deepEqual(
    getWritableFields("Orders", orderHeaders, { "Order Date": "2026-12-27", Quantity: 2 }),
    [
      { column: "B", value: "2026-12-27" },
      { column: "G", value: 2 }
    ]
  );
});

test("rejects formula-driven order ID and price fields", () => {
  assert.throws(
    () => getWritableFields("Orders", orderHeaders, { "Order ID": "manual-id" }),
    /Formula-driven column "Order ID" is read-only/
  );
  assert.throws(
    () => getWritableFields("Orders", orderHeaders, { "Unit Price (MMK)": 100 }),
    /Formula-driven column "Unit Price \(MMK\)" is read-only/
  );
});

test("rejects fields that do not match the live header row", () => {
  assert.throws(
    () => getWritableFields("Orders", orderHeaders, { "Total Sale": 100 }),
    /Unknown column "Total Sale"/
  );
});

test("keeps reports and dashboard pages read-only", () => {
  assert.throws(
    () => getWritableFields("Financial Reports", ["Month", "Gross Sales"], { "Gross Sales": 100 }),
    /read-only/
  );
  assert.throws(
    () => getWritableFields("Dashboard", [], { "Net Sales": 100 }),
    /read-only/
  );
});

test("converts spreadsheet column positions correctly", () => {
  assert.equal(columnLetter(1), "A");
  assert.equal(columnLetter(26), "Z");
  assert.equal(columnLetter(27), "AA");
});
