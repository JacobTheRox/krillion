import { SERVER_URL } from "./config.js";
import { testConnection, UploadError, uploadBundle } from "./upload.js";

const $ = (id) => document.getElementById(id);
$("server").value = SERVER_URL;
$("origin").textContent = window.location.origin;
const log = (text, bad = false) => {
  const line = document.createElement("div");
  line.textContent = text;
  if (bad) line.className = "bad";
  $("log").prepend(line);
};
const busy = (on) => { for (const id of ["test", "upload"]) $(id).disabled = on; };

$("test").addEventListener("click", async () => {
  busy(true);
  try { log(await testConnection((...a) => fetch(...a), $("server").value.trim())); } catch (e) { log(e.message, true); }
  busy(false);
});

$("upload").addEventListener("click", async () => {
  const file = $("file").files[0];
  if (!file) return log("Choose the bundle.json file saved by the Library Manager first.", true);
  if (!$("token").value.trim()) return log("Enter the admin token first.", true);
  busy(true);
  try {
    const bundle = JSON.parse(await file.text());
    const result = await uploadBundle({
      fetchFn: (...a) => fetch(...a), base: $("server").value.trim(), token: $("token").value.trim(), bundle, progress: (m) => log(m),
    });
    log(`Done. Version ${bundle.version}: ${result.entries} words and ${result.lists} lists are now live.` +
      (result.missing.length ? ` (${result.missing.length} list row(s) named words the server did not have and were ignored.)` : ""));
  } catch (e) {
    log(e instanceof UploadError ? e.message : `Could not read or send the file: ${e.message}`, true);
  }
  busy(false);
});
