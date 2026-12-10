import contextlib
import io
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "skills/tabhoard/scripts/tabhoard"
FIXTURE = ROOT / "examples/studio-session.json"


class LiveCliTest(unittest.TestCase):
    def test_interactive_excel_writes_one_row_per_occurrence(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "tabs.xlsx"
            result = subprocess.run(
                [sys.executable, CLI, "finish", FIXTURE],
                input=f"2\n{output}\n",
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn("Google Sheet", result.stdout)
            with ZipFile(output) as book:
                xml = ET.fromstring(book.read("xl/worksheets/sheet1.xml"))
                self.assertEqual(len(xml.findall(".//{*}row")), 5)
                self.assertEqual(xml.find(".//{*}pane").get("state"), "frozen")
                self.assertFalse(xml.findall(".//{*}f"))

    def test_google_sheet_uses_literal_cells_and_verifies_ids(self):
        with patch.object(sys, "path", [str(CLI.parent), *sys.path]):
            mod = runpy.run_path(str(CLI))
        requests = []

        def service(req, timeout):
            requests.append(req)
            if req.get_method() == "POST":
                result = {
                    "spreadsheetId": "synthetic-sheet",
                    "spreadsheetUrl": "https://example.org/sheet",
                }
            else:
                result = {"values": [["Tab"], ["t1"], ["t2"], ["t3"], ["t4"]]}
            return io.BytesIO(json.dumps(result).encode())

        with (
            patch.dict(
                os.environ, {"GOOGLE_OAUTH_ACCESS_TOKEN": "synthetic-test-token"}
            ),
            patch("urllib.request.urlopen", side_effect=service),
            patch.object(sys, "argv", [str(CLI), "sheets", str(FIXTURE)]),
            contextlib.redirect_stdout(io.StringIO()) as report,
        ):
            old_mask = os.umask(0o077)
            try:
                mod["main"]()
            finally:
                os.umask(old_mask)
        self.assertIn("Verified 4 tab rows", report.getvalue())
        rows = json.loads(requests[0].data)["sheets"][0]["data"][0]["rowData"]
        self.assertEqual(len(rows), 5)
        self.assertTrue(
            all(
                set(cell["userEnteredValue"]) == {"stringValue"}
                for row in rows
                for cell in row["values"]
            )
        )
        self.assertIn("synthetic-sheet/values/", requests[1].full_url)

    @unittest.skipIf(sys.platform == "win32", "Unix native host")
    def test_scoped_setup_and_teardown(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "chrome"
            state = Path(tmp) / "state"
            env = {**os.environ, "TABHOARD_STATE_DIR": str(state)}
            configuration = ["--chrome-data-dir", str(directory)]
            subprocess.run(
                [sys.executable, CLI, "setup", "a" * 32, *configuration],
                env=env,
                check=True,
                capture_output=True,
            )
            manifest = directory / "NativeMessagingHosts/org.tabhoard.bridge.json"
            self.assertEqual(
                json.loads(manifest.read_text())["allowed_origins"],
                ["chrome-extension://" + "a" * 32 + "/"],
            )
            subprocess.run(
                [sys.executable, CLI, "teardown", *configuration],
                env=env,
                check=True,
                capture_output=True,
            )
            self.assertFalse(manifest.exists())
            self.assertFalse(state.exists())
