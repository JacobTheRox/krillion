// Uploading a library bundle (the file the Library Manager saves) from a browser.  It speaks to the same
// admin endpoints as the Library Manager's own uploader, in the same staged way: nothing goes live until
// the final commit, so an interrupted upload does no harm.

export class UploadError extends Error {}

export const LEXICON_CHUNK = 800;
export const LIST_CHUNK = 3000;
export const FREE_DAILY_WRITES = 100_000;

export function estimateWrites(bundle) {
  const forms = bundle.lexicon.reduce((sum, e) => sum + (e.a || []).length + 1, 0);
  const rows = bundle.lists.reduce((sum, l) => sum + (l.entries || l.forms || []).length, 0);
  return forms * 3 + bundle.lexicon.length * 2 + rows * 2;
}

export function checkBundle(bundle) {
  if (!bundle || typeof bundle !== "object" || !Array.isArray(bundle.lexicon) || !Array.isArray(bundle.lists)) {
    throw new UploadError("This does not look like a bundle saved by the Library Manager (no lexicon and lists found).");
  }
  return bundle;
}

export async function uploadBundle({ fetchFn, base, token, bundle, progress = () => {} }) {
  checkBundle(bundle);
  base = base.replace(/\/+$/, "");
  const post = async (path, payload) => {
    let reply;
    try {
      reply = await fetchFn(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new UploadError(`Could not reach the server at ${base}. If the address is right, this page's own address is probably missing from ALLOWED_ORIGINS in wrangler.toml.`);
    }
    let body = {};
    try { body = await reply.json(); } catch { /* not JSON */ }
    if (reply.status === 401) throw new UploadError("The server did not accept the admin token.");
    if (reply.status === 429) throw new UploadError(`Too many failed attempts from this address; try again in about ${Math.ceil((body.retryAfter || 600) / 60)} minutes.`);
    if (!reply.ok) {
      const text = String(body.message || body.error || reply.status);
      const hint = /exceeded|limit|quota/i.test(text)
        ? " This looks like Cloudflare's free daily limit on database writes. Nothing was switched on; try again after midnight UTC." : "";
      throw new UploadError(`The server refused the request (${reply.status}): ${text}.${hint}`);
    }
    return body;
  };

  const writes = estimateWrites(bundle);
  if (writes > FREE_DAILY_WRITES * 0.8) {
    progress(`Heads-up: this upload needs roughly ${writes.toLocaleString("en-GB")} database writes, close to or above the free plan's daily allowance of about ${FREE_DAILY_WRITES.toLocaleString("en-GB")}. If it stops part-way, nothing goes live.`);
  }
  progress("Opening an upload…");
  const { gen } = await post("/admin/library/begin", { version: bundle.version });
  for (let start = 0; start < bundle.lexicon.length; start += LEXICON_CHUNK) {
    const chunk = bundle.lexicon.slice(start, start + LEXICON_CHUNK);
    progress(`Sending words ${start + 1}–${start + chunk.length} of ${bundle.lexicon.length}…`);
    await post("/admin/library/lexicon", { gen, start, entries: chunk });
  }
  const missing = [];
  let number = 0;
  for (const list of bundle.lists) {
    number += 1;
    const isForms = list.kind === "forms";
    const meta = { id: list.id, name: list.name, difficulty: list.difficulty, alternatorEligible: list.alternatorEligible,
      ...(isForms ? { kind: "forms", source: list.source || null } : {}) };
    const rows = isForms ? (list.forms || []) : list.entries;
    let first = true;
    for (let start = 0; start < Math.max(rows.length, 1); start += LIST_CHUNK) {
      progress(`Sending list ${number} of ${bundle.lists.length}: ${list.name}…`);
      const chunk = rows.slice(start, start + LIST_CHUNK);
      const reply = await post("/admin/library/list", { gen, list: meta, first, ...(isForms ? { forms: chunk } : { entries: chunk }) });
      missing.push(...(reply.missing || []));
      first = false;
    }
  }
  progress("Switching the server to the new library…");
  const summary = await post("/admin/library/commit", { gen, version: bundle.version });
  return { ...summary, missing };
}

/** Is the server reachable from this page, and is this page allowed to talk to it? */
export async function testConnection(fetchFn, base) {
  base = base.replace(/\/+$/, "");
  let reply;
  try { reply = await fetchFn(base + "/api/health"); } catch {
    throw new UploadError(`This page cannot reach ${base}. Check the address, and that this page's address is listed in ALLOWED_ORIGINS in wrangler.toml (then run "npx wrangler deploy").`);
  }
  const body = await reply.json().catch(() => ({}));
  if (!body.ok) throw new UploadError("That address answered, but it does not look like the Krillion server.");
  return "The server is up and this page is allowed to talk to it.";
}
