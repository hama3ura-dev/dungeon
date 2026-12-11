# -*- coding: utf-8 -*-
"""
アプリの アイコン（img/icon-512.png・img/icon-192.png）を tools/icon/icon.html から 作る

  python tools/icon/make_icons.py

中で 一時的に サーバーを 立て、Edge（ヘッドレス）で icon.html を 開いて 描いた 画像を 取り出す。
"""
import base64, functools, http.server, re, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
# Edge の ヘッドレスが 何も 返さない PC が あるので、そのときは Chrome で 作る
BROWSERS = [EDGE, r"C:\Program Files\Google\Chrome\Application\chrome.exe"]


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/tools/icon/icon.html?dump"
    for exe in [b for b in BROWSERS if Path(b).exists()]:
        # ブラウザが 一時フォルダを つかんだまま のことが あるので、消せなくても 止めない
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
            r = subprocess.run([exe, "--headless=new", f"--user-data-dir={prof}", "--virtual-time-budget=8000", "--dump-dom", url],
                               capture_output=True, encoding="utf-8", errors="replace", timeout=120)
        if 'id="icon-512"' in r.stdout:
            break
    httpd.shutdown()
    for size in (512, 192):
        m = re.search(rf'<pre id="icon-{size}"[^>]*>data:image/png;base64,([^<]+)</pre>', r.stdout)
        if not m:
            sys.exit(f"icon-{size} が 取り出せなかった\n{r.stderr[-2000:]}")
        out = ROOT / "img" / f"icon-{size}.png"
        out.write_bytes(base64.b64decode(m.group(1)))
        print(f"作った：{out}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
