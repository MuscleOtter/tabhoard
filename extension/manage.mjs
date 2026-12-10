import { libraryIndex } from "./model.mjs";
import { runs, receipt, undo } from "./recovery.mjs";

const el = (id) => document.getElementById(id);
const status = (text) => {
  el("status").textContent = text;
};
let docs = [],
  active = null,
  external = false,
  revision = 0,
  scheduledFolders = [];
function download(value, name) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function reviewUndo() {
  const version = ++revision;
  active = docs[Number(el("saved-runs").value)] || null;
  el("undo-apply").disabled = true;
  el("get-receipt").disabled = !active;
  el("undo-items").replaceChildren();
  if (!active) {
    el("undo-summary").textContent =
      "No saved runs. You can open a receipt exported before uninstalling.";
    return;
  }
  try {
    const result = await undo(chrome, active, { imported: external });
    if (version !== revision) return;
    el("undo-summary").textContent =
      result.bookmarks +
      " bookmarks and " +
      result.folders +
      " empty folders match. " +
      result.conflicts +
      " changed, " +
      result.missing +
      " absent, " +
      result.uncertain +
      " uncertain.";
    el("undo-items").replaceChildren(
      ...result.items.map((i) => {
        const li = document.createElement("li");
        li.textContent = i.kind + " · " + i.title;
        return li;
      }),
    );
    el("undo-apply").disabled = !result.items.length;
  } catch (e) {
    if (version === revision) el("undo-summary").textContent = e.message;
  }
}
function setDocs(items, imported) {
  docs = items;
  external = imported;
  el("saved-runs").replaceChildren(
    ...docs.map(
      (doc, i) =>
        new Option(
          new Date(doc.at).toLocaleString() +
            " · " +
            (doc.destination?.path || "Unknown location") +
            " · " +
            doc.count +
            " entries",
          i,
        ),
    ),
  );
  return reviewUndo();
}
el("recovery").onclick = async () => {
  try {
    if (!(await chrome.permissions.request({ permissions: ["bookmarks"] })))
      throw Error("Bookmark access is required to compare a receipt.");
    const history = await runs(chrome);
    el("receipt-file").value = "";
    el("undo-dialog").showModal();
    await setDocs(
      await Promise.all(history.map((r) => receipt(chrome, r.id))),
      false,
    );
  } catch (e) {
    status(e.message);
  }
};
el("saved-runs").onchange = reviewUndo;
el("receipt-file").onchange = async () => {
  try {
    const file = el("receipt-file").files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    await setDocs(Array.isArray(data) ? data : [data], true);
  } catch (e) {
    await setDocs([], false);
    el("undo-summary").textContent = "Could not read receipt. " + e.message;
  }
};
el("get-receipt").onclick = () => {
  if (active) download(active, "tabhoard-undo-" + active.id + ".json");
};
el("undo-apply").onclick = async () => {
  const doc = active;
  if (!doc) return;
  el("undo-apply").disabled = true;
  try {
    const result = await undo(chrome, doc, { imported: external, apply: true });
    el("undo-dialog").close();
    status(
      "Undo removed " +
        result.bookmarks +
        " bookmarks and " +
        result.folders +
        " empty folders. " +
        result.conflicts +
        " changed items preserved.",
    );
  } catch (e) {
    el("undo-summary").textContent =
      e.message + " Reopen the receipt to check current state.";
  }
};

