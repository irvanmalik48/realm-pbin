import { NextResponse } from "next/server";

const WINDOW_MS = 60 * 1000;

/** Requests one client may make per minute. */
const LIMITS = {
  create: 20,
  read: 120,
  // Checking a password is slow on purpose, and guessing one takes many tries
  unlock: 15,
  list: 30,
  analytics: 60,
} as const;

export type RateLimitName = keyof typeof LIMITS;

// Hard cap on tracked clients so rotating addresses cannot grow the map without bound.
const MAX_TRACKED_CLIENTS = 10_000;
const MAX_IP_KEY_LENGTH = 64;

interface RateLimitState {
  windows: Map<string, { count: number; resetAt: number }>;
  lastSweepAt: number;
}

// Counted per server instance. Route bundles can hold their own copy of this module, so the
// state lives on globalThis.
const globalForLimits = globalThis as unknown as {
  __pasteRateLimits?: RateLimitState;
};

function getState(): RateLimitState {
  globalForLimits.__pasteRateLimits ??= { windows: new Map(), lastSweepAt: 0 };
  return globalForLimits.__pasteRateLimits;
}

/**
 * The address the nearest proxy saw. Proxies append to X-Forwarded-For, so only the last
 * entry comes from a known source.
 */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/** One IPv6 customer usually holds a whole /64, so addresses in it count as one client. */
function clientKey(ip: string): string {
  const address = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  if (!address.includes(":")) return address.slice(0, MAX_IP_KEY_LENGTH);
  const [head = "", tail] = address.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(":") : [];
    while (groups.length + tailGroups.length < 8) groups.push("0");
    groups.push(...tailGroups);
  }
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")
    .slice(0, MAX_IP_KEY_LENGTH);
}

/** Counts a request. Returns the seconds to wait when the client is over the limit. */
export function takeRateLimit(
  name: RateLimitName,
  headers: Headers,
): number | null {
  const state = getState();
  const now = Date.now();

  // At most one full scan per window, instead of one per request once the map is large.
  if (now - state.lastSweepAt >= WINDOW_MS) {
    state.lastSweepAt = now;
    for (const [key, value] of state.windows) {
      if (value.resetAt <= now) state.windows.delete(key);
    }
  }

  const key = `${name}:${clientKey(getClientIp(headers))}`;
  const current = state.windows.get(key);
  if (current && current.resetAt > now) {
    if (current.count >= LIMITS[name]) {
      return Math.ceil((current.resetAt - now) / 1000);
    }
    current.count += 1;
    return null;
  }

  if (!current && state.windows.size >= MAX_TRACKED_CLIENTS) {
    // Map iterates in insertion order, so the first key is the oldest entry.
    const oldest = state.windows.keys().next().value;
    if (oldest !== undefined) state.windows.delete(oldest);
  }
  // Re-insert so the key moves to the end and insertion order tracks recency.
  state.windows.delete(key);
  state.windows.set(key, { count: 1, resetAt: now + WINDOW_MS });
  return null;
}

function rateLimitHeaders(retryAfter: number): Record<string, string> {
  return {
    "Retry-After": String(retryAfter),
    "Cache-Control": "private, no-store",
  };
}

/** Counts a request and returns a JSON 429 when the client is over the limit. */
export function rateLimitJson(
  name: RateLimitName,
  headers: Headers,
  message = "Too many requests. Please slow down.",
): NextResponse | null {
  const retryAfter = takeRateLimit(name, headers);
  if (retryAfter === null) return null;
  return NextResponse.json(
    { error: message },
    { status: 429, headers: rateLimitHeaders(retryAfter) },
  );
}

/** Same as rateLimitJson, for responses that are plain text. */
export function rateLimitText(
  name: RateLimitName,
  headers: Headers,
): NextResponse | null {
  const retryAfter = takeRateLimit(name, headers);
  if (retryAfter === null) return null;
  return new NextResponse("429: Too many requests. Please slow down.", {
    status: 429,
    headers: {
      ...rateLimitHeaders(retryAfter),
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
