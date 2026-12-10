"""Write a single plain-text worksheet. Titles and URLs never become Excel formulas."""

import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

HEADERS = [
    "Tab",
    "Title",
    "URL",
    "Window",
    "Position",
    "Tab group",
    "Pinned",
    "Proposed folder",
    "Reason",
]
WIDTHS = [10, 55, 65, 16, 12, 24, 10, 30, 26]
SHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"


def values(records):
    yield HEADERS
    for r in records:
        yield [
            r["id"],
            r["title"],
            r.get("url") or "",
            r["window"],
            str(r["index"] + 1),
            r.get("group") or "",
            str(r.get("pinned", "")),
            " / ".join(r.get("proposedFolder", [])),
            r.get("reason", ""),
        ]


def write_workbook(stream, records):
    sheet = ET.Element("worksheet", xmlns=SHEET)
    view = ET.SubElement(
        ET.SubElement(sheet, "sheetViews"), "sheetView", workbookViewId="0"
    )
    ET.SubElement(
        view,
        "pane",
        ySplit="1",
        topLeftCell="A2",
        activePane="bottomLeft",
        state="frozen",
    )
    cols = ET.SubElement(sheet, "cols")
    for i, width in enumerate(WIDTHS, 1):
        ET.SubElement(
            cols, "col", min=str(i), max=str(i), width=str(width), customWidth="1"
        )
    body = ET.SubElement(sheet, "sheetData")
    for i, row in enumerate(values(records), 1):
        item = ET.SubElement(body, "row", r=str(i))
        for j, value in enumerate(row):
            cell = ET.SubElement(item, "c", t="inlineStr", r=f"{chr(65 + j)}{i}")
            text = ET.SubElement(
                ET.SubElement(cell, "is"), "t", {"xml:space": "preserve"}
            )
            if len(value.encode("utf-16-le")) > 65534 or re.search(
                r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", value
            ):
                raise ValueError(
                    f"Cell {chr(65 + j)}{i} exceeds Excel text limits. Export JSON or CSV to preserve it."
                )
            text.text = value
    ET.SubElement(sheet, "autoFilter", ref=f"A1:I{len(records) + 1}")
    with ZipFile(stream, "w", ZIP_DEFLATED) as z:
        z.writestr(
            "[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        )
        z.writestr(
            "_rels/.rels",
            f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        )
        z.writestr(
            "xl/workbook.xml",
            f'<workbook xmlns="{SHEET}" xmlns:r="{REL}"><sheets><sheet name="Tab inventory" sheetId="1" r:id="rId1"/></sheets></workbook>',
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        )
        z.writestr(
            "xl/worksheets/sheet1.xml",
            ET.tostring(sheet, encoding="utf-8", xml_declaration=True),
        )
