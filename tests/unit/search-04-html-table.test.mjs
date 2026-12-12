import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "../../coding-agent/src/services/search.js";

test("table rows become pipe-joined data lines (th and td alike)", () => {
  const html = `<body><table>
    <tr><th>Name</th><th>Age</th><th>City</th></tr>
    <tr><td>An</td><td>30</td><td>Hanoi</td></tr>
    <tr><td>Binh</td><td>25</td><td>Hue</td></tr>
  </table></body>`;
  const { content } = htmlToText(html, true);
  assert.ok(content.includes("Name | Age | City"), content);
  assert.ok(content.includes("An | 30 | Hanoi"), content);
  assert.ok(content.includes("Binh | 25 | Hue"), content);
});

test("cell whitespace is collapsed and empty cells still occupy their column", () => {
  const html = "<body><table><tr><td>  spaced   out </td><td></td><td>last</td></tr></table></body>";
  const { content } = htmlToText(html, false);
  assert.ok(content.includes("spaced out |  | last"), content);
});
