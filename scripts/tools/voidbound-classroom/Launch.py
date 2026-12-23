"""Serve the extracted Stargazer classroom edition with Python 3.8+."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from urllib.parse import unquote
import webbrowser

DATA = Path(__file__).resolve().with_name('Voidbound.data')


def byte_range(header, size):
    """Audio seeks request one inclusive range. Also accept an open end or suffix."""
    match = re.fullmatch(r'bytes=(\d{0,15})-(\d{0,15})', header)
    if not match or not any(match.groups()):
        return None
    first, last = match.groups()
    start = int(first) if first else max(0, size - int(last))
    end = min(size, int(last) + 1) if first and last else size
    return start, end


class ClassroomServer(ThreadingHTTPServer):
    request_queue_size = 128


class Request(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 20

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            # Navigating away often interrupts streaming media.
            self.close_connection = True

    def do_GET(self):
        self.resource(True)

    def do_HEAD(self):
        self.resource(False)

    def empty(self, status, headers=None):
        self.send_response(status)
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def resource(self, send_body):
        if self.headers.get('Host') != self.server.address:
            return self.empty(403)
        route = unquote(self.path.split('?', 1)[0])
        if route == '/favicon.ico':
            return self.empty(204)
        catalog = self.server.catalog
        if route in catalog['redirects']:
            return self.empty(302, {'Location': catalog['redirects'][route]})
        key = catalog['routes'].get(route)
        if not key:
            return self.empty(404)
        # Never open a path supplied by the browser, even inside the data folder.
        path = DATA / key
        try:
            if path.resolve() != path or DATA not in path.parents:
                return self.empty(404)
            size = path.stat().st_size
        except OSError:
            return self.empty(404)
        part = byte_range(self.headers.get('Range', ''), size)
        start, end = part or (0, size)
        if part and start >= end:
            return self.empty(416, {'Content-Range': f'bytes */{size}'})
        self.send_response(206 if part else 200)
        if part:
            self.send_header('Content-Range', f'bytes {start}-{end - 1}/{size}')
        self.send_header('Content-Type', catalog['mime'].get(path.suffix, 'text/plain'))
        self.send_header('Content-Length', str(end - start))
        for name, value in catalog['headers'].items():
            self.send_header(name, value)
        self.end_headers()
        if send_body and end > start:
            with path.open('rb') as source:
                self.connection.sendfile(source, start, end - start)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-browser', action='store_true', help='Only print the game address.')
    options = parser.parse_args()
    try:
        catalog = json.loads((DATA / 'catalog.json').read_bytes())
    except (OSError, ValueError):
        parser.exit(1, 'Extract the whole ZIP. Keep Launch.py beside the Voidbound.data folder.\n')
    with ClassroomServer(('127.0.0.1', 0), Request) as server:
        server.catalog = catalog
        server.address = f'127.0.0.1:{server.server_port}'
        url = 'http://' + server.address + catalog['home']
        print('Open Stargazer at ' + url, flush=True)
        print('Leave this terminal open while playing. Press Ctrl+C to stop.')
        if not options.no_browser:
            try:
                webbrowser.open(url)
            except (webbrowser.Error, OSError):
                print('Open the printed address in your browser.')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nStargazer stopped.')


if __name__ == '__main__':
    main()
