const DRAFT_KEY = "realm_pbin_draft";

export interface PasteDraft {
  title: string;
  content: string;
  syntax: string;
}

/**
 * Hands a paste over to the editor through session storage, so its content never ends up in
 * the URL, browser history or server logs. Returns false when the browser cannot store it.
 */
export function saveDraft(draft: PasteDraft): boolean {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Returns the pending draft, if any, and removes it. */
export function takeDraft(): PasteDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(DRAFT_KEY);
    return JSON.parse(raw) as PasteDraft;
  } catch {
    return null;
  }
}
