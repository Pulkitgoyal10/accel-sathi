/**
 * Motion presets as class names. The animations live in globals.css, so the pages that use them
 * carry no animation library, and the global reduced-motion rule switches them all off.
 */
import type { CSSProperties } from "react";
import { STAGGER_MS } from "./tokens";

export const fadeUp = "motion-fade-up";
/** Opacity only. Use around content with fixed-position children: a transform would trap them. */
export const fadeIn = "motion-fade-in";

/** Delay for the i-th item of a list that fades up in turn. */
export const stagger = (index: number): CSSProperties => ({ animationDelay: `${index * STAGGER_MS}ms` });

