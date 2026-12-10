#!/usr/bin/env python3
"""Convert bookmark HTML or a v1 snapshot into occurrence-preserving local exports."""
import argparse
import csv
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit


class BookmarkReader(HTMLParser):
    def __init__(self):
        super().__init__()
        self.signature = False
        self.saw_list = False
        self.saw_folder = False
        self.saw_item = False
        self.stack = []
        self.pending_folder = None
        self.tag = None
        self.label = []
        self.url = None
        self.records = []

    def handle_decl(self, decl):
        if decl.strip().lower() == 'doctype netscape-bookmark-file-1':
            self.signature = True

    def handle_starttag(self, tag, attrs):
        if tag == 'dt' and self.stack:
            self.saw_item = True
        if tag == 'h3' and self.stack:
            self.saw_folder = True
        if tag in ('h3', 'a'):
            self.tag = tag
            self.label = []
            self.url = dict(attrs).get('href')
        elif tag == 'dl':
            self.saw_list = True
            self.stack.append(self.pending_folder)
            self.pending_folder = None

    def handle_data(self, data):
        if self.tag:
            self.label.append(data)

    def handle_endtag(self, tag):
        if tag == 'dl' and self.stack:
            self.stack.pop()
        if tag != self.tag:
            return
        label = ''.join(self.label)
        if tag == 'h3':
            self.pending_folder = label
        else:
            self.records.append(dict(id=f'b{len(self.records)+1}', title=label, url=self.url,
                                     folder=[s for s in self.stack if s is not None]))
        self.tag = None


def read_snapshot(source):
    if source.suffix.lower() in ('.htm', '.html'):
        reader = BookmarkReader()
        reader.feed(source.read_text(encoding='utf-8-sig'))
        reader.close()
        if not (reader.saw_list and (reader.signature or (reader.saw_item and reader.saw_folder))):
            raise ValueError('Expected a Netscape bookmark HTML export')
        return dict(version=1, kind='bookmarks', records=reader.records)
    return json.loads(source.read_text(encoding='utf-8-sig'))


def validate(data):
    if not isinstance(data, dict) or type(data.get('version')) is not int or data['version'] != 1:
        raise ValueError('Expected a version 1 snapshot')
    if data.get('kind') not in ('bookmarks', 'tabs') or not isinstance(data.get('records'), list):
        raise ValueError('Expected kind tabs or bookmarks and a records array')
    ids, slots = set(), set()
    for row in data['records']:
        if not isinstance(row, dict):
            raise ValueError('Expected a record object')
        rid = row.get('id')
        if not isinstance(rid, str) or not rid or rid in ids:
            raise ValueError('Every occurrence needs a unique nonempty string ID')
        ids.add(rid)
        if not isinstance(row.get('title'), str) or (row.get('url') is not None and not isinstance(row['url'], str)):
            raise ValueError(f'Invalid title or URL in {rid}')
        for key in ('folder', 'proposedFolder'):
            if key in row and not (isinstance(row[key], list) and all(isinstance(s, str) for s in row[key])):
                raise ValueError(f'Invalid {key} in {rid}')
        if data['kind'] == 'tabs':
            w, i = row.get('window'), row.get('index')
            if not isinstance(w, str) or not w or type(i) is not int or i < 0 or (w, i) in slots:
                raise ValueError(f'Invalid or duplicate window position in {rid}')
            slots.add((w, i))
            if row.get('group') is not None and not isinstance(row['group'], str):
                raise ValueError(f'Invalid group in {rid}')
            if 'pinned' in row and type(row['pinned']) is not bool:
                raise ValueError(f'Invalid pinned state in {rid}')


def portable(url):
    if not url or any(ord(c) < 32 or c.isspace() for c in url) or chr(92) in url:
        return False
    try:
        parts = urlsplit(url)
        return parts.scheme in ('http', 'https') and bool(parts.hostname) and parts.username is None
    except ValueError:
        return False


def sheet_text(value):
    text = str(value)
    return "'" + text if text.lstrip().startswith(('=', '+', '-', '@')) or text.startswith(('\t', '\r', '\n')) else text


def destination(row, kind):
    if 'proposedFolder' in row:
        return row['proposedFolder']
    if kind == 'bookmarks':
        return row.get('folder', [])
    return [row['window']] + ([row['group']] if row.get('group') else [])


def emit_tree(node, output):
    output.write('<DL><p>\n')
    for entry in node:
        if isinstance(entry, tuple):
            name, children = entry
            output.write(f'<DT><H3>{escape(name)}</H3>\n')
            emit_tree(children, output)
        else:
            output.write(f'<DT><A HREF="{escape(entry["url"], quote=True)}">{escape(entry["title"])}</A>\n')
    output.write('</DL><p>\n')


def export(data, directory):
    rows = data['records']
    ordered = sorted(rows, key=lambda r: (r['window'], r['index'])) if data['kind'] == 'tabs' else rows
    tree, folders = [], {}
    kept = 0
    for row in ordered:
        if not portable(row.get('url')):
            continue
        parent, path = tree, ()
        for name in destination(row, data['kind']):
            path += (name,)
            if path not in folders:
                folders[path] = []
                parent.append((name, folders[path]))
            parent = folders[path]
        parent.append(row)
        kept += 1
    directory.mkdir(mode=0o700)
    try:
        (directory/'snapshot.json').write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
        with (directory/'inventory.csv').open('x', encoding='utf-8', newline='') as f:
            writer = csv.writer(f)
            writer.writerow(['id','title','url','folder','window','index','group','pinned','destination','in_html'])
            for row in ordered:
                cells = [row['id'], row['title'], row.get('url') or '', json.dumps(row.get('folder', []), ensure_ascii=False),
                         row.get('window', ''), row.get('index', ''), row.get('group') or '', row.get('pinned',''),
                         json.dumps(destination(row, data['kind']), ensure_ascii=False), portable(row.get('url'))]
                writer.writerow([sheet_text(v) for v in cells])
        with (directory/'bookmarks.html').open('x', encoding='utf-8') as f:
            f.write('<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n')
            emit_tree(tree, f)
    except BaseException:
        for name in ('snapshot.json','inventory.csv','bookmarks.html'):
            (directory/name).unlink(missing_ok=True)
        directory.rmdir()
        raise
    print(f'{len(rows)} occurrences | {kept} HTML links | {len(rows)-kept} omitted from HTML')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path, help='A new local directory')
    args = parser.parse_args()
    try:
        data = read_snapshot(args.source)
        validate(data)
        export(data, args.output)
    except (ValueError, OSError) as error:
        parser.exit(1, f'Export failed: {error}\n')


if __name__ == '__main__':
    main()
