/** Terminal clients get plain text where browsers get a page. */
export function isCLIUserAgent(userAgent: string | null): boolean {
  return /^(?:curl|wget|httpie)\//i.test(userAgent ?? "");
}
