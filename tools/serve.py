"""Local NaraMotion preview, including HTML5 video byte-range requests.

Run from the repository: python tools/serve.py 8765
"""
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial


class PreviewHandler(SimpleHTTPRequestHandler):
    range_count = None

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        self.range_count = None
        header = self.headers.get("Range")
        path = Path(self.translate_path(self.path))
        if not header or not path.is_file():
            return super().send_head()
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", header)
        try:
            source = path.open("rb")
        except OSError:
            self.send_error(404, "File not found")
            return None
        length = path.stat().st_size
        if match and (match[1] or match[2]):
            start = int(match[1]) if match[1] else max(0, length - int(match[2]))
            end = min(length - 1, int(match[2])) if match[1] and match[2] else length - 1
        else:
            start, end = length, length - 1
        if start >= length or end < start:
            source.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{length}")
            self.end_headers()
            return None
        self.range_count = end - start + 1
        source.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Range", f"bytes {start}-{end}/{length}")
        self.send_header("Content-Length", str(self.range_count))
        self.end_headers()
        return source

    def copyfile(self, source, output):
        if self.range_count is None:
            return super().copyfile(source, output)
        remaining = self.range_count
        while remaining > 0:
            chunk = source.read(min(128 * 1024, remaining))
            if not chunk:
                break
            output.write(chunk)
            remaining -= len(chunk)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f"NaraMotion preview at http://127.0.0.1:{port}/", flush=True)
    with ThreadingHTTPServer(("127.0.0.1", port), partial(PreviewHandler, directory=str(root))) as server:
        server.serve_forever()
