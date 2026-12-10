# -*- coding: utf-8 -*-
"""
ダンジョンの 絵を 階ごとの WebP に する（img/{種類}/{階の id}.webp）

  python tools/dungeon_art/make_webp.py          まだ WebP が ない ものだけ 作る
  python tools/dungeon_art/make_webp.py --force  ぜんぶ 作り直す（差し替えた 本番の 絵も 上書きする ので 注意）

種類：wall 壁・floor 床・ceil 天井・door 扉・lock 鍵の 扉・switch_up / switch_down レバー・wall_msg 文字の 板
      gate 格子戸・stairs_down / stairs_up 階段・elevator エレベーター・damage ダメージ床・message メッセージの 床
いまの コードで 描いた ドット絵（js/dungeontex.js）を 512×512 に して、ゲームと 同じ 見た目に なるように
色味（各階の wallTint）を 焼きこむ（扉・鍵の 扉は 背景 透明で 色味なし。ゲームが 壁の 絵に 重ねる）。
新しい 階を 足したら、もう 一度 動かすと その 階の 分だけ 作る。
中で 一時的に サーバーを 立て、Edge（ヘッドレス）で tools/dungeon_art/make_webp.html を 開いて 描いた 画像を 取り出す。
"""
import base64, functools, http.server, re, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "img"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def main():
    force = "--force" in sys.argv[1:]

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/tools/dungeon_art/make_webp.html?dump"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
        r = subprocess.run([EDGE, "--headless=new", f"--user-data-dir={prof}", "--virtual-time-budget=30000", "--dump-dom", url],
                           capture_output=True, encoding="utf-8", errors="replace", timeout=180)
    httpd.shutdown()
    found = re.findall(r'<pre hidden="" data-id="([a-z_]+/[a-z0-9_]+\.webp)">data:image/webp;base64,([^<]+)</pre>', r.stdout)
    if not found:
        sys.exit(f"画像が 取り出せなかった\n{r.stderr[-2000:]}")
    made = kept = 0
    for name, b64 in found:
        out = OUT / name
        if out.exists() and not force:
            kept += 1
            continue
        out.parent.mkdir(exist_ok=True)
        out.write_bytes(base64.b64decode(b64))
        print(f"作った：img/{name}")
        made += 1
    print(f"作った {made}・そのまま {kept}（全部で {len(found)}）")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
