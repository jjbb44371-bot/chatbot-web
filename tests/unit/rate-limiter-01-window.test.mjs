import { test } from "node:test";
import assert from "node:assert/strict";
import { FixedWindowRateLimiter } from "../../dist/common/rate-limiter.js";

test("rate limiter: đạt giới hạn thì chặn, hết cửa sổ thì mở lại", () => {
  const limiter = new FixedWindowRateLimiter();
  const spec = { limit: 3, windowMs: 1000 };
  const t0 = 100000;
  assert.deepEqual(
    [limiter.tryAcquire("k", spec, t0).allowed, limiter.tryAcquire("k", spec, t0).allowed, limiter.tryAcquire("k", spec, t0).allowed],
    [true, true, true],
  );
  const blocked = limiter.tryAcquire("k", spec, t0 + 100);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterMs > 0 && blocked.retryAfterMs <= 1000);
  const after = limiter.tryAcquire("k", spec, t0 + 1000);
  assert.equal(after.allowed, true, "qua cửa sổ 1000ms phải được phép lại");
});

test("rate limiter: các khóa khác nhau độc lập, reset xóa bộ đếm", () => {
  const limiter = new FixedWindowRateLimiter();
  const spec = { limit: 1, windowMs: 60000 };
  assert.equal(limiter.tryAcquire("a", spec, 0).allowed, true);
  assert.equal(limiter.tryAcquire("a", spec, 0).allowed, false);
  assert.equal(limiter.tryAcquire("b", spec, 0).allowed, true, "khóa b không bị ảnh hưởng bởi khóa a");
  limiter.reset("a");
  assert.equal(limiter.tryAcquire("a", spec, 0).allowed, true);
});
