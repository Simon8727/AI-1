"""Run the account integration preview on loopback with an ephemeral database."""
import mimetypes
from pathlib import Path
import tempfile
import account

root = Path(__file__).resolve().parent
public = {"index.html", "public.js", "public.css", "account.js", "account.css", "ui.js", "voyage.js"}
assets = {"styles.css", "home.css", "voyage.css", "portal-theme.css", "unified-theme.css",
          "starfield.js", "orbit-compute.svg", "star-mark.svg", "star-sky.webp"}


class Preview(account.Handler):
    def do_GET(self):
        url = self.path.split("?")[0]
        if url.startswith(account.PREFIX):
            return super().do_GET()
        name = "index.html" if url == "/" else url.removeprefix("/assets/")
        if name in public:
            path = root / name
        elif name in assets:
            path = root.parent / "assets" / name
        else:
            return self.send_error(404)
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    account.ORIGIN = "http://localhost:8193"
    with tempfile.TemporaryDirectory() as tmp:
        account.DATABASE = str(Path(tmp) / "preview.sqlite3")
        account.initialize()
        account.ThreadingHTTPServer(("127.0.0.1", 8193), Preview).serve_forever()
