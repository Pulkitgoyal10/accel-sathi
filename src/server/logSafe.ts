import "server-only";

const SENSITIVE_KEYS = new Set([
  "gstin",
  "udyam",
  "pan",
  "aadhaar",
  "password",
  "secret",
  "token",
  "authorization",
  "cookie",
  "email",
  "phone",
  "mobile",
  "body",
  "requestbody",
  "reqbody",
]);

/**
 * Redacts 9+ digit runs, phone numbers, and potential IDs from string.
 */
function redactString(str: string): string {
  return str
    // A failed database query's message ends with its parameter values (tokens, addresses): drop them all.
    .replace(/\bparams:[\s\S]*$/, "params: [REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/\+91[\s-]?\d{5}[\s-]?\d{5}\b/g, "[REDACTED_PHONE]")
    .replace(/\b\d{9,}\b/g, "[REDACTED_NUMBER]")
    .replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/gi, "[REDACTED_GSTIN]")
    .replace(/\bUDYAM-[A-Z]{2}-\d{2}-\d{7}\b/gi, "[REDACTED_UDYAM]");
}

/**
 * Recursively redacts sensitive keys and 9+ digit runs from an object.
 */
export function sanitizeMeta(obj: unknown, depth = 0): unknown {
  if (depth > 5) return "[DEPTH_LIMIT]";
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === "string") {
    return redactString(obj);
  }

  if (typeof obj === "number" || typeof obj === "boolean") {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeMeta(item, depth + 1));
  }

  if (typeof obj === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = sanitizeMeta(val, depth + 1);
      }
    }
    return sanitized;
  }

  return "[UNSUPPORTED_TYPE]";
}

export interface DecisionOutcome {
  ruleId: string;
  ruleVersion: string;
  productId?: string;
  decision: string;
}

export interface DecisionTrace {
  traceId: string;
  route: string;
  outcomes: DecisionOutcome[];
}

/** Keeps only characters that appear in IDs, UUIDs, routes and rule codes; anything else is dropped. */
function safeToken(value: string): string {
  return String(value).replace(/[^A-Za-z0-9_./:-]/g, "").slice(0, 64);
}

/**
 * Safe logger that strictly protects PII and NEVER logs request bodies.
 */
export const logSafe = {
  info(message: string, meta?: Record<string, unknown>): void {
    const sanitizedMsg = redactString(message);
    const sanitizedMeta = meta ? sanitizeMeta(meta) : undefined;
    if (sanitizedMeta) {
      console.log(`[INFO] ${sanitizedMsg}`, sanitizedMeta);
    } else {
      console.log(`[INFO] ${sanitizedMsg}`);
    }
  },

  warn(message: string, meta?: Record<string, unknown>): void {
    const sanitizedMsg = redactString(message);
    const sanitizedMeta = meta ? sanitizeMeta(meta) : undefined;
    if (sanitizedMeta) {
      console.warn(`[WARN] ${sanitizedMsg}`, sanitizedMeta);
    } else {
      console.warn(`[WARN] ${sanitizedMsg}`);
    }
  },

  error(message: string, error?: unknown, meta?: Record<string, unknown>): void {
    const sanitizedMsg = redactString(message);
    const sanitizedMeta = meta ? sanitizeMeta(meta) : {};
    const errMsg = error instanceof Error ? redactString(error.message) : String(error ?? "");
    console.error(`[ERROR] ${sanitizedMsg} — ${errMsg}`, sanitizeMeta(sanitizedMeta));
  },

  /**
   * Logs a decision trace: rule codes only. No reason text, no profile values, no identifiers.
   * Only the allowlisted fields below are ever written, whatever the caller passes.
   */
  decision(trace: DecisionTrace): void {
    const line = {
      traceId: safeToken(trace.traceId),
      route: safeToken(trace.route),
      outcomes: trace.outcomes.slice(0, 100).map((o) => ({
        ruleId: safeToken(o.ruleId),
        ruleVersion: safeToken(o.ruleVersion),
        productId: o.productId === undefined ? undefined : safeToken(o.productId),
        decision: safeToken(o.decision),
      })),
    };
    console.log(`[DECISION] ${JSON.stringify(line)}`);
  },

  /** One line per Ask Sathi turn: IDs, tool names and guard codes. Never message or reply text. */
  agentTurn(turn: { traceId: string; intent: string; tools: string[]; guards: string[]; source: string; failed: boolean }): void {
    const line = {
      traceId: safeToken(turn.traceId),
      intent: safeToken(turn.intent),
      tools: turn.tools.slice(0, 8).map(safeToken),
      guards: turn.guards.slice(0, 16).map(safeToken),
      source: safeToken(turn.source),
      failed: turn.failed === true,
    };
    console.log(`[AGENT] ${JSON.stringify(line)}`);
  },

  /**
   * Logs API request metadata. NEVER logs request body.
   */
  request(method: string, pathname: string, statusCode: number, durationMs?: number): void {
    console.log(
      `[HTTP] ${method.toUpperCase()} ${pathname} -> ${statusCode}${
        durationMs !== undefined ? ` (${durationMs}ms)` : ""
      }`
    );
  },
};
