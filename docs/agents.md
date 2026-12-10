# Use TabHoard with your assistant

Start with a four-tab example. Two tabs point to the same M6 screw dimensions page. One belongs to a chair repair, the other to a shopping trip. A successful preview shows two occurrences under Chair repair, one under Saturday errands and one under Shopping. No Chrome connection or model API key is needed for the example.

## Local agent setup

Clone the repository and open a session in its root. The checkout includes project skill entries for Claude Code and for Codex and Gemini CLI. Both point to the same [skill](../skills/tabhoard/SKILL.md). When prompted by your host, enable skills for this workspace.

| Assistant | How to verify discovery | First request |
| --- | --- | --- |
| Claude Code | Type `/tabhoard` in the command picker. | `/tabhoard Preview examples/studio-session.json and show me where the M6 page appears.` |
| Codex | Type `$tabhoard` in the skill picker. | `Use $tabhoard to preview examples/studio-session.json and show me where the M6 page appears.` |
| Gemini CLI | Run `gemini skills list` from the checkout and look for `tabhoard`. | `Use the tabhoard skill to preview examples/studio-session.json and show me where the M6 page appears.` |

To use TabHoard in other projects, put the entire `skills/tabhoard` directory in a personal skill directory. On macOS or Linux, a link to the checkout follows future updates. Run the appropriate pair from the repository root. Choose one install location per host to avoid duplicate entries.

```sh
# Claude Code
mkdir -p ~/.claude/skills
ln -s "$PWD/skills/tabhoard" ~/.claude/skills/tabhoard

# Codex and Gemini CLI
mkdir -p ~/.agents/skills
ln -s "$PWD/skills/tabhoard" ~/.agents/skills/tabhoard
```

If you already have a personal copy, check which folder the host loaded before updating it. On Windows or a checkout without directory symlinks, extract **tabhoard-skill.zip** into the personal skills directory above. The resulting path ends in `tabhoard/SKILL.md`. Start a fresh session after installing. [Claude Code discovery](https://code.claude.com/docs/en/skills) · [Codex discovery](https://developers.openai.com/codex/skills/) · [Gemini CLI discovery](https://geminicli.com/docs/cli/skills/)

## Claude chat and other hosted assistants

Download **tabhoard-skill.zip** from the release. In Claude, enable code execution and file creation, then use the custom skill upload in **Plugins** or **Customize → Skills**, depending on your layout. Upload the ZIP intact and enable TabHoard. Attach the sample JSON and ask “Preview these tabs and show me why M6 appears twice.” To try Excel, ask for an .xlsx and open the returned file. [Downloads](https://github.com/MuscleOtter/tabhoard/releases/latest) · [Claude custom skill setup](https://support.claude.com/en/articles/12512180-use-skills-in-claude) · [Sample JSON](../examples/studio-session.json)

For a hosted model, capture locally first. In Chrome, export JSON from the TabHoard preview, or export bookmarks as HTML from Chrome’s bookmark manager. Upload only the records you want the provider to receive. The local Chrome bridge requires access to the same computer and user account as Chrome.

For a model with file and shell tools, unpack the skill, point the model to its SKILL.md, and give it the input path. For a text-only chat, paste a selection of records and ask for a review table with the occurrence ID, current context and proposed folder. Apply the accepted proposals locally to a working copy of the snapshot.

## Run it directly

From the repo root, with Python 3.10 or newer:

```sh
python3 skills/tabhoard/scripts/tabhoard preview examples/studio-session.json --find M6 --list
python3 skills/tabhoard/scripts/tabhoard export examples/studio-session.json xlsx repair.xlsx
```

On Windows use `py -3` for the Python launcher. The first command should show `t2` and `t3`. The workbook contains four data rows. For bookmark HTML, use `python3 skills/tabhoard/scripts/export_links.py bookmarks.html bookmark-inventory` and open the resulting inventory.csv.

## Capture your own tabs

Load the extension, open **Connect skill**, and run its setup command on the Chrome computer. If `tabhoard` is unavailable on PATH, replace that word with `python3 skills/tabhoard/scripts/tabhoard` from the checkout. On Windows use the extension’s capture and export controls. [Chrome setup, Google Sheets authorization and undo](../skills/tabhoard/references/live.md)

Ask “Capture my regular Chrome tabs, show the proposed folders and ask me where to save them.” Choose Chrome bookmarks, Excel or Google Sheets. A browser save produces an undo receipt. If the connection timed out, reopen **Connect skill** in that Chrome profile. [Updating the extension and skill](updates.md)
