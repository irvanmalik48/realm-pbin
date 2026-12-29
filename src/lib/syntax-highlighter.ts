import { createHash } from "node:crypto";
import {
  type BundledLanguage,
  type GrammarState,
  getSingletonHighlighter,
} from "shiki";
import { escapeHtml, hasTooManyLines } from "./utils";

const SHIKI_LANG_MAP: Record<string, string> = {
  plaintext: "plaintext",
  txt: "plaintext",
  text: "plaintext",
  typescript: "typescript",
  ts: "typescript",
  javascript: "javascript",
  js: "javascript",
  tsx: "tsx",
  jsx: "jsx",
  python: "python",
  py: "python",
  go: "go",
  golang: "go",
  rust: "rust",
  rs: "rust",
  json: "json",
  jsonc: "json",
  json5: "json",
  yaml: "yaml",
  yml: "yaml",
  html: "html",
  htm: "html",
  xhtml: "html",
  css: "css",
  scss: "css",
  sass: "css",
  less: "css",
  sql: "sql",
  bash: "bash",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  ksh: "bash",
  markdown: "markdown",
  md: "markdown",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  csharp: "csharp",
  cs: "csharp",
  java: "java",
  php: "php",
  ruby: "ruby",
  rb: "ruby",
  dockerfile: "dockerfile",
  docker: "dockerfile",
  nginx: "nginx",
  conf: "nginx",
  env: "dotenv",
  dotenv: "dotenv",
  diff: "diff",
  patch: "diff",
};

// Highlighting runs on the server and its output is many times the size of the input, so
// very large pastes are shown as plain text.
const MAX_HIGHLIGHT_LENGTH = 300_000;

// Some code takes far longer to highlight than its size suggests. Work happens in small
// chunks, so other requests get a turn, and stops once the time is up.
const TIME_BUDGET_MS = 1_000;
const LINES_PER_CHUNK = 20;
const MAX_LINE_TIME_MS = 100;
const MAX_HIGHLIGHTED_LINE_LENGTH = 20_000;

const THEMES = { light: "github-light", dark: "github-dark" } as const;

// Pastes that ran out of time, so opening one again does not repeat the work
const slowPastes = new Set<string>();
const MAX_SLOW_PASTES = 1_000;

function rememberSlowPaste(key: string) {
  if (slowPastes.size >= MAX_SLOW_PASTES) {
    const oldest = slowPastes.values().next().value;
    if (oldest !== undefined) slowPastes.delete(oldest);
  }
  slowPastes.add(key);
}

function plainLines(code: string): string[] {
  return code.split("\n").map(escapeHtml);
}

/** Highlights line by line. Returns null when it takes too long. */
async function highlightWithinBudget(
  code: string,
  lang: string,
): Promise<string[] | null> {
  const highlighter = await getSingletonHighlighter({
    themes: Object.values(THEMES),
    langs: [lang],
  });
  const lines = code.split("\n");
  const result: string[] = [];
  let grammarState: GrammarState | undefined;
  let spent = 0;

  for (let i = 0; i < lines.length; i += LINES_PER_CHUNK) {
    if (spent > TIME_BUDGET_MS) return null;
    const startedAt = performance.now();
    const chunk = highlighter.codeToTokens(
      lines.slice(i, i + LINES_PER_CHUNK).join("\n"),
      {
        lang: lang as BundledLanguage,
        themes: THEMES,
        defaultColor: false,
        grammarState,
        tokenizeTimeLimit: MAX_LINE_TIME_MS,
        tokenizeMaxLineLength: MAX_HIGHLIGHTED_LINE_LENGTH,
      },
    );
    grammarState = chunk.grammarState;
    for (const tokens of chunk.tokens) {
      result.push(
        tokens
          .map(({ content, htmlStyle }) => {
            const style = Object.entries(htmlStyle ?? {})
              .map(([name, value]) => `${name}:${value}`)
              .join(";");
            return `<span style="${escapeHtml(style)}">${escapeHtml(content)}</span>`;
          })
          .join(""),
      );
    }
    spent += performance.now() - startedAt;
    await new Promise((resolve) => setImmediate(resolve));
  }
  return result;
}

/**
 * Highlights source code using Shiki with dual themes (github-light & github-dark).
 * Returns an array of HTML strings corresponding to each line, or an empty array when the
 * paste has too many lines to show them one by one.
 */
export async function highlightCodeToLines(
  code: string,
  syntax: string,
): Promise<string[]> {
  if (hasTooManyLines(code)) return [];

  const lang = Object.hasOwn(SHIKI_LANG_MAP, syntax.toLowerCase())
    ? SHIKI_LANG_MAP[syntax.toLowerCase()]
    : "plaintext";
  if (lang === "plaintext" || code.length > MAX_HIGHLIGHT_LENGTH) {
    return plainLines(code);
  }

  const key = createHash("sha256").update(lang).update(code).digest("base64");
  if (slowPastes.has(key)) return plainLines(code);
  try {
    const lines = await highlightWithinBudget(code, lang);
    if (lines) return lines;
    rememberSlowPaste(key);
  } catch {
    // Show it without highlighting
  }
  return plainLines(code);
}
