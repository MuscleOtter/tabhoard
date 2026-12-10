import { capture, saveBookmarks } from "./browser.mjs";
import { classifySave, libraryIndex, serialize, webURL } from "./model.mjs";

import { workbook } from "./xlsx.mjs";

const el = (id) => document.getElementById(id);
const make = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};
const launchWindow = new URLSearchParams(location.search).get("window");
const pageSize = 35;
let snapshot,
  selection = new Set(),
  activeFolder = null,
  page = 0,
  matches = [],
  editRows = [];
let busy = false,
  destinations = [],
  pending = [];
const status = (message) => {
  el("status").textContent = message;
};
const selected = () => snapshot.records.filter((row) => selection.has(row.id));

function remember() {
  try {
    sessionStorage.setItem(
      "draft",
      JSON.stringify({ snapshot, selected: [...selection] }),
    );
  } catch {
    sessionStorage.removeItem("draft");
    status(
      "This preview is available until the page reloads. Export a JSON copy to keep it.",
    );
  }
}

function setBusy(value) {
  busy = value;
  el("workspace").inert = value;
  el("capture-form").inert = value;
  if (value) document.body.setAttribute("aria-busy", "true");
  else document.body.removeAttribute("aria-busy");
}

function folderButton(label, count, folder) {
  const button = make("button", label);
  button.append(make("small", String(count)));
  button.setAttribute("aria-pressed", String(activeFolder === folder));
  button.onclick = () => {
    activeFolder = folder;
    page = 0;
    render();
    buttonFocus();
  };
  return button;
}

function buttonFocus() {
  const buttons = [...el("folders").children];
  buttons
    .find((b) => b.getAttribute("aria-pressed") === "true")
    ?.focus({ preventScroll: true });
}

function renderSelection() {
  const count = matches.filter((row) => selection.has(row.id)).length;
  el("select-visible").checked = matches.length > 0 && count === matches.length;
  el("select-visible").indeterminate = count > 0 && count < matches.length;
  el("select-visible").disabled = !matches.length;
  el("selection").textContent =
    selection.size +
    " of " +
    snapshot.records.length +
    " tabs selected across all folders";
  el("output").disabled = !selection.size || !el("format").value;
}

function render() {
  if (!snapshot) return;
  el("workspace").hidden = false;
  const counts = new Map();
  for (const r of snapshot.records)
    counts.set(r.proposedFolder[0], (counts.get(r.proposedFolder[0]) || 0) + 1);
  if (!counts.has(activeFolder)) activeFolder = null;
  el("folders").replaceChildren(
    folderButton("All tabs", snapshot.records.length, null),
    ...[...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([f, n]) => folderButton(f, n, f)),
  );
  const picker = el("compact-folders");
  picker.replaceChildren(
    new Option("All tabs (" + snapshot.records.length + ")", ""),
    ...[...counts].map(([f, n]) => new Option(f + " (" + n + ")", f)),
  );
  picker.value = activeFolder ?? "";
  el("summary").textContent =
    snapshot.records.length +
    " tabs · " +
    snapshot.windows.length +
    " windows · " +
    counts.size +
    " proposed folders";
  el("list-title").textContent = activeFolder ?? "All tabs";
  el("rename").hidden = activeFolder === null;
  const q = el("search").value.toLocaleLowerCase().trim();
  matches = snapshot.records.filter(
    (r) =>
      (activeFolder === null || r.proposedFolder[0] === activeFolder) &&
      [r.title, r.url, r.proposedFolder[0], r.window, r.group].some((v) =>
        v?.toLocaleLowerCase().includes(q),
      ),
  );
  page = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  el("matches").textContent = "(" + matches.length + ")";
  const rows = matches
    .slice(page * pageSize, (page + 1) * pageSize)
    .map((row) => {
      const item = make("div");
      item.className = "row";
      const check = make("input");
      check.type = "checkbox";
      check.checked = selection.has(row.id);
      check.setAttribute(
        "aria-label",
        "Select " + (row.title || row.url || row.id),
      );
      check.onchange = () => {
        if (check.checked) selection.add(row.id);
        else selection.delete(row.id);
        remember();
        renderSelection();
      };
      const info = make("div");
      const title = make("strong", row.title || row.url || "Untitled tab");
      title.title = [row.title, row.url].filter(Boolean).join("\n");
      const detail = make(
        "span",
        [webURL(row.url)?.hostname, row.reason].filter(Boolean).join(" · "),
      );
      detail.className = "details";
      info.append(title, detail);
      const folder = make("button", row.proposedFolder[0]);
      folder.setAttribute(
        "aria-label",
        "Change folder for " + (row.title || row.id),
      );
      folder.onclick = () => edit([row], "Change folder");
      const where = make(
        "span",
        row.window.replace("Window ", "W") +
          " / " +
          (row.index + 1) +
          (row.pinned ? " · pinned" : ""),
      );
      where.className = "where";
      where.title = row.window + ", position " + (row.index + 1);
      item.append(check, info, where, folder);
      return item;
    });
  el("rows").replaceChildren(
    ...(rows.length
      ? rows
      : [
          make(
            "p",
            snapshot.records.length
              ? "No matching tabs."
              : "No tabs in this capture.",
          ),
        ]),
  );
  el("page").textContent = matches.length
    ? page * pageSize +
      1 +
      "–" +
      Math.min((page + 1) * pageSize, matches.length) +
      " of " +
      matches.length
    : "0 tabs";
  el("prev").disabled = !page;
  el("next").disabled = (page + 1) * pageSize >= matches.length;
  renderSelection();
}

