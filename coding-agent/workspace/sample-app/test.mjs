import assert from "node:assert";
import { add } from "./src/calc.js";

assert.strictEqual(add(2, 3), 5);
assert.strictEqual(add(-1, 1), 0);
console.log("all tests passed");
