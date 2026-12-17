import assert from "node:assert/strict";
import test from "node:test";
import {
  getDisplayAmount,
  scaleAmount,
  transformStepAmounts,
} from "./recipe-units.ts";

test("scales Unicode fractions and ranges without changing their units", () => {
  assert.equal(scaleAmount("½–1⅓ cups", 2, 1), "1–2⅔ cups");
});

test("converts source quantities and converts method amounts without mutating source text", () => {
  assert.equal(
    getDisplayAmount({ metric: "", imperial: "½ cup" }, "metric", 2, 1),
    "237 ml",
  );
  assert.equal(
    transformStepAmounts("Add ½ cup stock and 100 g rice.", "metric", 4, 2),
    "Add 237 ml stock and 200 g rice.",
  );
});

test("scales an imported recipe before rounding its converted amount", () => {
  assert.equal(
    getDisplayAmount({ metric: "", imperial: "1 cup" }, "metric", 4, 2),
    "473 ml",
  );
});

test("converts temperatures but does not scale cooking temperature with servings", () => {
  assert.equal(
    getDisplayAmount({ metric: "180 °C", imperial: "" }, "imperial", 4, 2),
    "356 °F",
  );
});
