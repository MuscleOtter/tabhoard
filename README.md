# TabHoard

![TabHoard stacked-tab and bookmark mark](extension/icons/128.png)

**Keep the good tabs for someday. Find them when someday comes.**

TabHoard is a skill and command-line tool for turning a crowded Chrome session into something you can use again. Capture your tabs, see proposed folders, then choose **Chrome bookmarks, an Excel workbook, or a Google Sheet**. The optional browser preview lets you change a folder, review a subset or download an archive. Your tabs stay open.

## Start with the skill

Clone the repo and start a local Claude Code, Codex or Gemini CLI session in the checkout.

```sh
git clone https://github.com/MuscleOtter/tabhoard.git
cd tabhoard
```

| Host | Try this first |
| --- | --- |
| Claude Code | `/tabhoard Preview examples/studio-session.json` |
| Codex | `Use $tabhoard to preview examples/studio-session.json` |
| Gemini CLI | `Use the tabhoard skill to preview examples/studio-session.json` |
| Claude chat | Upload **tabhoard-skill.zip** as a custom skill, then attach a tab snapshot or bookmark HTML export. |
| Another assistant | Give it `skills/tabhoard/SKILL.md` and the sample file. A host with local shell access can run the same Python CLI. |

The sample works offline with Python 3.10+. For your own live tabs, load the `extension` folder in Chrome and open **Connect skill**. For an existing bookmark collection, start with your browser’s exported bookmark HTML. [Agent setup and first run](docs/agents.md) · [Release downloads](https://github.com/MuscleOtter/tabhoard/releases/latest) · [Installing and updating Chrome](docs/updates.md)

TabHoard uses your named Chrome groups, recurring title/path terms and shared sites. Ambiguous pages go to Review. Original window, position, group and pinned state stay in the snapshot. An exact repeated URL appears in each original context in an export. Browser saving skips repeated or already-bookmarked URLs.

Each save has an undo receipt. Export it before using **Finish and remove extension**. To keep using the tool, leave it idle or enable a daily or weekly preview. Automatic bookmark saving is a separate choice.

## Try it without connecting a browser

```sh
python3 skills/tabhoard/scripts/tabhoard preview examples/studio-session.json
python3 skills/tabhoard/scripts/tabhoard export examples/studio-session.json xlsx repair.xlsx
```

Search the workbook for **M6**. One occurrence belongs to a chair repair project, the other to Saturday’s shopping. The same link still has both meanings.

[Live workflow, exports and undo](skills/tabhoard/references/live.md) · [Offline formats](skills/tabhoard/references/formats.md) · [Product requirements](docs/PRD.md) · [Technical requirements](docs/TRD.md) · [Launch kit](marketing/launch.md)
