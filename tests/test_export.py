import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from html.parser import HTMLParser


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT/'skills/tabhoard/scripts/export_links.py'


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.urls.append(dict(attrs)['href'])


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name)
        self.output = self.folder/'out'

    def run_export(self, source):
        return subprocess.run([sys.executable, str(SCRIPT), str(source), str(self.output)],
                              capture_output=True, text=True)

    def test_session_at_scale(self):
        records = [dict(id=str(i), window=f'Window {i//50}', index=i%50,
                        title='=formula' if i==2 else 'Chair <repair>', url='https://example.org/?item=M6&x=2',
                        group='Repair', pinned=True) for i in range(500)]
        records[1].update(url='chrome://settings/', title='')
        records[3]['url'] = None
        records[4]['url'] = 'https://user:pass@example.org/'
        source = self.folder/'session.json'
        data = dict(version=1, kind='tabs', records=records, warnings=['one unavailable title'])
        source.write_text(json.dumps(data))
        self.assertEqual(self.run_export(source).returncode, 0)
        self.assertEqual(json.loads((self.output/'snapshot.json').read_text()), data)
        with (self.output/'inventory.csv').open(newline='') as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(len(rows), 500)
        self.assertEqual(rows[2]['title'], "'=formula")
        links = Links()
        links.feed((self.output/'bookmarks.html').read_text())
        self.assertEqual(links.urls, ['https://example.org/?item=M6&x=2']*497)
        self.assertNotEqual(self.run_export(source).returncode, 0)
        self.assertEqual(json.loads((self.output/'snapshot.json').read_text()), data)

    def test_reject_generic_web_page(self):
        source = self.folder/'page.html'
        source.write_text('<a href="https://example.org/">Login</a>')
        self.assertNotEqual(self.run_export(source).returncode, 0)
        self.assertFalse(self.output.exists())

    def test_empty_bookmark_export(self):
        source = self.folder/'empty.html'
        source.write_text('<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p></DL>')
        self.assertEqual(self.run_export(source).returncode, 0)
        self.assertEqual(json.loads((self.output/'snapshot.json').read_text())['records'], [])

    def test_bookmark_paths_entities_and_duplicates(self):
        source = self.folder/'bookmarks.html'
        source.write_text('<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>A &amp; B</H3><DL>'
                          '<DT><A HREF="https://example.org/?a=1&amp;b=2">one</A>'
                          '<DT><H3>Parts</H3><DL><DT><A HREF="https://example.org/?a=1&amp;b=2">two</A></DL></DL></DL>')
        self.assertEqual(self.run_export(source).returncode, 0)
        rows = json.loads((self.output/'snapshot.json').read_text())['records']
        self.assertEqual([r['folder'] for r in rows], [['A & B'], ['A & B', 'Parts']])
        self.assertEqual([r['url'] for r in rows], ['https://example.org/?a=1&b=2']*2)

    def test_conflicting_positions(self):
        source = self.folder/'bad.json'
        r = dict(id='a', window='one', index=0, title='X', url=None)
        source.write_text(json.dumps(dict(kind='tabs', version=1, records=[r, dict(r, id='b')])))
        self.assertNotEqual(self.run_export(source).returncode, 0)
        self.assertFalse(self.output.exists())


if __name__ == '__main__':
    unittest.main()
