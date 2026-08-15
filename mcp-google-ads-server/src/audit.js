// Append-only audit trail for every Google Ads mutate this server performs.
//
// The intent record is written BEFORE the API call and a failure to write it
// aborts the mutate. That ordering is the whole point: a write we cannot
// account for afterwards must not happen at all. The outcome record is written
// after and only warns on failure — by then the money decision is already made,
// and throwing would just hide a successful mutate behind a disk error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function logPath() {
  return (
    (process.env.MCP_AUDIT_LOG_PATH || "").trim() ||
    path.resolve(__dirname, "../audit/mutations.jsonl")
  );
}

function append(record) {
  const file = logPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(record)}\n`, "utf8");
}

// Returns an id that ties the intent record to its outcome record.
export function auditIntent({ tool, service, operations, validateOnly }) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    append({
      id,
      ts: new Date().toISOString(),
      phase: "intent",
      tool,
      service,
      validate_only: validateOnly,
      operations,
    });
  } catch (e) {
    throw new Error(
      `Refusing to mutate: the audit log could not be written (${e.message}). ` +
        `Fix MCP_AUDIT_LOG_PATH or its directory permissions and retry.`,
    );
  }
  return id;
}

export function auditOutcome(id, { ok, result, error }) {
  try {
    append({
      id,
      ts: new Date().toISOString(),
      phase: "outcome",
      ok,
      ...(result ? { result } : {}),
      ...(error ? { error: String(error) } : {}),
    });
  } catch (e) {
    console.error(`[audit] outcome for ${id} could not be written: ${e.message}`);
  }
}
