import "@testing-library/jest-dom";
import { loadLocale } from "@/lib/i18n";

// The app loads Hindi and Punjabi on demand; tests have them from the start.
await Promise.all([loadLocale("hi"), loadLocale("pa")]);
