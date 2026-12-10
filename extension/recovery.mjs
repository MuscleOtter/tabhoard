import { libraryIndex } from "./model.mjs";

const prefix = "receipt/";
const runKey = (id) => prefix + id;
const entryKey = (id, i) => "entry/" + id + "/" + i;

export async function profileKey(api) {
  let { profileKey: key } = await api.storage.local.get("profileKey");
  if (!key) {
    key = crypto.randomUUID();
    await api.storage.local.set({ profileKey: key });
  }
  return key;
}

export async function startReceipt(api, destination) {
  const run = {
    schema: "tabhoard-receipt-v1",
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    profileKey: await profileKey(api),
    destination,
    state: "saving",
    count: 0,
  };
  await api.storage.local.set({ [runKey(run.id)]: run });
  return run;
}

export async function createRecorded(api, run, details) {
  const key = entryKey(run.id, run.count++);
  // A durable intent identifies the uncertainty window between Chrome creating a node and returning its ID.
  await api.storage.local.set({
    [runKey(run.id)]: run,
    [key]: { intent: details },
  });
  const node = await api.bookmarks.create(details);
  const entry = {
    id: node.id,
    parentId: node.parentId,
    title: node.title,
    dateAdded: node.dateAdded,
  };
  if ("url" in node) entry.url = node.url;
  await api.storage.local.set({ [key]: entry });
  return node;
}

export async function endReceipt(api, run, state) {
  run.state = state;
  await api.storage.local.set({ [runKey(run.id)]: run });
}

export async function runs(api) {
  const keys = (await api.storage.local.getKeys()).filter((k) =>
    k.startsWith(prefix),
  );
  const entries = await api.storage.local.get(keys);
  return Object.values(entries).sort((a, b) => b.at.localeCompare(a.at));
}

export async function receipt(api, id) {
  const key = runKey(id);
  const run = (await api.storage.local.get(key))[key];
  if (!run) throw Error("Save receipt is unavailable.");
  const keys = Array.from({ length: run.count }, (_, i) => entryKey(id, i));
  const items = await api.storage.local.get(keys);
  return { ...run, entries: keys.map((k) => items[k] || { intent: null }) };
}

function validateReceipt(doc) {
  if (
    doc?.schema !== "tabhoard-receipt-v1" ||
    !Array.isArray(doc.entries) ||
    !doc.destination?.id ||
    !doc.profileKey ||
    !doc.id ||
    doc.entries.length !== doc.count
  )
    throw Error("Invalid TabHoard receipt.");
  const seen = new Set();
  for (const item of doc.entries) {
    if (item && Object.hasOwn(item, "intent")) continue;
    if (
      !item ||
      typeof item.id !== "string" ||
      seen.has(item.id) ||
      typeof item.title !== "string" ||
      typeof item.parentId !== "string" ||
      !Number.isFinite(item.dateAdded) ||
      (Object.hasOwn(item, "url") && typeof item.url !== "string")
    )
      throw Error("Invalid receipt entry.");
    seen.add(item.id);
  }
}

async function liveNode(api, id) {
  // A missing ID is benign. Permission and storage failures still surface through the tree read.
  return (
    await api.bookmarks.get(id).catch(async () => {
      await api.bookmarks.getTree();
      return [];
    })
  )[0];
}

export async function undo(api, doc, { apply = false, imported = false } = {}) {
  validateReceipt(doc);
  if (!imported && doc.profileKey !== (await profileKey(api)))
    throw Error("This receipt belongs to another extension installation.");
  return navigator.locks.request("tabhoard-bookmark-writes", async () => {
    const index = libraryIndex(await api.bookmarks.getTree());
    const dest = index.folders.find((f) => f.id === doc.destination.id);
    if (!dest || dest.path !== doc.destination.path)
      throw Error("The original destination no longer matches this profile.");
    const result = {
      bookmarks: 0,
      folders: 0,
      missing: 0,
      conflicts: 0,
      uncertain: 0,
      items: [],
    };
    const removable = new Set();
    for (const item of [...doc.entries].reverse()) {
      if (Object.hasOwn(item, "intent")) {
        result.uncertain++;
        continue;
      }
      const node = await liveNode(api, item.id);
      if (!node) {
        result.missing++;
        continue;
      }
      const isFolder = !Object.hasOwn(item, "url");
      let match =
        !node.unmodifiable &&
        !node.folderType &&
        node.dateAdded === item.dateAdded &&
        node.title === item.title &&
        node.parentId === item.parentId &&
        node.url === item.url;
      // A later move of an enclosing folder must also preserve its contents.
      const parent = isFolder ? node : await liveNode(api, node.parentId);
      match = match && parent?.parentId === dest.id;
      if (match && isFolder) {
        const children = await api.bookmarks.getChildren(node.id);
        match = children.every((c) => removable.has(c.id));
      }
      if (!match) {
        result.conflicts++;
        continue;
      }
      if (apply) {
        // remove() rejects a nonempty folder, including one populated during this operation.
        await api.bookmarks.remove(node.id);
      }
      removable.add(node.id);
      result[isFolder ? "folders" : "bookmarks"]++;
      result.items.push({
        title: node.title,
        kind: isFolder ? "folder" : "bookmark",
        id: node.id,
      });
    }
    return result;
  });
}
