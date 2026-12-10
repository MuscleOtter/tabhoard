// A single plain-text worksheet in an uncompressed Open Packaging Convention ZIP.
const bytes = (s) => new TextEncoder().encode(s);
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let crc = i;
  for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc >>> 0;
});
function crc32(data) {
  let value = 0xffffffff;
  for (const b of data) value = (value >>> 8) ^ crcTable[(value ^ b) & 255];
  return (value ^ 0xffffffff) >>> 0;
}
function header(size, fields) {
  const array = new Uint8Array(size),
    view = new DataView(array.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 4) view.setUint32(offset, value, true);
    else view.setUint16(offset, value, true);
  }
  return array;
}
function zip(files) {
  const local = [],
    directory = [];
  let offset = 0,
    centralSize = 0;
  for (const [name, text] of files) {
    const path = bytes(name),
      data = bytes(text),
      crc = crc32(data);
    const h = header(30, [
      [0, 4, 0x04034b50],
      [4, 2, 20],
      [12, 2, 33],
      [14, 4, crc],
      [18, 4, data.length],
      [22, 4, data.length],
      [26, 2, path.length],
    ]);
    local.push(h, path, data);
    const c = header(46, [
      [0, 4, 0x02014b50],
      [4, 2, 20],
      [6, 2, 20],
      [14, 2, 33],
      [16, 4, crc],
      [20, 4, data.length],
      [24, 4, data.length],
      [28, 2, path.length],
      [42, 4, offset],
    ]);
    directory.push(c, path);
    centralSize += c.length + path.length;
    offset += h.length + path.length + data.length;
  }
  const end = header(22, [
    [0, 4, 0x06054b50],
    [8, 2, files.length],
    [10, 2, files.length],
    [12, 4, centralSize],
    [16, 4, offset],
  ]);
  return new Blob([...local, ...directory, end], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
function xmlCell(value) {
  const text = String(value ?? "");
  if (
    text.length > 32767 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(text)
  )
    throw Error(
      "A cell exceeds Excel text limits. Choose JSON or CSV to keep the complete value.",
    );
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export function workbook(records) {
  const sheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  const rows = [
    [
      "Tab",
      "Title",
      "URL",
      "Window",
      "Position",
      "Tab group",
      "Pinned",
      "Proposed folder",
      "Reason",
    ],
    ...records.map((r) => [
      r.id,
      r.title,
      r.url,
      r.window,
      r.index + 1,
      r.group,
      r.pinned,
      r.proposedFolder[0],
      r.reason,
    ]),
  ];
  const data = rows
    .map(
      (r, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        r
          .map(
            (v, j) =>
              '<c r="' +
              String.fromCharCode(65 + j) +
              (i + 1) +
              '" t="inlineStr"><is><t xml:space="preserve">' +
              xmlCell(v) +
              "</t></is></c>",
          )
          .join("") +
        "</row>",
    )
    .join("");
  const cols = [10, 55, 65, 16, 12, 24, 10, 30, 26]
    .map(
      (w, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        w +
        '" customWidth="1"/>',
    )
    .join("");
  return zip([
    [
      "[Content_Types].xml",
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ],
    [
      "_rels/.rels",
      '<Relationships xmlns="' +
        pkg +
        '"><Relationship Id="rId1" Type="' +
        rel +
        '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ],
    [
      "xl/workbook.xml",
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Tab inventory" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ],
    [
      "xl/_rels/workbook.xml.rels",
      '<Relationships xmlns="' +
        pkg +
        '"><Relationship Id="rId1" Type="' +
        rel +
        '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ],
    [
      "xl/worksheets/sheet1.xml",
      '<worksheet xmlns="' +
        sheet +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
        cols +
        "</cols><sheetData>" +
        data +
        '</sheetData><autoFilter ref="A1:I' +
        rows.length +
        '"/></worksheet>',
    ],
  ]);
}
