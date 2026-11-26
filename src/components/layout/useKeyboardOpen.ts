"use client";

import { useEffect, useState } from "react";

const TYPING_INPUTS = new Set(["text", "search", "email", "tel", "number", "password", "url", ""]);
/** A viewport this much shorter than the layout means something large (a keyboard) covers it. */
const KEYBOARD_MIN_PX = 150;

export function opensKeyboard(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return !el.readOnly && TYPING_INPUTS.has(el.getAttribute("type")?.toLowerCase() ?? "");
  return el instanceof HTMLElement && el.isContentEditable === true;
}

/**
 * True while a text field has focus. Android can close the keyboard and leave the field focused,
 * so once the visual viewport has shrunk and grown back, the keyboard counts as closed.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let sawShrunk = false;
    const fromFocus = () => {
      sawShrunk = false;
      setOpen(opensKeyboard(document.activeElement));
    };
    // focusout fires before the next element has focus.
    const onFocusOut = () => setTimeout(fromFocus, 0);
    const viewport = window.visualViewport;
    const onResize = () => {
      if (!viewport) return;
      const shrunk = window.innerHeight - viewport.height > KEYBOARD_MIN_PX;
      if (shrunk) sawShrunk = true;
      else if (sawShrunk) {
        sawShrunk = false;
        setOpen(false);
      }
    };
    // A field may have taken focus before the page became interactive.
    fromFocus();
    document.addEventListener("focusin", fromFocus);
    document.addEventListener("focusout", onFocusOut);
    viewport?.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("focusin", fromFocus);
      document.removeEventListener("focusout", onFocusOut);
      viewport?.removeEventListener("resize", onResize);
    };
  }, []);

  return open;
}
