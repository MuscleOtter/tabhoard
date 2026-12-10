export function webURL(value) {
  if (!value || /[\s\\\u0000-\u001f]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

const stop = new Set(
  "the and for with how from into your this that what guide page home dashboard new tab official site login sign search results about best google online index html article blog news view docs www com org net https".split(
    " ",
  ),
);

function terms(text) {
  // Count a phrase once per occurrence. Two-word matches generally describe a task better than a host.
  const words = (
    text.toLocaleLowerCase().match(/[\p{L}][\p{L}\p{N}]{2,}/gu) || []
  ).slice(0, 40);
  const candidates = new Set();
  for (let i = 0; i < words.length; i++) {
    if (stop.has(words[i])) continue;
    candidates.add(words[i]);
    if (i && !stop.has(words[i - 1]))
      candidates.add(words[i - 1] + " " + words[i]);
  }
  return candidates;
}

export function organize(records) {
  const pages = new Map();
  const frequencies = new Map();
  const hosts = new Map();
  for (const row of records) {
    const url = webURL(row.url);
    if (!url || row.group || pages.has(row.url)) continue;
    const candidates = new Set([...terms(row.title), ...terms(url.pathname)]);
    pages.set(row.url, candidates);
    for (const term of candidates)
      frequencies.set(term, (frequencies.get(term) || 0) + 1);
    hosts.set(url.hostname, (hosts.get(url.hostname) || 0) + 1);
  }
  for (const row of records) {
    const url = webURL(row.url);
    let folder = "Review";
    let reason = "No recurring topic";
    if (!url) {
      folder = "Archive only";
      reason = "Available in JSON and CSV";
    } else if (row.group?.trim()) {
      folder = row.group.trim();
      reason = "Chrome tab group";
    } else {
      const candidates = [...pages.get(row.url)].filter(
        (term) => frequencies.get(term) >= 2,
      );
      const score = (term) =>
        (term.includes(" ") ? 100 : 0) + Math.min(20, frequencies.get(term));
      candidates.sort((a, b) => score(b) - score(a));
      if (candidates.length) {
        const label = candidates[0];
        folder = label[0].toLocaleUpperCase() + label.slice(1);
        reason = "Shared title or path";
      } else if (hosts.get(url.hostname) > 1) {
        folder = url.hostname.replace(/^www\./, "");
        reason = "Shared website";
      }
    }
    row.proposedFolder = [folder];
    row.reason = reason;
  }
}

export function classifySave(records, existing) {
  const seen = new Set();
  const add = [];
  let repeated = 0,
    saved = 0,
    archive = 0;
  for (const row of records) {
    if (!webURL(row.url)) archive++;
    else if (seen.has(row.url)) repeated++;
    else {
      seen.add(row.url);
      if (existing.has(row.url)) saved++;
      else add.push(row);
    }
  }
  return { add, repeated, saved, archive };
}

export function libraryIndex(roots) {
  const folders = [],
    urls = new Set();
  function visit(node, path, managed) {
    if ("url" in node) {
      urls.add(node.url);
      return;
    }
    const locked =
      managed || Boolean(node.unmodifiable) || node.folderType === "managed";
    const labels = [...path, node.title || node.folderType || "Bookmarks"];
    if (!locked)
      folders.push({
        id: node.id,
        path: labels.join(" › "),
        type: node.folderType,
      });
    for (const child of node.children || []) visit(child, labels, locked);
  }
  for (const root of roots)
    for (const node of root.children || []) visit(node, [], false);
  return { folders, urls };
}

function escapeHTML(value) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^\s*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
};

export function serialize(snapshot, records, format) {
  if (format === "json") {
    const windows = new Set(records.map((r) => r.window));
    const groupKeys = new Set(records.map((r) => r.groupKey));
    return (
      JSON.stringify(
        {
          ...snapshot,
          windows: snapshot.windows.filter((w) => windows.has(w.key)),
          groups: snapshot.groups.filter((g) => groupKeys.has(g.key)),
          records,
        },
        null,
        2,
      ) + "\n"
    );
  }
  if (format === "csv") {
    const lines = [
      [
        "id",
        "title",
        "url",
        "window",
        "index",
        "group",
        "pinned",
        "destination",
        "in_html",
      ],
    ];
    for (const r of records)
      lines.push([
        r.id,
        r.title,
        r.url,
        r.window,
        r.index,
        r.group,
        r.pinned,
        r.proposedFolder[0],
        Boolean(webURL(r.url)),
      ]);
    return (
      lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n"
    );
  }
  if (format !== "html") throw Error("Unknown export format");
  const folders = new Map();
  for (const row of records) {
    if (!webURL(row.url)) continue;
    const folder = row.proposedFolder[0];
    if (!folders.has(folder)) folders.set(folder, []);
    folders.get(folder).push(row);
  }
  const lines = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>TabHoard bookmarks</TITLE>",
    "<H1>TabHoard bookmarks</H1>",
    "<DL><p>",
  ];
  for (const [name, items] of folders) {
    lines.push("<DT><H3>" + escapeHTML(name) + "</H3>", "<DL><p>");
    for (const r of items)
      lines.push(
        '<DT><A HREF="' +
          escapeHTML(r.url) +
          '">' +
          escapeHTML(r.title || r.url) +
          "</A>",
      );
    lines.push("</DL><p>");
  }
  return [...lines, "</DL><p>", ""].join("\n");
}
