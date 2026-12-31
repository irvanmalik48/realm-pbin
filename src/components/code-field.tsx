"use client";

import {
  defaultKeymap,
  history,
  historyKeymap,
  indentMore,
} from "@codemirror/commands";
import { EditorState, Prec } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { useEffect, useEffectEvent, useRef } from "react";

const muted = "var(--muted-foreground)";

const look = EditorView.theme({
  "&": { height: "100%", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-geist-mono)",
    lineHeight: "1.65",
    overflow: "auto",
  },
  ".cm-content": { padding: "1rem 0", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0 1rem" },
  ".cm-placeholder": { color: muted },
  ".cm-gutters": {
    color: muted,
    backgroundColor: "var(--background)",
    borderRight: "1px solid var(--border)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "3rem",
    padding: "0 0.75rem 0 0.5rem",
  },
  ".cm-activeLineGutter": {
    color: "var(--foreground)",
    backgroundColor: "transparent",
  },
});

/** Replaces the whole text, as one step that can be undone. */
export function replaceText(view: EditorView, text: string) {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    selection: { anchor: 0 },
    scrollIntoView: true,
  });
}

/** The text of a paste. It keeps its own text; changes from outside go through its view. */
export function CodeField({
  getInitial,
  onChange,
  onSubmit,
  onView,
  className,
}: {
  getInitial: () => string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  /** Hands out the editor, and null once it is gone. */
  onView: (view: EditorView | null) => void;
  className?: string;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const start = useEffectEvent(getInitial);
  const changed = useEffectEvent(onChange);
  const submit = useEffectEvent(onSubmit);
  const handOut = useEffectEvent(onView);

  useEffect(() => {
    if (!parent.current) return;
    const view = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: start(),
        extensions: [
          history(),
          lineNumbers(),
          highlightActiveLineGutter(),
          Prec.high(
            keymap.of([
              {
                key: "Mod-Enter",
                run: () => {
                  submit();
                  return true;
                },
              },
              // Shift+Tab still moves on, so that keyboard users can leave
              {
                key: "Tab",
                run: (target) => {
                  if (!target.state.selection.main.empty)
                    return indentMore(target);
                  target.dispatch(target.state.replaceSelection("  "), {
                    userEvent: "input",
                  });
                  return true;
                },
              },
            ]),
          ),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.contentAttributes.of({
            "aria-label": "Code or text",
            spellcheck: "false",
            autocorrect: "off",
            autocapitalize: "off",
          }),
          placeholder("Paste or write here"),
          look,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed(update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            // The page around it loads dropped files, with checks of its own
            drop: (event) => Boolean(event.dataTransfer?.files.length),
          }),
        ],
      }),
    });
    handOut(view);
    return () => {
      handOut(null);
      view.destroy();
    };
  }, []);

  return <div ref={parent} data-lenis-prevent-wheel className={className} />;
}
