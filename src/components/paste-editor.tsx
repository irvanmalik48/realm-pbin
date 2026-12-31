"use client";

import type { EditorView } from "@codemirror/view";
import { RotateCcw, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { BurnLinkCard } from "@/components/burn-link-card";
import { CodeField, replaceText } from "@/components/code-field";
import { PasswordField } from "@/components/password-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { takeDraft } from "@/lib/draft";
import { detectFromFilename, detectLanguage } from "@/lib/language-detector";
import {
  type CreatePastePayload,
  MAX_PASTE_BYTES,
  SUPPORTED_LANGUAGES,
} from "@/lib/types";
import { cn, formatBytes, readTextFile } from "@/lib/utils";

const TTL_LABELS: Record<string, string> = {
  burn: "Until it is read once",
  "10m": "10 minutes",
  "1h": "1 hour",
  "1d": "1 day",
  "7d": "7 days",
  "30d": "30 days",
  never: "Forever",
};

const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

interface PasteEditorProps {
  initialTitle?: string;
  initialContent?: string;
  initialSyntax?: string;
}

export function PasteEditor({
  initialTitle = "",
  initialContent = "",
  initialSyntax = "auto",
}: PasteEditorProps) {
  const router = useRouter();

  const [title, setTitle] = React.useState(initialTitle);
  const [content, setContent] = React.useState(initialContent);
  const [syntax, setSyntax] = React.useState(initialSyntax);
  const [ttl, setTtl] = React.useState("7d");
  const [enablePassword, setEnablePassword] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);

  const [createdBurn, setCreatedBurn] = React.useState<string | null>(null);

  const [isClearing, setIsClearing] = React.useState(false);
  const viewRef = React.useRef<EditorView>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  /** The text as it is now, for an editor that starts later. */
  const textRef = React.useRef(initialContent);

  const changeContent = (text: string) => {
    textRef.current = text;
    setContent(text);
  };

  /** Puts another text into the editor, which then reports it back. */
  const replaceContent = (text: string) => {
    if (viewRef.current) replaceText(viewRef.current, text);
    else changeContent(text);
  };

  const connectView = (view: EditorView | null) => {
    viewRef.current = view;
    // "Edit a copy" leaves the paste to edit in session storage
    const draft = view && takeDraft();
    if (!draft) return;
    setTitle(draft.title);
    replaceContent(draft.content);
    setSyntax(draft.syntax);
    setCreatedBurn(null);
  };

  // Automatic language detection, deferred so it does not slow down typing in large pastes
  const deferredContent = React.useDeferredValue(content);
  const detectedSyntax = React.useMemo(() => {
    return detectLanguage(deferredContent, title);
  }, [deferredContent, title]);

  const effectiveSyntax = syntax === "auto" ? detectedSyntax : syntax;

  const detectedLanguageOption = React.useMemo(() => {
    return SUPPORTED_LANGUAGES.find((l) => l.value === detectedSyntax);
  }, [detectedSyntax]);

  const activeLanguageOption = React.useMemo(() => {
    return SUPPORTED_LANGUAGES.find((l) => l.value === effectiveSyntax);
  }, [effectiveSyntax]);

  // Line count
  const lineCount = React.useMemo(() => {
    return content.split("\n").length;
  }, [content]);

  const byteSize = React.useMemo(() => {
    return new TextEncoder().encode(content).length;
  }, [content]);

  // Drag and drop file support
  const handleDragOver = (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    // Moving onto a child element also fires dragleave
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const loadFile = async (file: File) => {
    try {
      replaceContent(await readTextFile(file, MAX_PASTE_BYTES));
      setSyntax(detectFromFilename(file.name) ?? "auto");
      if (!title) {
        setTitle(file.name.replace(/(?<=.)\.[^/.]+$/, "").slice(0, 100));
      }
      toast.success(`Loaded ${file.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read file");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  };

  const resetEditor = () => {
    setTitle("");
    replaceContent("");
    setSyntax("auto");
    setTtl("7d");
    setPassword("");
    setEnablePassword(false);
  };

  const handleClear = () => {
    setIsClearing(false);
    resetEditor();
    toast.info("Editor cleared");
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    if (!content.trim()) {
      toast.error("Please enter some text or code before creating a paste");
      viewRef.current?.focus();
      return;
    }

    if (byteSize > MAX_PASTE_BYTES) {
      toast.error(`Pastes can be up to ${formatBytes(MAX_PASTE_BYTES)}`);
      return;
    }

    if (enablePassword && !password.trim()) {
      toast.error("Please enter a password or turn off password protection");
      return;
    }

    setIsSubmitting(true);

    try {
      const finalSyntax =
        syntax === "auto" ? detectLanguage(content, title) : syntax;

      const payload: CreatePastePayload = {
        title: title.trim() || "Untitled paste",
        content,
        syntax: finalSyntax,
        ttl,
        burn_after_read: ttl === "burn",
        password:
          enablePassword && password.trim() ? password.trim() : undefined,
      };

      const res = await fetch("/api/v1/pastes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to create paste");
        return;
      }

      const created = await res.json();
      toast.success("Paste created");
      resetEditor();

      // Opening a burn-after-read paste uses it up, so hand over the link instead
      if (payload.burn_after_read) {
        setCreatedBurn(`${window.location.origin}/${created.slug}`);
        return;
      }

      // Navigate with View Transition
      if (
        typeof document !== "undefined" &&
        "startViewTransition" in document
      ) {
        (document as any).startViewTransition(() => {
          router.push(`/${created.slug}`);
        });
      } else {
        router.push(`/${created.slug}`);
      }
    } catch {
      toast.error("Could not reach the server. Your text is still here.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const detectedLabel = detectedLanguageOption?.label ?? "Plain text";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {createdBurn && (
        <BurnLinkCard
          url={createdBurn}
          onDismiss={() => setCreatedBurn(null)}
        />
      )}

      <FieldGroup className="gap-6">
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <Field className="sm:max-lg:col-span-2">
            <FieldLabel htmlFor="paste-title">Title (optional)</FieldLabel>
            <Input
              id="paste-title"
              placeholder="Untitled paste"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoComplete="off"
              maxLength={100}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="syntax-select">Language</FieldLabel>
            <Select
              value={syntax}
              onValueChange={(val) => val && setSyntax(val)}
            >
              <SelectTrigger id="syntax-select" className="w-full">
                <SelectValue>
                  {syntax === "auto"
                    ? `Detected: ${detectedLabel}`
                    : activeLanguageOption?.label || syntax}
                </SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="max-h-80">
                <SelectGroup>
                  <SelectItem value="auto">Detect automatically</SelectItem>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <SelectItem key={lang.value} value={lang.value}>
                      {lang.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="ttl-select">Keep for</FieldLabel>
            <Select value={ttl} onValueChange={(val) => val && setTtl(val)}>
              <SelectTrigger id="ttl-select" className="w-full">
                <SelectValue>{TTL_LABELS[ttl] ?? ttl}</SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {Object.entries(TTL_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="flex flex-col gap-x-6 gap-y-3 sm:min-h-9 sm:flex-row sm:items-center">
          <Label htmlFor="use-password" className="w-fit gap-3">
            <Switch
              id="use-password"
              checked={enablePassword}
              onCheckedChange={setEnablePassword}
            />
            Protect with a password
          </Label>
          {enablePassword && (
            <div className="w-full sm:max-w-xs">
              <PasswordField
                id="paste-password"
                aria-label="Password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
          )}
        </div>
      </FieldGroup>

      <section
        aria-label="Text"
        className={cn(
          "relative flex flex-col overflow-hidden rounded-lg border has-[.cm-focused]:border-ring",
          isDragging && "border-ring",
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="flex items-center justify-between gap-2 border-b py-1.5 pr-1.5 pl-4">
          <p className="min-w-0 truncate text-sm text-muted-foreground tabular-nums">
            {lineCount} {lineCount === 1 ? "line" : "lines"},{" "}
            {formatBytes(byteSize)}
          </p>
          <div className="flex shrink-0 gap-1">
            <input
              ref={fileInputRef}
              type="file"
              aria-label="File to load"
              tabIndex={-1}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Reset so that picking the same file again still fires a change
                e.target.value = "";
                if (file) loadFile(file);
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload aria-hidden />
              Load a file
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={content.length === 0}
              onClick={() => setIsClearing(true)}
            >
              <RotateCcw aria-hidden />
              Clear
            </Button>
          </div>
        </div>

        <CodeField
          getInitial={() => textRef.current}
          onChange={changeContent}
          onSubmit={() => void handleSubmit()}
          onView={connectView}
          className="h-[60dvh] min-h-80 text-base md:text-sm"
        />

        {isDragging && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-background/90 font-medium">
            <Upload className="size-6" aria-hidden />
            Drop the file to load it
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="submit"
          disabled={isSubmitting || content.trim().length === 0}
        >
          {isSubmitting ? "Creating…" : "Create paste"}
        </Button>
        <p className="text-sm text-muted-foreground pointer-coarse:hidden">
          or press Ctrl+Enter
        </p>
      </div>

      <AlertDialog open={isClearing} onOpenChange={setIsClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear the editor?</AlertDialogTitle>
            <AlertDialogDescription>
              The title, the text and all options go back to how they were.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              variant="destructive"
              onClick={handleClear}
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
