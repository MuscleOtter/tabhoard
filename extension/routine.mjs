import { capture, saveBookmarks } from "./browser.mjs";
const alarmName = "tabhoard-review";
async function tick(alarm) {
  if (alarm.name !== alarmName) return;
  await navigator.locks.request("tabhoard-routine", async () => {
    const { routine } = await chrome.storage.local.get("routine");
    if (!routine) return;
    try {
      if (!(await chrome.permissions.contains({ permissions: ["tabs"] })))
        throw Error("Tab permission is missing.");
      const snapshot = await capture(
        chrome,
        null,
        await chrome.permissions.contains({ permissions: ["tabGroups"] }),
      );
      await chrome.storage.local.set({ routineSnapshot: snapshot });
      let message = snapshot.records.length + " tabs captured.";
      if (routine.destination) {
        if (snapshot.warnings.length)
          throw Error(
            "Capture changed or is partial. Open the latest preview to review.",
          );
        const result = await saveBookmarks(
          chrome,
          snapshot.records,
          routine.destination,
          () => {},
        );
        message += " " + result.created + " new bookmarks saved.";
      }
      await chrome.storage.local.set({
        routineStatus: { at: new Date().toISOString(), message },
      });
    } catch (e) {
      await chrome.storage.local.set({
        routineStatus: { at: new Date().toISOString(), message: e.message },
      });
    }
  });
}
function listen() {
  if (chrome.alarms && !chrome.alarms.onAlarm.hasListener(tick))
    chrome.alarms.onAlarm.addListener(tick);
}
listen();
chrome.permissions.onAdded.addListener(listen);
chrome.runtime.onStartup.addListener(async () => {
  const { routine } = await chrome.storage.local.get("routine");
  if (routine && chrome.alarms && !(await chrome.alarms.get(alarmName)))
    await chrome.alarms.create(alarmName, { periodInMinutes: routine.minutes });
});
