# -*- coding: utf-8 -*-
"""
タイトルの ロゴ（img/logo.png）を tools/logo/logo.html から 作る

  python tools/logo/make_logo.py                 img/logo.png を 作る
  python tools/logo/make_logo.py --sample 出力先   タイトルの 背景つきの 見本も 書き出す

中で 一時的に サーバーを 立て、Edge（ヘッドレス）で logo.html を 開いて 描いた 画像を 取り出す。
"""
import base64, functools, http.server, re, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/tools/logo/logo.html?dump"
    with tempfile.TemporaryDirectory() as prof:
        r = subprocess.run([EDGE, "--headless=new", f"--user-data-dir={prof}", "--virtual-time-budget=10000", "--dump-dom", url],
                           capture_output=True, encoding="utf-8", errors="replace", timeout=120)
    httpd.shutdown()
    outs = {"logo": ROOT / "img" / "logo.png"}
    if "--sample" in sys.argv:
        outs = {"sample": Path(sys.argv[sys.argv.index("--sample") + 1])}
    for key, out in outs.items():
        m = re.search(rf'<pre id="{key}"[^>]*>data:image/png;base64,([^<]+)</pre>', r.stdout)
        if not m:
            sys.exit(f"{key} が 取り出せなかった\n{r.stderr[-2000:]}")
        out.write_bytes(base64.b64decode(m.group(1)))
        print(f"作った：{out}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
