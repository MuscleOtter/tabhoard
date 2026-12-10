chrome.action.onClicked.addListener((tab) => {
  chrome.windows.create({
    url: chrome.runtime.getURL("studio.html?window=" + tab.windowId),
    type: "popup",
    width: 1140,
    height: 800,
  });
});

// The native port is opened by the user. It receives no tab events.
let port, connection, idleTimer;
function idle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    port?.disconnect();
    port = null;
  }, 600000);
}
import { capture, saveBookmarks } from "./browser.mjs";
import {
  receipt,
  runs,
  undo,
  profileKey as getProfileKey,
} from "./recovery.mjs";
import "./routine.mjs";
import { libraryIndex } from "./model.mjs";
async function dispatch(request) {
  const allowed = await chrome.permissions.contains({ permissions: ["tabs"] });
  if (!allowed) throw Error("Reconnect with tab access.");
  if (request.command === "capture") {
    const result = await capture(
      chrome,
      request.windowId ?? null,
      await chrome.permissions.contains({ permissions: ["tabGroups"] }),
    );
    result.profileKey = connection.profileKey;
    return result;
  }
  if (request.command === "manage") {
    await chrome.windows.create({
      url: chrome.runtime.getURL("studio.html?options=1"),
      type: "popup",
      width: 920,
      height: 760,
    });
    return "Run options opened in the connected Chrome profile.";
  }
  if (
    !connection.write ||
    !(await chrome.permissions.contains({ permissions: ["bookmarks"] }))
  )
    throw Error("Connect the skill with Allow bookmark saving enabled.");
  if (request.command === "runs") return runs(chrome);
  if (request.command === "receipt") return receipt(chrome, request.id);
  if (request.command === "undo")
    return undo(chrome, await receipt(chrome, request.id), {
      apply: request.apply === true,
    });
  if (request.command === "folders")
    return libraryIndex(await chrome.bookmarks.getTree()).folders;
  if (
    request.command !== "save" ||
    request.profileKey !== connection.profileKey
  )
    throw Error("Select a capture from the connected profile.");
  if (
    !Array.isArray(request.records) ||
    !request.records.every(
      (r) =>
        typeof r.title === "string" &&
        (r.url === null || typeof r.url === "string") &&
        Array.isArray(r.proposedFolder) &&
        r.proposedFolder.length === 1 &&
        typeof r.proposedFolder[0] === "string" &&
        r.proposedFolder[0].trim(),
    )
  )
    throw Error("Invalid bookmark plan.");
  return saveBookmarks(chrome, request.records, request.destination, () => {});
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url?.split("?")[0] !== chrome.runtime.getURL("studio.html"))
    return;
  if (message.kind === "bridge-status") {
    respond({ connected: Boolean(port) });
    return;
  }
  if (message.kind === "disconnect") {
    port?.disconnect();
    port = null;
    clearTimeout(idleTimer);
    respond({ connected: false });
    return;
  }
  if (message.kind !== "connect") return;
  (async () => {
    if (port) return { connected: true };
    const profileKey = await getProfileKey(chrome);
    const channel = chrome.runtime.connectNative("org.tabhoard.bridge");
    port = channel;
    connection = { write: Boolean(message.write), profileKey };
    return new Promise((resolve, reject) => {
      channel.onDisconnect.addListener(() => {
        const reason = chrome.runtime.lastError?.message;
        if (port === channel) {
          port = null;
          clearTimeout(idleTimer);
        }
        reject(Error(reason || "Local helper disconnected."));
      });
      channel.onMessage.addListener(async (msg) => {
        if (msg.ready) {
          idle();
          resolve({ connected: true });
          return;
        }
        clearTimeout(idleTimer);
        try {
          const result = await dispatch(msg);
          channel.postMessage({ result });
        } catch (e) {
          try {
            channel.postMessage({ error: e.message });
          } catch {}
        } finally {
          if (port === channel) idle();
        }
      });
    });
  })().then(respond, (e) => respond({ error: e.message }));
  return true;
});
