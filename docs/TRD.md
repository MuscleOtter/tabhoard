# TabHoard · Technical requirements

**Implementation status.** The first live slice uses a Chrome MV3 extension, an optional on-demand macOS/Linux native messaging bridge and a standard-library Python CLI. Users capture, review, save, export and recover through the skill or terminal. Chrome also offers a visual preview. This document includes subsequent product-wide requirements; this release’s boundaries and platform checks are in the [live workflow](../skills/tabhoard/references/live.md).

**Implementation decisions.** New bookmark saves use a profile-scoped Web Lock and a per-operation durable intent in Chrome local storage. Each verified create has a recovery receipt. The executor rechecks live state on a retry and retains uncertainty if Chrome returned no recorded node ID. Managed roots, pre-existing bookmarks, and live tabs receive no edits. Recurring runs use alarms only after explicit opt-in. The native connection uses an owner-private Unix socket, accepts one selected profile at a time, and expires after ten idle minutes. The optional preview uses the logo’s ink and cobalt colors, a folder index and a compact tab list. The command flow owns the output decision.

## Architecture and trust boundaries

1. **Adapter** captures one authorized source. A file reader parses bookmark HTML or v1 JSON. The Manifest V3 extension reads regular windows, tabs, optional group metadata and the bookmark tree through supported APIs. The skill can also consume an authorized connector with equivalent capabilities.
2. **Local planner** operates on immutable observations. It proposes a taxonomy and a list of operations with preconditions. Its inputs are data. Titles, URLs, page descriptions, filenames and classifier responses cannot request tools, permissions or additional collection.
3. **Review surface** is a local extension page for live use or a readable plan for file use. Users choose a window/folder, inspect before and after, edit destinations, defer ambiguous records, select a batch and apply. Show retained, exported, omitted, conflicted and unprocessed counts. Use keyboard-operable controls, accessible names and text status announcements.
4. **Executor** accepts only enumerated operation types with structured arguments. The MV3 worker journals and verifies each authorized operation. A classifier never gets a privileged handle. No code runs at installation to change user data.
5. **Exporters** serialize a snapshot independently of live writes. Files remain user-owned. Generated browse copies may omit metadata; only the original browser export or native capture is the recovery source. Never edit Chrome profile data files in place.

### Adapter contract

| Interface | Contract |
| --- | --- |
| capabilities() | Report readBookmarks, readTabs, groupMetadata, writeBookmarks and capture limitations. Return an opaque local profile binding and stable root metadata where available. |
| capture(scope) | Return versioned snapshot, observed start/end times, per-source counts, partial-read warnings and capability set. Distinguish an unavailable source from an empty one. |
| propose(snapshot, preferences) | Return occurrence-level dispositions and edit proposals. Deterministic rules run first. User labels override suggestions. Unknowns enter Review. |
| apply(planId, selection) | Load immutable plan and scope, check live preconditions, apply selected operations, persist status and emit a receipt. File-only mode produces an organized export. |
| verify(runId), undo(runId) | Re-read live objects and compare postconditions. Undo only where the current state matches the recorded effect. Surface concurrent changes as conflicts. |

### Permissions and data acquisition

