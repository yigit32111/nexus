import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

export const baseline = JSON.parse(readFileSync(new URL("./virginia-history.json",import.meta.url),"utf8"));
export const filename = row => row.version + "_" + row.name + ".sql";
const reload = new Set(["20261229114054","20261229114104","20261229132409"]);

// Reconstruct ONLY the deployment wrappers observed in the Virginia ledger.
// Never rewrite a migration or remove arbitrary transaction/SQL statements.
export function storedDigest(version, source) {
  let body = source.replaceAll("\r\n","\n").trim();
  if (reload.has(version) || version === "20261229191034") {
    if (!body.startsWith("begin;\n") || !body.endsWith("\ncommit;")) return null;
    body = body.slice(7, -8).trim();
    if (reload.has(version)) {
      body = "set local lock_timeout = '3s';\n\n" + body + "\n\nNOTIFY pgrst, 'reload schema';";
    }
  }
  return createHash("sha256").update(body).digest("hex");
}

// Additional migrations must sort after the verified prefix. An archived
// Tokyo file never satisfies an active Virginia history entry.
export function auditVirginia(files, read) {
  const errors = [];
  const active = new Set(files.filter(name=>name.endsWith(".sql")));
  for (const row of baseline) {
    const file = filename(row);
    if (!active.delete(file)) errors.push("Missing Virginia migration: "+file);
    else if (storedDigest(row.version,read(file)) !== row.digest)
      errors.push("Applied Virginia migration changed: "+file);
  }
  for (const file of active) {
    if (file.slice(0,14) <= baseline.at(-1).version)
      errors.push("Unexpected migration inside Virginia history: "+file);
  }
  return errors;
}
