import assert from "node:assert/strict";
import test from "node:test";
import { calculatePhysicalStock } from "./inventory.js";

test("uses the physical count as the baseline without replaying historical sales", () => {
  assert.equal(calculatePhysicalStock({ baselineQuantity: 3 }), 3);
});

test("adds only shipments marked received", () => {
  assert.equal(calculatePhysicalStock({ baselineQuantity: 3, received: 12 }), 15);
});

test("applies post-count sales, adjustments, returns and damage", () => {
  assert.equal(calculatePhysicalStock({
    baselineQuantity: 3,
    received: 12,
    adjustments: -1,
    returns: 2,
    damaged: 1,
    soldAfterCount: 4
  }), 11);
});

test("does not include pending incoming stock in available quantity", () => {
  assert.equal(calculatePhysicalStock({ baselineQuantity: 3, received: 0 }), 3);
});
