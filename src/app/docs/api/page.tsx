import type { Metadata } from "next";
import { buildApiDocs } from "@/server/apiDocs";

export const metadata: Metadata = {
  title: "API reference · Accel Sathi",
};

// Server component, read-only. Schemas are generated from the same Zod objects the
// routes validate with (src/server/schemas.ts), so this page cannot drift from the code.
export default function ApiDocsPage() {
  const docs = buildApiDocs();

  return (
    <div className="container py-6 sm:py-8 max-w-4xl space-y-6 pb-24">
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">API reference</h1>
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">
          Generated from the running Zod schemas. Demo with synthetic data: every example below
          uses obvious placeholders, and the server stores no personal data. This is documentation
          only, so you cannot call anything from this page.
        </p>
      </header>

      <nav aria-label="Endpoints" className="rounded-2xl border border-[var(--color-border)] bg-white p-4">
        <ul className="grid gap-1 sm:grid-cols-2 text-sm">
          {docs.map((d) => (
            <li key={`${d.method} ${d.path}`}>
              <a
                href={`#${d.method}-${d.path.replace(/[^a-z0-9]+/gi, "-")}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[var(--color-ink)] hover:bg-[var(--color-brand-tint)]"
              >
                <span className="font-mono text-xs font-semibold text-[var(--color-brand)]">{d.method}</span>
                <span className="font-mono text-xs break-all">{d.path}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {docs.map((d) => (
        <section
          key={`${d.method} ${d.path}`}
          id={`${d.method}-${d.path.replace(/[^a-z0-9]+/gi, "-")}`}
          className="rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5 space-y-3 scroll-mt-4"
        >
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-[var(--color-ink)]">
            <span className="rounded-md bg-[var(--color-brand-tint)] px-2 py-0.5 font-mono text-xs text-[var(--color-brand)]">{d.method}</span>
            <span className="font-mono text-sm break-all">{d.path}</span>
          </h2>
          <p className="text-sm text-[var(--color-muted)]">{d.summary}</p>

          {d.schema ? (
            <>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                {d.inputIn === "query" ? "Query parameters" : "Request body"} (JSON Schema)
              </h3>
              <pre tabIndex={0} aria-label={`${d.path} schema`} className="overflow-x-auto rounded-xl bg-[var(--color-bg)] p-3 text-xs leading-relaxed">
                {JSON.stringify(d.schema, null, 2)}
              </pre>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">Example (placeholders only)</h3>
              <pre tabIndex={0} aria-label={`${d.path} example`} className="overflow-x-auto rounded-xl bg-[var(--color-bg)] p-3 text-xs leading-relaxed">
                {JSON.stringify(d.example, null, 2)}
              </pre>
            </>
          ) : (
            <p className="text-xs text-[var(--color-muted)]">No request body or query.</p>
          )}
        </section>
      ))}
    </div>
  );
}
