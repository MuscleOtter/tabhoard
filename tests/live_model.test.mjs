import test from "node:test";
import assert from "node:assert/strict";
import { capture } from "../extension/browser.mjs";
import {
  organize,
  classifySave,
  serialize,
  libraryIndex,
} from "../extension/model.mjs";
import { undo } from "../extension/recovery.mjs";

test("Equal-count replacement captures the later observation and reports ongoing movement", async () => {
  let count = 0;
  const api = {
    runtime: { getURL: () => "chrome-extension://fixture/" },
    windows: {
      async getAll() {
        const id = ++count;
        return [
          {
            id: 4,
            tabs: [
              {
                id,
                index: 0,
                title: "Kept",
                url: "https://example.org/" + id,
                pinned: true,
                active: true,
              },
            ],
          },
          {
            id: 7,
            incognito: true,
            tabs: [{ id: 9, url: "https://private.invalid" }],
          },
        ];
      },
    },
  };
  const data = await capture(api, null, false);
  assert.equal(count, 3);
  assert.equal(data.records.length, 1);
  assert.equal(data.records[0].sourceTabId, 3);
  assert.equal(data.warnings.length, 1);
});

test("Distinct purposes and repeated URLs survive exports, while saves deduplicate exact URLs", () => {
  const rows = [
    {
      id: "1",
      title: "=unsafe",
      url: "https://example.org/a#top",
      group: "Trip",
    },
    { id: "2", title: "Map", url: "https://example.org/a#top", group: "Study" },
    {
      id: "3",
      title: "Map",
      url: "https://example.org/a#next",
      group: "Study",
    },
    { id: "4", title: "Profile", url: "chrome://settings" },
  ].map((r, index) => ({ ...r, index, window: "W" }));
  organize(rows);
  const plan = classifySave(rows, new Set([rows[0].url]));
  assert.deepEqual(
    [plan.add.length, plan.repeated, plan.saved, plan.archive],
    [1, 1, 1, 1],
  );
  assert.deepEqual(
    rows.map((r) => r.proposedFolder[0]),
    ["Trip", "Study", "Study", "Archive only"],
  );
  assert.equal((serialize({}, rows, "html").match(/<DT><A /g) || []).length, 3);
  assert.match(serialize({}, rows, "csv"), /"'=unsafe"/);
  assert.equal(
    JSON.parse(serialize({ windows: [], groups: [] }, rows, "json")).records
      .length,
    4,
  );
});

test("500 ungrouped tabs get evidence-based suggestions without a personal taxonomy", () => {
  const rows = Array.from({ length: 500 }, (_, i) => ({
    title: ["Chair repair", "Garden guide", "Exam practice"][i % 3] + " " + i,
    url: "https://example.org/" + i,
  }));
  organize(rows);
  assert.equal(new Set(rows.map((r) => r.proposedFolder[0])).size, 3);
  assert(!rows.some((r) => r.proposedFolder[0] === "Review"));
});

test("Managed descendants can satisfy a match but cannot be selected as a destination", () => {
  const index = libraryIndex([
    {
      children: [
        {
          id: "root1",
          title: "Company",
          unmodifiable: "managed",
          children: [
            {
              id: "child",
              title: "Team",
              children: [{ url: "https://example.org" }],
            },
          ],
        },
        { id: "root2", title: "Personal" },
      ],
    },
  ]);
  assert.deepEqual(
    index.folders.map((f) => f.id),
    ["root2"],
  );
  assert(index.urls.has("https://example.org"));
});

test("Portable undo keeps newer edits and unrelated folder contents, even after reinstall", async () => {
  const dest = {
    id: "2",
    title: "Other Bookmarks",
    parentId: "0",
    folderType: "other",
  };
  const folder = { id: "10", title: "Trip", dateAdded: 1, parentId: "2" };
  const kept = {
    id: "11",
    title: "Edited by user",
    dateAdded: 2,
    parentId: "10",
    url: "https://example.org/one",
  };
  const removable = {
    id: "12",
    title: "Map",
    dateAdded: 3,
    parentId: "10",
    url: "https://example.org/two",
  };
  const later = {
    id: "13",
    title: "Later",
    dateAdded: 4,
    parentId: "10",
    url: "https://example.org/three",
  };
  const nodes = new Map(
    [dest, folder, kept, removable, later].map((n) => [n.id, n]),
  );
  const api = {
    bookmarks: {
      getTree: async () => [{ children: [dest] }],
      get: async (id) => (nodes.has(id) ? [nodes.get(id)] : []),
      getChildren: async (id) =>
        [...nodes.values()].filter((n) => n.parentId === id),
      remove: async (id) => nodes.delete(id),
    },
  };
  const doc = {
    schema: "tabhoard-receipt-v1",
    id: "run",
    profileKey: "previous",
    destination: { id: "2", path: "Other Bookmarks" },
    count: 4,
    entries: [
      folder,
      { ...kept, title: "Old title" },
      removable,
      { intent: { title: "Unknown result" } },
    ],
  };
  const preview = await undo(api, doc, { imported: true });
  assert.equal(nodes.size, 5);
  assert.equal(preview.bookmarks, 1);
  assert.equal(preview.conflicts, 2);
  assert.equal(preview.uncertain, 1);
  const applied = await undo(api, doc, { imported: true, apply: true });
  assert.equal(applied.bookmarks, 1);
  assert.deepEqual([...nodes.keys()], ["2", "10", "11", "13"]);
});
