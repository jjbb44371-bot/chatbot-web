/* Bộ giới hạn tốc độ cửa sổ cố định trong tiến trình (máy chủ đơn tiến
   trình như hiện nay). Thuần logic, không phụ thuộc Nest để kiểm thử
   độc lập được. */
export interface RateLimitSpec {
  limit: number;
  windowMs: number;
  keyBy?: "ip" | "user" | "ipUser";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly maxBuckets = 10000) {}

  tryAcquire(key: string, spec: RateLimitSpec, now: number = Date.now()): RateLimitResult {
    if (this.buckets.size > this.maxBuckets) this.prune(now);
    let bucket = this.buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + spec.windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    const allowed = bucket.count <= spec.limit;
    return {
      allowed,
      remaining: Math.max(0, spec.limit - bucket.count),
      retryAfterMs: allowed ? 0 : Math.max(0, bucket.resetAt - now),
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (now >= bucket.resetAt) this.buckets.delete(key);
    }
  }
}
