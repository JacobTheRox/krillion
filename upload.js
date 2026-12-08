// Uploading a library bundle (the file the Library Manager saves) from a browser.  It speaks to the same
// admin endpoints as the Library Manager's own uploader and works the same way (see libman/upload.py):
// the free Cloudflare plan allows only about 100,000 database rows to be written per day, so this page first
// READS the rows the server holds (cheap), compares them with the rows in the file and sends only the
// differences.  If an upload is interrupted, run it again and it carries on from where it stopped.

export class UploadError extends Error {}

export const API = 2;                       // the admin protocol; the server must report the same number
export const FORMAT = 2;                    // the bundle format
export const APPLY_BYTES = 300_000;         // text per request
export const APPLY_ROWS = 60;               // rows per request
export const DELETE_ROWS = 400;             // row numbers per request when deleting
export const FREE_DAILY_WRITES = 100_000;
export const PARTS = ["pages", "index", "lists"];

export function checkBundle(bundle) {
  if (!bundle || typeof bundle !== "object" || !PARTS.every((p) => bundle[p] && typeof bundle[p] === "object") || !bundle.id || !bundle.stats) {
    throw new UploadError("This does not look like a bundle saved by the Library Manager.");
  }
  if (bundle.format !== FORMAT) {
    throw new UploadError("This bundle was saved by an older Library Manager. Save it again with version 1.1.1 or later.");
  }
  return bundle;
}

/** [rows to store, row keys to delete]: only what differs between the server's rows and the bundle's. */
export function diffRows(bundle, known) {
  const put = {}, gone = {};
  for (const part of PARTS) {
    const old = known[part] || {};
    put[part] = Object.fromEntries(Object.entries(bundle[part]).filter(([key, text]) => old[key] !== text));
    gone[part] = Object.keys(old).filter((key) => !(key in bundle[part]));
  }
  return [put, gone];
}

/** Rows the server will write: one per stored row, one per deleted row, and a few bookkeeping rows. */
export function estimateWrites(put, gone) {
  return PARTS.reduce((sum, p) => sum + Object.keys(put[p]).length + gone[p].length, 0) + 8;
}

const byKey = (part) => (a, b) => (part === "lists" ? (a < b ? -1 : a > b ? 1 : 0) : Number(a) - Number(b));

function* batches(put, gone) {
  for (const part of PARTS) {
    let batch = {}, size = 0, count = 0;
    for (const key of Object.keys(put[part]).sort(byKey(part))) {
      const text = put[part][key];
      if (count && (size + text.length > APPLY_BYTES || count >= APPLY_ROWS)) { yield { put: { [part]: batch } }; batch = {}; size = 0; count = 0; }
      batch[key] = text; size += text.length; count += 1;
    }
    if (count) yield { put: { [part]: batch } };
  }
  for (const part of [...PARTS].reverse()) {          // lists first, then the index, then the pages they pointed to
    for (let start = 0; start < gone[part].length; start += DELETE_ROWS) yield { del: { [part]: gone[part].slice(start, start + DELETE_ROWS) } };
  }
}

export async function uploadBundle({ fetchFn, base, token, bundle, progress = () => {} }) {
  checkBundle(bundle);
  base = base.replace(/\/+$/, "");
  const call = async (method, path, payload) => {
    let reply;
    try {
      reply = await fetchFn(base + path, {
        method,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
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
        ? " This looks like Cloudflare's free daily limit on database rows. Nothing is lost: upload again after midnight UTC and it carries on from where it stopped." : "";
      throw new UploadError(`The server refused the request (${reply.status}): ${text}.${hint}`);
    }
    return body;
  };

  progress("Asking the server what it holds…");
  const info = await call("GET", "/admin/library");
  if (info.api !== API) {
    throw new UploadError("The game server runs an older version than this page (it needs the server code from version 1.1.1 or later). Deploy the new server first (see SETUP.md, 'Upgrading').");
  }

  // A browser has nowhere to keep a copy between visits, so the server's rows are always read first.
  const known = { pages: {}, index: {}, lists: {} };
  for (const part of PARTS) {
    let after = null;
    do {
      const reply = await call("POST", "/admin/library/export", { part, after });
      for (const [key, text] of reply.rows || []) known[part][String(key)] = text;
      progress(`Reading what the server holds… ${PARTS.reduce((n, p) => n + Object.keys(known[p]).length, 0).toLocaleString("en-GB")} rows so far.`);
      after = reply.next ?? null;
    } while (after !== null);
  }

  const [put, gone] = diffRows(bundle, known);
  const stored = PARTS.reduce((n, p) => n + Object.keys(put[p]).length, 0);
  const deleted = PARTS.reduce((n, p) => n + gone[p].length, 0);
  const summary = { version: bundle.version, entries: bundle.stats.entries, lists: bundle.stats.lists, stored, deleted, rowsWritten: 0, nothing: false };
  if (info.state === "ready" && !stored && !deleted) {
    progress("The server already holds exactly this library; nothing to send.");
    return { ...summary, nothing: true };
  }
  const writes = estimateWrites(put, gone);
  if (writes > FREE_DAILY_WRITES * 0.8) {
    progress(`Heads-up: this upload writes about ${writes.toLocaleString("en-GB")} database rows, close to or above the free plan's daily allowance of about ${FREE_DAILY_WRITES.toLocaleString("en-GB")}. If it stops part-way, run it again later: it carries on from where it stopped.`);
  }
  progress(`Sending ${stored.toLocaleString("en-GB")} changed rows${deleted ? ` and deleting ${deleted.toLocaleString("en-GB")}` : ""}…`);

  let opened = false;
  try {
    await call("POST", "/admin/library/begin", { base: info.id, id: bundle.id, format: FORMAT, pageSize: bundle.pageSize, buckets: bundle.buckets });
    opened = true;
    const all = [...batches(put, gone)];
    let number = 0;
    for (const batch of all) {
      number += 1;
      progress(`Sending batch ${number} of ${all.length}…`);
      const reply = await call("POST", "/admin/library/apply", { id: bundle.id, ...batch });
      summary.rowsWritten += Number(reply.rowsWritten) || 0;
    }
    progress("Switching the server to the new library…");
    await call("POST", "/admin/library/commit", { id: bundle.id, version: bundle.version, entries: bundle.stats.entries, forms: bundle.stats.forms, lists: bundle.stats.lists, built: bundle.built });
  } catch (error) {
    if (opened && error instanceof UploadError) error.message += "\n\nThe upload stopped part-way. Rows already sent are kept: upload again (after midnight UTC if it was the daily limit) and it carries on from where it stopped.";
    throw error;
  }
  return summary;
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
