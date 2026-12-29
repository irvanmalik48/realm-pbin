import { isIP } from "node:net";

export const API_BASE_URL =
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8080";

type HeaderReader = Pick<Headers, "get">;

function isLoopback(ip: string): boolean {
  return /^(?:::ffff:)?127\./i.test(ip) || ip === "::1";
}

function getVisitorAddress(headers: HeaderReader): string | null {
  for (const name of ["x-vercel-forwarded-for", "x-real-ip"]) {
    const ip = headers.get(name)?.trim() ?? "";
    // A zone such as "%eth0" only means something on the machine that added it
    if (isIP(ip) && !ip.includes("%") && !isLoopback(ip)) return ip;
  }
  return null;
}

/**
 * Tells realm-api which visitor a call is made for, so its limits count visitors instead of
 * this server. Empty when the client is not configured or the address is unknown. Only for
 * calls made for a single visitor, never for cached or shared ones.
 */
export function getVisitorHeaders(
  headers: HeaderReader,
): Record<string, string> {
  const id = process.env.PBIN_CLIENT_ID;
  const secret = process.env.PBIN_CLIENT_SECRET;
  const ip = getVisitorAddress(headers);
  if (!id || !secret || !ip) return {};
  const credentials = Buffer.from(`${id}:${secret}`).toString("base64");
  return {
    "x-realm-client-ip": ip,
    "x-realm-client-auth": `Basic ${credentials}`,
  };
}

/** Calls realm-api for a visitor. The visitor headers never leave its own origin. */
export async function fetchForVisitor(
  url: string,
  init: RequestInit,
  visitor: Record<string, string>,
): Promise<Response> {
  const hasVisitor = Object.keys(visitor).length > 0;
  if (!hasVisitor || new URL(url).origin !== new URL(API_BASE_URL).origin) {
    return fetch(url, init);
  }
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(visitor)) headers.set(name, value);
  const res = await fetch(url, { ...init, headers, redirect: "manual" });
  if (res.status < 300 || res.status >= 400) return res;
  // Follow redirects without the visitor headers
  await res.body?.cancel().catch(() => {});
  return fetch(url, init);
}

/** Reads a Retry-After value in whole seconds. */
export function parseRetryAfter(value: unknown): number | undefined {
  const seconds = Number(value ?? Number.NaN);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined;
}
