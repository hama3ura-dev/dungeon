# -*- coding: utf-8 -*-
"""
モンスター・ボスの 絵を WebP に する（img/monster/{id}.webp）

  python tools/monster/make_webp.py          まだ WebP が ない モンスターだけ 作る
  python tools/monster/make_webp.py --force  ぜんぶ 作り直す（差し替えた 本番の 絵も 上書きする ので 注意）

いまの 仮の 絵（js/monsters/*.js の img の SVG）に 色違い（tint）を 焼きこんで、512×512 の WebP に する。
あとで 本番の 2D 画像に するときは、同じ 名前の WebP を 上書きする だけで よい（js/monsterart.js）。
中で 一時的に サーバーを 立て、Edge（ヘッドレス）で tools/monster/make_webp.html を 開いて 描いた 画像を 取り出す。
"""
import base64, functools, http.server, re, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "img" / "monster"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def main():
    force = "--force" in sys.argv[1:]

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/tools/monster/make_webp.html?dump"
    with tempfile.TemporaryDirectory() as prof:
        r = subprocess.run([EDGE, "--headless=new", f"--user-data-dir={prof}", "--virtual-time-budget=60000", "--dump-dom", url],
                           capture_output=True, encoding="utf-8", errors="replace", timeout=180)
    httpd.shutdown()
    found = re.findall(r'<pre hidden="" data-id="([^"]+)">data:image/webp;base64,([^<]+)</pre>', r.stdout)
    if not found:
        sys.exit(f"画像が 取り出せなかった\n{r.stderr[-2000:]}")
    made = kept = 0
    for mid, b64 in found:
        out = OUT / f"{mid}.webp"
        if out.exists() and not force:
            print(f"そのまま（もう ある）：{out.name}")
            kept += 1
            continue
        out.write_bytes(base64.b64decode(b64))
        print(f"作った：{out.name}")
        made += 1
    print(f"作った {made}・そのまま {kept}（全部で {len(found)}）")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