el("routine").onclick = async () => {
  el("installed-version").textContent = chrome.runtime.getManifest().version;
  const { routine, routineStatus, routineSnapshot } =
    await chrome.storage.local.get([
      "routine",
      "routineStatus",
      "routineSnapshot",
    ]);
  el("interval").value = String(routine?.minutes || 0);
  el("auto-save").checked = Boolean(routine?.destination);
  el("routine-destination").hidden = !routine?.destination;
  if (routine?.destination) {
    scheduledFolders = [routine.destination];
    el("routine-destination").replaceChildren(
      new Option(routine.destination.path, routine.destination.id),
    );
  }
  el("routine-summary").textContent = routineStatus
    ? new Date(routineStatus.at).toLocaleString() +
      " · " +
      routineStatus.message
    : "Choose a one-time cleanup or let Chrome check periodically while it is running.";
  el("last-preview").hidden = !routineSnapshot;
  el("backup-ready").checked = false;
  el("routine-dialog").showModal();
};
el("auto-save").onchange = async () => {
  const box = el("auto-save");
  if (!box.checked) {
    el("routine-destination").hidden = true;
    return;
  }
  try {
    if (!(await chrome.permissions.request({ permissions: ["bookmarks"] })))
      throw Error("Choose a preview routine or grant bookmark access.");
    scheduledFolders = libraryIndex(await chrome.bookmarks.getTree()).folders;
    if (!scheduledFolders.length) throw Error("No writable bookmark location.");
    el("routine-destination").replaceChildren(
      ...scheduledFolders.map((f) => new Option(f.path, f.id)),
    );
    el("routine-destination").value = (
      scheduledFolders.find((f) => f.type === "other") || scheduledFolders[0]
    ).id;
    el("routine-destination").hidden = false;
  } catch (e) {
    box.checked = false;
    el("routine-summary").textContent = e.message;
  }
};
el("set-routine").onclick = async () => {
  const minutes = Number(el("interval").value);
  try {
    if (
      minutes &&
      !(await chrome.permissions.request({ permissions: ["tabs"] }))
    )
      throw Error("Routine access was declined.");
    await navigator.locks.request("tabhoard-routine", async () => {
      if (!minutes) {
        if (chrome.alarms) await chrome.alarms.clear("tabhoard-review");
        await chrome.storage.local.remove([
          "routine",
          "routineSnapshot",
          "routineStatus",
        ]);
      } else {
        const destination = el("auto-save").checked
          ? scheduledFolders.find(
              (f) => f.id === el("routine-destination").value,
            )
          : null;
        if (el("auto-save").checked && !destination)
          throw Error("Choose a writable location.");
        await chrome.storage.local.set({ routine: { minutes, destination } });
        await chrome.alarms.create("tabhoard-review", {
          periodInMinutes: minutes,
        });
      }
    });
    el("routine-dialog").close();
    status(
      minutes
        ? "Scheduled " +
            (minutes === 1440 ? "daily" : "weekly") +
            " " +
            (el("auto-save").checked ? "bookmark saving." : "preview.")
        : "Routine turned off.",
    );
  } catch (e) {
    el("routine-summary").textContent = e.message;
  }
};
el("last-preview").onclick = async () => {
  const { routineSnapshot } = await chrome.storage.local.get("routineSnapshot");
  if (!routineSnapshot) return;
  el("routine-dialog").close();
  window.dispatchEvent(
    new CustomEvent("tabhoard-load", { detail: routineSnapshot }),
  );
};
el("get-backup").onclick = async () => {
  const list = await runs(chrome);
  download(
    await Promise.all(list.map((r) => receipt(chrome, r.id))),
    "tabhoard-recovery.json",
  );
  el("routine-summary").textContent =
    "Recovery download prepared. Check the file before removing TabHoard.";
};
el("uninstall").onclick = async () => {
  if ((await runs(chrome)).length && !el("backup-ready").checked) {
    el("routine-summary").textContent =
      "Export any recovery receipts you want to keep, then acknowledge before uninstalling.";
    return;
  }
  chrome.management.uninstallSelf({ showConfirmDialog: true }).catch((e) => {
    el("routine-summary").textContent = e.message;
  });
};

if (new URLSearchParams(location.search).has("options")) el("routine").click();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !el("routine-dialog").open) return;
  if (changes.routineSnapshot)
    el("last-preview").hidden = !changes.routineSnapshot.newValue;
  const latest = changes.routineStatus?.newValue;
  if (latest)
    el("routine-summary").textContent =
      new Date(latest.at).toLocaleString() + " · " + latest.message;
});
