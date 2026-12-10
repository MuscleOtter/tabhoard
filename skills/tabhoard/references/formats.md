# Offline export

Use Python 3.10 or newer. From the skill folder, run either command with a new output directory. Files stay on the host.

```sh
python3 scripts/export_links.py bookmarks.html bookmark-inventory
python3 scripts/export_links.py session.json tab-archive
```

For a bookmark source, use the browser’s **Export bookmarks** action to obtain UTF-8 Netscape bookmark HTML. The importer reads link occurrences and their enclosing H3/DL folder paths. Its generated IDs belong to this snapshot only. Keep the original file for its empty folders, import metadata and identical sibling folder names. This utility produces a link inventory and a browsing copy. The source file is the backup.

For tabs, supply a JSON snapshot from a capable connector or capture adapter. Use one nonempty string ID per occurrence, one window key per captured window, and a zero-based index unique within that window. A missing URL is allowed. Group labels are optional. Additional fields such as capture time, group IDs, color, active state or an affected-window warning pass through to JSON. Use synthetic keys when browser session IDs may be reused.

```json
{
  "version": 1,
  "kind": "tabs",
  "records": [
    {"id":"t1","window":"Window 1","index":0,"title":"Design guide","url":"https://example.org/design","group":"Sprint","pinned":true},
    {"id":"t2","window":"Window 2","index":0,"title":"Design guide","url":"https://example.org/design","group":null,"pinned":false}
  ]
}
```

To export by topic, add a `proposedFolder` array of folder labels to selected records in a working copy. For bookmark JSON use `kind: "bookmarks"` and `folder` arrays for source locations. Empty arrays mean the root. Never use generated file IDs to address live browser objects.

| Output | Meaning |
| --- | --- |
| snapshot.json | Every occurrence and every input JSON field. This local artifact may include sensitive addresses. |
| inventory.csv | One row per occurrence. Folder arrays use JSON strings. Formula-like cells are prefixed for spreadsheet viewing. JSON preserves original values. |
| bookmarks.html | Importable HTTP(S) links arranged by proposed folder, original bookmark path, or window/group. Paths with identical display labels combine. Duplicate link occurrences remain. Missing, non-web, credential-bearing authority and malformed addresses rejected by the link filter are counted among omissions. Query strings may contain secrets even on ordinary HTTPS URLs. |

For a shareable export, create a separate minimized copy and inspect it for private titles, internal addresses and sensitive paths or query values. Offline exports are private by default. Only the original JSON carries the full tab metadata.
