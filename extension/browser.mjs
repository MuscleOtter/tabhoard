import { startReceipt, createRecorded, endReceipt } from "./recovery.mjs";
import { classifySave, libraryIndex, organize } from "./model.mjs";

async function observe(api, windowId, withGroups) {
  const windows = (
    await api.windows.getAll({ populate: true, windowTypes: ["normal"] })
  )
    .filter((w) => !w.incognito && (windowId === null || w.id === windowId))
    .sort((a, b) => a.id - b.id);
  const ids = new Set(windows.map((w) => w.id));
  const origin = api.runtime.getURL("");
  const groups = withGroups
    ? (await api.tabGroups.query({})).filter((g) => ids.has(g.windowId))
    : [];
  return windows.map((w) => ({
    id: w.id,
    groups: groups
      .filter((g) => g.windowId === w.id)
      .sort((a, b) => a.id - b.id)
      .map((g) => ({
        id: g.id,
        title: g.title || "",
        color: g.color,
        collapsed: g.collapsed,
      })),
    tabs: (w.tabs || [])
      .filter(
        (t) =>
          !t.incognito && !(t.url || t.pendingUrl || "").startsWith(origin),
      )
      .sort((a, b) => a.index - b.index)
      .map((t) => ({
        id: t.id,
        index: t.index,
        title: t.title || "",
        url: t.url || t.pendingUrl || null,
        pinned: t.pinned,
        active: t.active,
        groupId: t.groupId ?? -1,
      })),
  }));
}

export async function capture(api, windowId, withGroups) {
  const startedAt = new Date().toISOString();
  let before = await observe(api, windowId, withGroups);
  let after = await observe(api, windowId, withGroups);
  const warnings = [];
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    before = after;
    after = await observe(api, windowId, withGroups);
    if (JSON.stringify(before) !== JSON.stringify(after))
      warnings.push(
        "Tabs changed during capture. This preview uses the last observation.",
      );
  }
  if (windowId !== null && !after.length)
    throw Error(
      "The selected window is no longer available. Choose all windows or reopen TabHoard there.",
    );
  const snapshot = {
    version: 1,
    kind: "tabs",
    captureId: crypto.randomUUID(),
    startedAt,
    capturedAt: new Date().toISOString(),
    scope: windowId === null ? "all-regular-windows" : "launch-window",
    groupMetadata: withGroups,
    windows: [],
    groups: [],
    records: [],
    warnings,
  };
  let missingGroups = false;
  after.forEach((w, idx) => {
    const window = "Window " + (idx + 1);
    snapshot.windows.push({ key: window, ordinal: idx, sourceWindowId: w.id });
    const names = new Map(w.groups.map((g) => [g.id, g.title]));
    for (const g of w.groups)
      snapshot.groups.push({ ...g, key: w.id + "/" + g.id, window });
    for (const t of w.tabs) {
      const grouped = t.groupId >= 0;
      if (grouped && !names.has(t.groupId)) missingGroups = true;
      snapshot.records.push({
        id: "t" + (snapshot.records.length + 1),
        window,
        index: t.index,
        title: t.title,
        url: t.url,
        pinned: t.pinned,
        active: t.active,
        group: grouped ? (names.get(t.groupId) ?? null) : null,
        groupKey: grouped ? w.id + "/" + t.groupId : null,
        sourceTabId: t.id,
      });
    }
  });
  if (missingGroups)
    warnings.push(
      "Some group labels were unavailable. Original group identifiers are in JSON.",
    );
  organize(snapshot.records);
  return snapshot;
}

export async function saveBookmarks(api, records, destination, progress) {
  return navigator.locks.request("tabhoard-bookmark-writes", async () => {
    const index = libraryIndex(await api.bookmarks.getTree());
    const current = index.folders.find((f) => f.id === destination.id);
    if (!current || current.path !== destination.path)
      throw Error("Destination changed. Review the bookmark location again.");
    const plan = classifySave(records, index.urls);
    const folderCache = new Map();
    let created = 0;
    const run = plan.add.length ? await startReceipt(api, destination) : null;
    try {
      for (const row of plan.add) {
        // Recheck each address so a retry or an intervening external save can satisfy this item.
        const same = await api.bookmarks.search({ url: row.url });
        if (same.some((n) => n.url === row.url)) {
          plan.saved++;
          continue;
        }
        const name = row.proposedFolder[0];
        let folderId = folderCache.get(name);
        if (!folderId) {
          const matches = (
            await api.bookmarks.getChildren(destination.id)
          ).filter((n) => !n.url && n.title === name);
          if (matches.length > 1 || matches[0]?.unmodifiable)
            throw Error(
              "Ambiguous or read-only folder “" +
                name +
                "”. Choose another folder name.",
            );
          const folder =
            matches[0] ||
            (await createRecorded(api, run, {
              parentId: destination.id,
              title: name,
            }));
          folderId = folder.id;
          folderCache.set(name, folderId);
        }
        const [parent] = await api.bookmarks.get(folderId);
        if (parent.parentId !== destination.id || parent.title !== name)
          throw Error("A folder changed during saving. Review and retry.");
        const node = await createRecorded(api, run, {
          parentId: folderId,
          title: row.title || row.url,
          url: row.url,
        });
        const [check] = await api.bookmarks.get(node.id);
        if (
          check.parentId !== folderId ||
          check.url !== row.url ||
          check.title !== (row.title || row.url)
        ) {
          throw Error(
            "Chrome could not verify a new bookmark. Check the destination before retrying.",
          );
        }
        created++;
        progress(created);
      }
      if (run) await endReceipt(api, run, "complete");
      return {
        created,
        existing: plan.saved,
        repeated: plan.repeated,
        archive: plan.archive,
        runId: run?.id,
      };
    } catch (e) {
      if (run) await endReceipt(api, run, "interrupted");
      throw e;
    }
  });
}
