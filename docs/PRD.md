# TabHoard · Product requirements

**Decision** — Build a local-first skill for people who keep tabs open because they still need something from them, and for people whose bookmark folders have stopped helping them find it. Ship a useful file workflow first. Prove the live Chrome workflow before expanding browser support.

## The moment that matters

A student has the same article open in two windows. In one it belongs to a seminar. In the other it supports a grant application. A cleanup that silently keeps one copy erases something the student knows. TabHoard should be able to preserve both contexts in an archive and propose one library bookmark. The student gets to choose which job the output should do.

A second user has eight years of bookmarks and one folder called “Read later.” They should be able to refresh that folder, recognize where their links went, and stop there. The number of tabs closed or bookmarks deleted tells us little about whether either person succeeded.

## Who gets a first result

| Situation | First action | Useful outcome |
| --- | --- | --- |
| A researcher, shopper or trip planner has several windows open | Capture one project window or all regular windows | A file they can search tomorrow, with window and group context intact |
| A returning student or worker has a mixed bookmark collection | Choose one folder or import a browser export | A short set of proposed folders with before/after examples, plus a list of unresolved items |
| A person switching browsers or devices wants an exit path | Export links to bookmark HTML | A file that imports into another browser and a count of links requiring separate handling |
| A power user has reopened the same resources for months | Ask for a history-based shortlist | Distinct-day counts for useful destinations and a choice of what to add. Follow-on capability. |

The interface uses ordinary language, supports keyboard-only selection and provides count summaries in text. Someone with five minutes can process one batch, defer the rest and reopen the plan. Folder names, language and structure belong to the user. The MVP makes no assumption about profession, device ownership, or preferred taxonomy.

## First-use journeys

1. **Keep this session.** Select the source, see how many windows and tabs are in scope, then save a local snapshot. Show window and group counts, missing addresses, and the saved location. Offer HTML for browser import and CSV for scanning. A successful export requires zero tab closures.
2. **Refresh this folder.** Report mixed topics, exact repeats, titles such as “Sign in,” and old one-off items. Preview up to ten representative decisions with a reason and their current and proposed locations. Let the user expand the full list, edit a destination, keep a deliberate duplicate, rename a misleading title, archive an old resource or defer. Age and a saved 404 title can flag a question. Neither proves a dead link.
3. **Turn tabs into bookmarks.** Show counts for new links, exact existing matches, repeated occurrences, unsupported links and unresolved suggestions. Pick the destination and review the proposed additions. Show a receipt tied to the saved archive or plan after applying the selected changes.
4. **Return to a page.** Search the CSV by a remembered title, open the exported bookmark folder, or use the organized browser library. Finding a page again is the primary user test.

## MVP commitments and scope

| ID | User-visible requirement | Acceptance |
| --- | --- | --- |
| P1 | Capture a selected profile/window set or work from an exported file. | Each in-scope occurrence has an ID and a disposition. Preserve repeated URLs, original paths, group membership when exposed, window order within the capture and tab order within each window. Report unsupported metadata. |
| P2 | Produce portable JSON, CSV and bookmark HTML. | JSON retains source occurrences, CSV has one record per occurrence, and the HTML link count reconciles with reported omissions. A clean browser profile can import eligible links in their proposed folders. |
| P3 | Offer a manageable, editable organization plan. | Cover every selected occurrence with a proposal or explicit review state. Show why an item belongs, allow partial application, reuse existing folders, and display the blast radius of bulk choices. |
| P4 | Apply a selected batch of bookmark creates, moves or renames with a recoverable record. | Verify source scope, create a pre-change backup and show outcome counts. An interrupted run resumes without duplicating completed creates. Preserve unrelated changes. |
| P5 | Support a practical refresh. | Help users distinguish stale labels, obsolete filing and true duplicates. Offer reversible archive moves. Deleting a particular duplicate requires a selected survivor and an explicit decision. Broad dead-link crawling and automatic deletion are deferred. |
| P6 | Give users control over private content. | Default scope excludes private windows. The base flow runs without external inference, page fetches or a history scan. Export names, destinations and any omissions are visible. |
| P7 | Remember a filing preference if asked. | Offer one inspectable, profile-local rule with preview, undo and reset. The full evaluation gate below governs any suggestion to generalize it. |

**First live release.** The on-demand Chrome adapter, optional visual review, native skill bridge, additive bookmark saves, recovery receipts, spreadsheet exports and opt-in daily/weekly passes are implemented. The initial release handles tab-to-bookmark conversion. Reorganizing an existing library in place, extra live browser adapters, user testing of retrieval outcomes and persistent preference learning remain separate milestones. Full session restoration and automatic tab closure are outside this release.

## Bounded self-improvement

A correction changes the current item. “Remember this for next time” can save an exact preference in the active profile. A repeated pattern may earn a suggested rule, for example saving public API reference pages under Engineering → Docs. Show two prospective matches and one near miss so the user can judge scope. Prefer the narrower rule if the broader version would catch unrelated documents.

Pilot one rule family, host plus path prefix, in suggestion-only mode. Keep the last accepted version and allow deletion. No scheduled agents, model retraining, cross-user pooling or autonomous changes to the skill. Success means fewer repeated corrections at the same or better accuracy. If there are too few labeled examples, use the user’s explicit one-off decisions and wait.

## Release scorecard

These are proposed gates, not measured results. Recruit six pilot users across the three primary situations above. Measure on-device or by consent in a moderated session; keep private URLs out of research notes.

| Measure | How to decide |
| --- | --- |
| Retrieval | Give each participant five self-chosen pages to find in their original collection and five matched pages after organizing. Counterbalance order. Aim for at least 4/5 successful retrievals for five of six users and a 25% reduction in median successful retrieval time. Record failures separately. |
| Time to first value | Five of six participants independently export a selected window or preview one folder within two minutes. Denied permissions offer a file-based path. |
| Filing effort | At least 80% of a sample of proposed placements are accepted or corrected in one edit. Report deferred items separately and review the biggest source of disagreement. |
| Fidelity and scale | On a documented reference machine, capture and preview 500 tabs across ten windows plus a 2,000-link library within ten seconds, excluding user interaction and optional inference. Every occurrence reconciles. A 10,000-link file completes or reports a bounded, actionable failure. |
| Safety | Zero unauthorized deletes, tab closures, private-window records or default network requests in release tests. Block release on duplicate writes after retries or silent omissions. |
| Preference learning | Measure repeat corrections before and after on later labeled examples. Disable a proposed rule when it creates an incorrect suggestion on a protected exception. Sparse pilots stay in suggestion-only mode. |

## Build sequence

| Increment | Owner role | Dependency | Exit |
| --- | --- | --- | --- |
| 1 · Portable archive | Skill/CLI engineer | File contracts | File example and regression fixtures pass; eligible HTML links import in a clean profile |
| 2 · Live capture | Browser engineer | Snapshot schema | Permission-denied, moving-tab, pinned, grouped and 500-tab cases reconcile |
| 3 · Organize and refresh | Product + skill engineer | Representative, consented or synthetic fixtures | Three pilot scenarios work with existing folders, review reasons and editable selections |
| 4 · Apply and recover | Browser engineer + QA | Stable plan identity and local journal | Interruption, stale plan, undo and concurrent-edit drills pass |
| 5 · Pilot and tune | Product + QA | Previous gates | Publish measured scorecard, fix material failures and evaluate one local rule family |

Ship capture/export separately if browser writes fail a release gate. Add a second browser once a maintainer has demonstrated capture, import and capability reporting against the same fixtures.
