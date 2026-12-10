# Live Chrome workflow

Chrome 134+ desktop can run the unpacked extension. Use **chrome://extensions → Developer mode → Load unpacked** and choose the repository’s `extension` directory. Click TabHoard in Chrome’s Extensions menu. Regular windows in this profile are in scope. Chrome asks for tab metadata when capture starts and bookmark access when requested. The review window leaves open tabs in place.

## Skill and terminal

The CLI needs Python 3.10+. Use `scripts/tabhoard` in the skill folder, or put it on PATH as `tabhoard`. Native messaging setup currently supports macOS and Linux. Windows supports the Chrome preview, its capture/export controls and the Python file workflow.

1. Open **Connect skill** in TabHoard. Copy the one-time `tabhoard setup EXTENSION_ID` command. It registers one native host for this extension ID and points to the installed script. Keep the extension and script at stable paths. For a custom Chrome installation, pass `--chrome-data-dir` with its user-data root.
2. Click **Connect** in the intended profile. Enable **Allow bookmark saving** for writes or undo. You may close the preview. The private local connection runs on demand and disconnects after ten idle minutes. Reconnect when needed.
3. Capture and review. Use a new filename for each capture. The CLI prints counts and representative titles. Exact same-URL occurrences remain distinct.

```sh
tabhoard capture session.json
tabhoard preview session.json
tabhoard preview session.json --find repair --list
tabhoard finish session.json
```

`finish` asks for the output interactively. An agent can ask in chat and run the corresponding command. Edit the proposed folder labels in a working copy of the JSON or use the visual preview before exporting. Limit a command to one proposed folder with `--folder 'Chair repair'`.

| Result | Command |
| --- | --- |
| List writable destination IDs | `tabhoard folders` |
| Save new links under a selected parent | `tabhoard save session.json --to FOLDER_ID` |
| Create an Excel workbook | `tabhoard export session.json xlsx tabs.xlsx` |
| Create a native Google spreadsheet | `tabhoard sheets session.json --title "Research tabs"` |
| Write local HTML, CSV and JSON | `tabhoard export session.json archive session-export` |
| List recovery runs | `tabhoard runs` |
| Preview a particular undo | `tabhoard undo RUN_ID` |
| Apply the matching undo | `tabhoard undo RUN_ID --apply` |
| Open retention and scheduling options | `tabhoard manage` |

Excel is a real .xlsx with plain-text cells, a frozen header and a filter. The Google Sheets CLI command requires a user-authorized OAuth access token in `GOOGLE_OAUTH_ACCESS_TOKEN` with spreadsheet creation scope. The agent may use a connected Google Sheets provider instead. A Google Sheets output sends the selected titles and addresses to Google. The Chrome-only “Google Sheets import” choice downloads a CSV for File → Import. Choosing it creates a local file.

## Recovery, recurrence and removal

Each additive save journals browser-returned node IDs, exact contents, destination, creation times and uncertain operations. The CLI writes a recovery JSON beside the input snapshot. In Chrome, **Undo a save** previews the exact matching items before applying. A changed or moved entry is preserved. Only an owned, empty folder can be removed. A partial run may include an intent whose outcome cannot be determined. Undo leaves it for manual review. Concurrent modifications between the final check and Chrome’s API call are possible.

**Run options** offers Off, Daily or Weekly. A preview run keeps only the latest scheduled snapshot. Recurring saves require the user to select a destination and enable bookmark creation. They create recovery receipts for runs with work. Chrome executes alarms while available, so schedules are approximate. Turning the routine off clears its snapshot. Open tabs are never closed.

For a one-time job, export recovery receipts to a local file, verify the file, then choose **Finish and remove extension**. Chrome asks for removal confirmation. Uninstalling drops extension storage and its alarms. To undo later, reload TabHoard in the same Chrome profile, open **Undo a save**, and select a trusted exported receipt or receipt bundle. Review the list before removing matching items. An export-only run can be reversed by removing its file or user-created sheet.

After uninstalling or disconnecting, `tabhoard teardown` removes the registered native host and its launcher. Supply the same `--chrome-data-dir` if you used a custom root. Keep the skill and user-owned archives for offline use.

## Verified scope

A real Chrome for Testing 156 run on macOS exercised 501 live tab occurrences across eleven normal windows, JSON/CSV/HTML/Excel downloads, duplicate handling, read-back of 491 created bookmarks, and undo with a deliberately edited survivor. A separate live run exercised the native CLI bridge. Linux and Windows require platform qualification. Native Google Sheets creation depends on the caller’s credentials. The application does not collect analytics or submit browse data to a classification service.

Recovery was also exercised across an actual extension uninstall and reinstall in the same isolated profile. The imported receipt correctly identified and removed the matching bookmark and its empty folder. Daily preview and weekly save policies were exercised by triggering the corresponding real Chrome alarm during testing. The Google Sheets request and occurrence-ID read-back were tested with a synthetic API response; the test suite does not upload browsing data to a live Google account.
