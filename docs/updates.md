# Install and update the Chrome extension

[Get the latest release](https://github.com/MuscleOtter/tabhoard/releases/latest) and compare its version with the number in TabHoard’s **Run options**. Choose **Watch → Custom → Releases** on GitHub to receive release notifications.

## Install once

Use desktop Chrome 134 or later. Clone the repository and keep its `extension` folder at a stable path, or download **tabhoard-extension.zip** and extract it into a permanent folder such as `TabHoard/extension`. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. Open TabHoard from the extensions menu. [Chrome’s unpacked extension guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)

## Update an existing installation

Finish any active save or undo. If you want a portable copy of the current preview, export it before reloading.

1. **Git install.** From the TabHoard checkout on `main`, run `git pull --ff-only origin main`. **ZIP install.** Download the latest **tabhoard-extension.zip**, extract it into a temporary folder, then replace the contents of the previously loaded extension directory with the new files. Keep that directory’s absolute path and use the same Chrome profile.
2. In `chrome://extensions`, click **Reload** on the existing TabHoard card. Reopen TabHoard and check the version under **Run options**. Reconnect **Connect skill** if you use the CLI.
3. Open **Undo a save** to see your previous runs. Reloading the same installation preserves its extension storage. **Remove** is the uninstall action and clears that storage.

GitHub publishes the download. Chrome picks up the new unpacked files when you reload the extension. The optional daily or weekly tab routine is independent of software updates.

## Update the skill

A project installation or personal symlink uses the files in your updated clone. For a copied installation, replace the installed `tabhoard` skill folder with the one in **tabhoard-skill.zip**. For Claude chat, upload the new skill ZIP through the same custom skill settings. Start a fresh agent session and preview the sample. Keep native helper scripts at the path used during setup. [Agent setup and verification](agents.md)

## Publish the next version

Maintainers bump `version` in `extension/manifest.json` to the next three-part version and merge to `main`. The release workflow runs the Python and JavaScript tests, packages the extension and skill from the committed files, and publishes both ZIPs and SHA-256 checksums. **Actions → Publish TabHoard → Run workflow** retries a release. Each published version belongs to one commit. [Release workflow](../.github/workflows/release.yml)
