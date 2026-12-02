export interface RateLimitWindow {
  windowEpoch: number;
  windowStart: Date;
  retryAfterSec: number;
}

export function getRateLimitWindow(nowMs: number, windowSec: number): RateLimitWindow {
  if (!Number.isFinite(nowMs) || !Number.isFinite(windowSec) || windowSec <= 0) {
    throw new Error("nowMs and windowSec must be finite, and windowSec must be positive");
  }

  const nowSeconds = Math.floor(nowMs / 1000);
  const windowEpoch = Math.floor(nowSeconds / windowSec) * windowSec;
  return {
    windowEpoch,
    windowStart: new Date(windowEpoch * 1000),
    retryAfterSec: Math.max(1, windowSec - (nowSeconds - windowEpoch)),
  };
}