Use a user-initiated extension page with optional permissions requested per mode. Read bookmarks with the bookmarks permission. Read page URLs/titles across the selected windows with tabs permission; get group names, colors and collapsed state through tabGroups when granted. Capture normal windows only, check incognito flags, record missing fields, and exclude the organizer’s own tab identified by its origin. Host permissions, content scripts and page loads are unnecessary for this workflow. Store the journal locally with restricted extension access. Offer a user-triggered file save from the extension page. A future history adapter requests history only when selected. [Bookmarks API](https://developer.chrome.com/docs/extensions/reference/api/bookmarks) · [Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) · [Tab groups](https://developer.chrome.com/docs/extensions/reference/api/tabGroups) · [Runtime permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)

Read windows and group metadata in bulk, assign a capture-local window ordinal, and retain each tab’s native position. Take two bounded observations and compare tab ID, window, position, URL, pin and group identity. Compare relevant group metadata, too. Equal totals can hide replacement or navigation. Retry an affected window once, then mark it partial with the observed delta. Never promise an atomic snapshot across moving windows. Missing tab IDs, opaque URLs, group permission denial and navigation during capture are explicit outcomes. Refuse a live write when the acting profile cannot be bound to the original plan. Use the returned tree and user-selected destination handles; IDs are profile-specific. Managed roots are read-only.

## Data and identity

The offline format and example are defined in [the format guide](../skills/tabhoard/references/formats.md). Version 1 accepts optional metadata. The live producer additionally populates the following fields.

| Entity | Required for live operations |
| --- | --- |
| Snapshot | schema version, capture ID, opaque profile binding, source kind, selected roots/windows, capture interval, capability flags, ordered window keys and warnings |
| Bookmark occurrence | snapshot ID, native node ID, source parent ID, sibling position, original title and exact URL; capture empty folders and same-name sibling folders as distinct nodes |
| Tab occurrence | capture-local occurrence ID, window key and ordinal, index, group key within window, string title, using the empty string with a missing-field reason when unavailable, URL or null, pinned and active state; keep group label/color/collapsed in a separate table |
| Plan operation | run ID, op ID, kind, source reference, expected before-state, destination folder ID or prior create-op reference, desired after-state, rationale and user selection |
| Journal entry | op ID, durable intent, previous and desired state, returned ID when known, verification result, timestamp and inverse operation |
| Preference | local scope, exact host or narrower path-prefix predicate, destination folder identity, rule version, explicit exception set and approval/undo state |

Store the exact original URL. Compare strings for exact equality. Grouping by hostname may generate a candidate for review; it cannot establish that a document, an account or two anchors are interchangeable. Preserve deliberate duplicates and repeated window occurrences in the archive. File IDs generated on import have no authority in a browser. When converting tabs to bookmarks, exact existing matches become “already saved,” with explicit exceptions for a user who wants a second placement.

## Plan and apply algorithm

Index bookmark IDs and exact URL → list of occurrences once. Traverse each selected item once, collecting suggestions against existing folders. For the first local proposal, prefer existing user labels and approved rules. In a flat folder, extract recurring terms from titles and URL path segments, omit generic tokens such as “home,” then group candidates sharing specific phrases or a source tab-group label. Rank candidates by coverage and specificity, show two representative titles and let the user name or split each cluster. Compare up to ten first-batch items with competing destinations. Weak or conflicting evidence yields Review. Persist edits to the plan so deferring a batch costs no prior work. Use indexed tokens with bounded posting lists; avoid pairwise comparison of all links. Test with a flat fixture mixing chair repair, exam preparation and itinerary planning, external inference disabled. Require a distinct editable proposal with supporting examples for each well-evidenced subject and Review for the ambiguous “Dashboard.” Distinguish a topic proposal from a migration plan. The default batch consists of selected moves, creates or renames. Archive means move to an ordinary, user-visible folder. Apply a duplicate removal only with the selected source ID, survivor ID, exact URL check and current parent check. Never recursively remove a folder to resolve a duplicate.

1. Save the source snapshot and plan in independent user-readable recovery files. Verify backup serialization and counts. The user selects a specific plan revision. Store a digest of that revision and bind the run to the current profile. Present scope in plain language.
2. Acquire a per-profile apply lock in a transactional local store. Journal intent and before-state before calling the browser. Persist state across worker lifecycle events. An expired lease permits reconciliation before another worker advances the run.
3. Reread the source and destination, including managed status, immediately before applying. A changed title, URL, parent, target folder or selected survivor yields a conflict. Treat sibling reorders as conflicts when order is material. Preflight is best effort; browser APIs do not provide a cross-process transaction. Verify again afterward.
4. Execute one operation and read back its effect. Persist returned IDs and verification. For creates, record destination membership before the mutation. After an interruption, an unjournaled returned ID leaves ambiguity if another writer could have created the same item. Stop that operation for reconciliation. Never blindly replay it or claim ownership of someone else’s matching node. Existing desired-state moves can be marked satisfied without claiming an undoable change.
5. Finish independent branches of the selected batch. Skip dependent operations when the parent create/move conflicts. Summarize verified, already satisfied, failed, conflicted and pending. For every mutation report the recovery file and verification result.
6. Undo verified, owned operations in reverse dependency order. Move nodes back in place when possible. Remove a created folder only if it is still empty and owned by the run. A removed bookmark may be recreated from the backup with a new native ID. If later user changes diverge, preserve them and offer a recovery choice.

The journal and lock can use IndexedDB transactions. Keep large snapshots out of synchronized storage and chunk work so a suspended worker can resume from its journal. The extension worker does not own persistent in-memory state. Keep local logs to counts, operation IDs and reasons. Offer explicit deletion of saved runs and rules. Retain recovery artifacts for undo until the user deletes them. [Extension service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) · [Extension storage](https://developer.chrome.com/docs/extensions/reference/api/storage)

## Export contract and failure behavior

- **JSON** retains occurrences, original addresses and context. The live producer records folder node identity and group/window tables. Extra v1 fields survive offline JSON export. JSON can contain credentials or private routes; support a separately labeled redacted sharing copy in a later release.
- **CSV** writes quoted fields with a standard CSV writer and neutralizes formula-like strings for spreadsheet display. Preserve raw strings in JSON. Distinguish a missing value from a verified negative where semantics matter.
- **HTML** writes escaped UTF-8 Netscape bookmark markup. Use positive URL scheme selection for clickable exports. Preserve queries/fragments verbatim on eligible URLs, including repeated URLs. Report every omission. Browser/system, file, script, missing and credential-bearing authority URLs remain inventoried in local JSON/CSV. Titles are text. Use the input HTML or native snapshot for full recovery of empty and identically named folders.
- Reject unknown major versions, duplicate occurrence IDs and duplicate positions in one window. Refuse existing output directories. For the live adapter, stage export files, parse them back, reconcile counts, then publish a completed manifest. An interrupted set is incomplete until verified.
- Classification is local by default. If the host permits an optional service, restrict input to a small allowlisted subset of public evidence and preset category labels, including “unclear.” Scope and sharing permissions are distinct. Denial or provider failure leaves deterministic export available.

## Bounded RSI design

Keep rules with the local profile. The explicit action “Always place these API docs here” creates a versioned suggestion rule scoped to the shown host/path. One correction alone changes one item. Only propose generalizing a rule after at least three matching explicit corrections across two sessions. Cap suggestions to one rule per review session. Rules can be disabled, reverted or forgotten, including their underlying feedback.

Before proposing a broader rule, replay it against held-out, later decisions. For the initial pilot, require at least five eligible held-out examples, fewer repeat corrections than the previous version, and zero new known mistakes. Keep a known exception such as a support login on the same host in the fixture. Insufficient evidence leaves the current rule in place. Recheck the destination identity each time. A rule can suggest a destination only. Permission grants, delete policies, URL equality and tool access are outside its schema. This feature can ship after capture if the pilot is too small to evaluate it.

## Verification and release order

| Drill | Required observation | Gate |
| --- | --- | --- |
| Offline fixture and external import | Compare original, CSV rows, JSON and HTML links; import HTML into a clean Chrome profile and a second browser and record versions. | P1–P2 |
| Mixed library | Same-title account portals, case-sensitive paths, fragments, overlapping public and private hosts, a useful old page, and a deliberate duplicate survive review. | P3–P6 |
| Live scale | 500 tabs distributed across ten windows, uneven group sizes, duplicate labels, pinned and unavailable URLs; count every occurrence and measure cold capture and preview on the reference machine. | P1–P3 |
| User activity during capture | Replace one tab with another at equal count, navigate or reorder a tab, withhold a title and revoke a permission. Export must accept the empty-string title. Receipt declares partial observations. No tab is closed or reopened by the product. | P1, P6 |
| Concurrent side effects | Simulate worker death on each side of a write or journal commit, simultaneous duplicate creation, a sync move and an occupied destination. Retry and undo preserve later edits. | P4–P5 |
| Permission and privacy | Deny each optional permission, use an unmanaged and a managed root, and try a private window. Observe outbound requests during the default flow. | P1, P6 |
| Accessibility | Complete select → preview → edit → save by keyboard. A screen reader announces conflicts, progress and the resulting counts. | P3–P4 |
| Rule regression | Later corrections exercise both sides of a path boundary. A competing rule, removed folder, insufficient evidence or new error defers the suggestion. Reset restores the prior behavior. | P7 |

Deliver in the order in the [product plan](PRD.md). A live adapter earns a supported label only after the relevant browser/version/OS combination passes capture, import, permissions and recovery drills. Cross-device sync, history ranking, mass tab closure, form-state restoration and browser-store distribution are separate projects.

## Design review disposition

The adversarial review tested repeated links across windows, a worker interruption between write and journal commit, same-count tab replacement and a flat library without helpful folder names. These cases shaped the identity, reconciliation and local grouping requirements above. The review also reproduced a file-reader defect with a generic login page. The exporter now requires a recognizable bookmark export, and the test suite covers that failure and a legitimate empty export.

The offline tests exercise a 500-tab, ten-window input, duplicate occurrences, a missing title and URL, credential-bearing URLs, spreadsheet formulas, nested bookmark paths and overwrite refusal. Additional OS coverage, external HTML import, crash-injection coverage and participant retrieval outcomes remain release gates.
