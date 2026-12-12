import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAnthropicBody } from "../../coding-agent/src/services/providers.js";

test("data: image_url becomes a base64 image block", () => {
  const body = buildAnthropicBody({ model: "m", messages: [
    { role: "user", content: [
      { type: "text", text: "look" },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,/9j/abc" } },
    ]},
  ]});
  assert.deepEqual(body.messages[0].content[1], {
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data: "/9j/abc" },
  });
});

test("https image_url becomes a url image block", () => {
  const body = buildAnthropicBody({ model: "m", messages: [
    { role: "user", content: [{ type: "image_url", image_url: { url: "https://cdn.test/pic.png" } }] },
  ]});
  assert.deepEqual(body.messages[0].content[0], {
    type: "image",
    source: { type: "url", url: "https://cdn.test/pic.png" },
  });
});

test("non-http/non-data image urls are dropped; empty content yields one empty text block", () => {
  const body = buildAnthropicBody({ model: "m", messages: [
    { role: "user", content: [{ type: "image_url", image_url: { url: "ftp://x.test/p.png" } }] },
    { role: "assistant", content: "" },
  ]});
  assert.deepEqual(body.messages[0].content, [{ type: "text", text: "" }]);
  assert.deepEqual(body.messages[1].content, [{ type: "text", text: "" }]);
});
