"use client";

import { Check, Copy, Download, WrapText } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { TipButton } from "@/components/tip-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { SUPPORTED_LANGUAGES } from "@/lib/types";
import { cn, escapeHtml, hasTooManyLines } from "@/lib/utils";

interface CodeViewerProps {
  code: string;
  syntax: string;
  title: string;
  slug: string;
  /** Highlighted HTML for each line of code. */
  highlightedLines: string[];
  /** Whether the raw link works without a password or another read. */
  hasRawLink: boolean;
}

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getHashSnapshot(): number | null {
  const match = window.location.hash.match(/^#L(\d+)$/);
  return match?.[1] ? Number.parseInt(match[1], 10) : null;
}

function getServerHashSnapshot(): number | null {
  return null;
}

export function CodeViewer({
  code,
  syntax,
  title,
  slug,
  highlightedLines,
  hasRawLink,
}: CodeViewerProps) {
  const [copied, setCopied] = React.useState(false);
  const [lineWrap, setLineWrap] = React.useState(false);
  const [selectedLine, setSelectedLine] = React.useState<number | null>(null);
  const hashLine = React.useSyncExternalStore(
    subscribeHash,
    getHashSnapshot,
    getServerHashSnapshot,
  );
  const activeLine = selectedLine ?? hashLine;

  // The code streams in after the browser has looked for the #L10 anchor, so go there now.
  React.useEffect(() => {
    const line = getHashSnapshot();
    if (line) {
      document.getElementById(`L${line}`)?.scrollIntoView({ block: "center" });
    }
  }, []);

  const rawLines = React.useMemo(() => {
    return code.split("\n");
  }, [code]);

  const isSingleBlock = React.useMemo(() => hasTooManyLines(code), [code]);

  const lineItems = React.useMemo(() => {
    if (isSingleBlock) return [];
    return rawLines.map((rawLine, i) => ({
      key: `${slug}-line-${i + 1}`,
      lineNum: i + 1,
      lineHtml: highlightedLines[i] ?? escapeHtml(rawLine),
    }));
  }, [isSingleBlock, rawLines, highlightedLines, slug]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Copied to the clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the text");
    }
  };

  const handleDownload = () => {
    const lang = SUPPORTED_LANGUAGES.find((l) => l.value === syntax);
    const ext = lang ? lang.extension : "txt";
    const name = title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "");
    const filename = `${name || slug}.${ext}`;

    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded as ${filename}`);
  };

  const handleLineClick = (lineNum: number) => {
    if (activeLine === lineNum) {
      setSelectedLine(null);
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      setSelectedLine(lineNum);
      window.history.replaceState(null, "", `#L${lineNum}`);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border">
      {/* Code Viewer Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b py-1.5 pr-1.5 pl-4">
        <p className="min-w-0 truncate text-sm text-muted-foreground tabular-nums">
          {rawLines.length} {rawLines.length === 1 ? "line" : "lines"}
        </p>

        <div className="flex shrink-0 items-center gap-1">
          <TipButton
            label={lineWrap ? "Stop wrapping lines" : "Wrap long lines"}
            variant={lineWrap ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setLineWrap(!lineWrap)}
          >
            <WrapText aria-hidden />
          </TipButton>
          <TipButton label="Download" size="icon-sm" onClick={handleDownload}>
            <Download aria-hidden />
          </TipButton>
          {hasRawLink && (
            <a
              href={`/api/v1/pastes/${encodeURIComponent(slug)}/raw`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Raw
            </a>
          )}
          <Button variant="ghost" size="sm" onClick={handleCopy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>

      {/* Code Body */}
      <div className="relative overflow-x-auto">
        <pre
          className={cn(
            "p-4 font-mono text-sm leading-relaxed select-text",
            lineWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre",
          )}
        >
          <code className={`language-${syntax} block`}>
            {isSingleBlock && code}
            {lineItems.map((item) => {
              const isSelected = activeLine === item.lineNum;
              return (
                <div
                  key={item.key}
                  id={`L${item.lineNum}`}
                  className={cn(
                    "flex group hover:bg-muted/40 transition-colors -mx-4 px-4 py-0.5",
                    isSelected && "bg-accent/70 border-l-2 border-primary",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleLineClick(item.lineNum)}
                    className={cn(
                      "w-10 select-none text-right pr-4 text-xs font-mono tabular-nums text-muted-foreground/60 transition-colors group-hover:text-muted-foreground cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected && "text-primary font-semibold",
                    )}
                    aria-label={`Line ${item.lineNum}`}
                  >
                    {item.lineNum}
                  </button>
                  <span
                    className="flex-1 overflow-x-visible shiki-code font-mono text-sm"
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: safe shiki highlighted output
                    dangerouslySetInnerHTML={{
                      __html: item.lineHtml || " ",
                    }}
                  />
                </div>
              );
            })}
          </code>
        </pre>
      </div>
    </div>
  );
}