function edit(rows, title) {
  editRows = rows;
  el("edit-title").textContent = title;
  el("folder-name").value = rows[0].proposedFolder[0];
  el("names").replaceChildren(
    ...[...new Set(snapshot.records.map((r) => r.proposedFolder[0]))].map(
      (name) => new Option(name, name),
    ),
  );
  el("edit-dialog").showModal();
  el("folder-name").select();
}
el("rename").onclick = () =>
  edit(
    snapshot.records.filter((r) => r.proposedFolder[0] === activeFolder),
    "Rename folder for all its tabs",
  );
el("cancel-edit").onclick = () => el("edit-dialog").close();
el("edit-form").onsubmit = (event) => {
  event.preventDefault();
  const name = el("folder-name").value.trim();
  if (!name) return;
  const renamingGroup =
    editRows.length ===
      snapshot.records.filter((r) => r.proposedFolder[0] === activeFolder)
        .length && editRows.every((r) => r.proposedFolder[0] === activeFolder);
  for (const r of editRows) {
    r.proposedFolder = [name];
    r.reason = "Your folder choice";
  }
  if (renamingGroup) activeFolder = name;
  el("edit-dialog").close();
  remember();
  render();
};

el("capture-form").onsubmit = async (event) => {
  event.preventDefault();
  if (busy) return;
  const withGroups = el("groups").checked;
  setBusy(true);
  try {
    const permissions = withGroups ? ["tabs", "tabGroups"] : ["tabs"];
    if (!(await chrome.permissions.request({ permissions })))
      throw Error(
        "Capture access was declined. You can try again with group names unchecked.",
      );
    const next = await capture(
      chrome,
      el("scope").value === "all" ? null : Number(launchWindow),
      withGroups,
    );
    snapshot = next;
    selection = new Set(next.records.map((r) => r.id));
    page = 0;
    activeFolder = null;
    el("search").value = "";
    status(next.warnings.join(" "));
    remember();
    render();
  } catch (e) {
    status(e.message);
  } finally {
    setBusy(false);
  }
};

el("compact-folders").onchange = (e) => {
  activeFolder = e.target.value || null;
  page = 0;
  render();
};
el("search").oninput = () => {
  page = 0;
  render();
};
el("prev").onclick = () => {
  page--;
  render();
};
el("next").onclick = () => {
  page++;
  render();
};
el("select-visible").onchange = (event) => {
  for (const r of matches) {
    if (event.target.checked) selection.add(r.id);
    else selection.delete(r.id);
  }
  remember();
  render();
};

function downloadSelected(choice) {
  const rows = selected(),
    format = choice === "sheets" ? "csv" : choice;
  const types = {
    html: "text/html",
    csv: "text/csv",
    json: "application/json",
  };
  const blob =
    format === "xlsx"
      ? workbook(rows)
      : new Blob([serialize(snapshot, rows, format)], {
          type: types[format] + ";charset=utf-8",
        });
  const url = URL.createObjectURL(blob);
  const link = make("a");
  link.href = url;
  link.download =
    "tabhoard-" + snapshot.capturedAt.replace(/[:.]/g, "-") + "." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  const omitted =
    format === "html" ? rows.filter((r) => !webURL(r.url)).length : 0;
  status(
    "Prepared " +
      format.toUpperCase() +
      " download with " +
      (rows.length - omitted) +
      " entries." +
      (omitted ? " " + omitted + " archive-only tabs omitted." : "") +
      (choice === "sheets"
        ? " In Google Sheets, choose File → Import → Upload. To create a Sheet directly, choose Google Sheets in the skill."
        : ""),
  );
}

