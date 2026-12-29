import { cn } from "cn";

export { cn };

/**
 * Safely formats byte counts into human-readable strings (e.g. 1.2 KB, 450 B).
 */
export function formatBytes(bytes?: number | string | null): string {
  if (bytes === undefined || bytes === null) return "0 B";
  const num = typeof bytes === "string" ? Number(bytes) : bytes;
  if (Number.isNaN(num) || num <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.floor(Math.log(num) / Math.log(k));
  if (i < 0) return "0 B";
  const sizeIdx = Math.min(i, sizes.length - 1);
  return `${(num / k ** sizeIdx).toFixed(sizeIdx === 0 ? 0 : 1)} ${sizes[sizeIdx]}`;
}

// Every line of a paste is several elements, which adds up for both server and browser.
const MAX_RENDERED_LINES = 20_000;

/** Whether a paste is shown as one block of text instead of line by line. */
export function hasTooManyLines(text: string): boolean {
  let count = 1;
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    count += 1;
    if (count > MAX_RENDERED_LINES) return true;
  }
  return false;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Reads a file's text, or throws an error that can be shown as is. */
export async function readTextFile(
  file: File,
  maxBytes: number,
): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error(`${file.name} is larger than ${formatBytes(maxBytes)}`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw new Error(`${file.name} is not a UTF-8 text file`);
  }
  if (text.includes("\0")) {
    throw new Error(`${file.name} is not a text file`);
  }
  return text;
}