el("format").onchange = renderSelection;
el("output").onclick = () => {
  const choice = el("format").value;
  if (choice === "bookmark") prepareSave();
  else {
    try {
      downloadSelected(choice);
    } catch (e) {
      status(e.message);
    }
  }
};
async function prepareSave() {
  if (busy) return;
  setBusy(true);
  try {
    if (!(await chrome.permissions.request({ permissions: ["bookmarks"] })))
      throw Error(
        "Bookmark access was declined. Your preview is still available to export.",
      );
    const { folders, urls } = libraryIndex(await chrome.bookmarks.getTree());
    if (!folders.length)
      throw Error("This profile has no writable bookmark locations.");
    destinations = folders;
    pending = selected();
    const plan = classifySave(pending, urls);
    el("destination").replaceChildren(
      ...folders.map((f) => new Option(f.path, f.id)),
    );
    el("destination").value = (
      folders.find((f) => f.type === "other") || folders[0]
    ).id;
    el("save-counts").textContent =
      plan.add.length +
      " new · " +
      plan.saved +
      " already bookmarked · " +
      plan.repeated +
      " repeated · " +
      plan.archive +
      " archive only. For repeated URLs, the first selected occurrence supplies the folder.";
    el("confirm").disabled = !plan.add.length;
    el("save-dialog").showModal();
  } catch (e) {
    status(e.message);
  } finally {
    setBusy(false);
  }
}

el("confirm").onclick = async () => {
  if (busy) return;
  const location = destinations.find((f) => f.id === el("destination").value);
  if (!location) return;
  el("save-dialog").close();
  setBusy(true);
  let verified = 0;
  status("Saving bookmarks…");
  try {
    const result = await saveBookmarks(chrome, pending, location, (count) => {
      verified = count;
      if (count % 10 === 0) status("Verified " + count + " new bookmarks…");
    });
    status(
      "Saved " +
        result.created +
        " bookmarks under " +
        location.path +
        ". " +
        result.existing +
        " already saved, " +
        result.repeated +
        " repeated, " +
        result.archive +
        " archive only.",
    );
  } catch (e) {
    status(
      "Verified " +
        verified +
        " new bookmarks before saving stopped. " +
        e.message +
        " Retry to check the remaining links.",
    );
  } finally {
    setBusy(false);
  }
};

el("scope").querySelector("[value=current]").disabled =
  !launchWindow || !/^\d+$/.test(launchWindow);
try {
  const draft = JSON.parse(sessionStorage.getItem("draft"));
  if (draft) {
    snapshot = draft.snapshot;
    selection = new Set(draft.selected);
    render();
    status(["Restored the captured preview.", ...snapshot.warnings].join(" "));
  }
} catch {
  sessionStorage.removeItem("draft");
}

async function bridgeStatus() {
  const state = await chrome.runtime.sendMessage({ kind: "bridge-status" });
  el("bridge").textContent = state.connected
    ? "Disconnect skill"
    : "Connect skill…";
  return state.connected;
}
el("setup-cmd").textContent = "tabhoard setup " + chrome.runtime.id;
el("bridge").onclick = async () => {
  if (await bridgeStatus()) {
    await chrome.runtime.sendMessage({ kind: "disconnect" });
    await bridgeStatus();
    status("Skill disconnected.");
  } else el("bridge-dialog").showModal();
};
el("connect").onclick = async () => {
  const write = el("allow-save").checked;
  const permissions = ["tabs"];
  if (el("groups").checked) permissions.push("tabGroups");
  if (write) permissions.push("bookmarks");
  try {
    if (!(await chrome.permissions.request({ permissions })))
      throw Error("Connection access declined.");
    const reply = await chrome.runtime.sendMessage({ kind: "connect", write });
    if (reply.error) throw Error(reply.error);
    await bridgeStatus();
    status(
      "Skill connected. Run tabhoard capture from your terminal or ask your agent to capture your tabs.",
    );
  } catch (e) {
    status(e.message);
  }
  el("bridge-dialog").close();
};
bridgeStatus().catch((e) => status(e.message));

import "./manage.mjs";
window.addEventListener("tabhoard-load", (event) => {
  snapshot = event.detail;
  selection = new Set(snapshot.records.map((r) => r.id));
  activeFolder = null;
  page = 0;
  el("search").value = "";
  remember();
  render();
  status(["Latest scheduled preview.", ...snapshot.warnings].join(" "));
});
