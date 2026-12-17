# -*- coding: utf-8 -*-
"""
5階（サーバールーム）の 床・壁・天井・扉の 絵を 作る（光が 点滅する アニメーション WebP）

  python tools/dungeon_art/make_b5f_datacenter.py

  img/floor/b5f.webp・img/wall/b5f.webp・img/ceil/b5f.webp … アニメーション WebP（光の 点滅）
  img/door/b5f.webp … アルミの 自動ドア（1枚の 絵。背景 透明）
  img/lock/b5f.webp … 鍵の かかった 自動ドア（赤い LOCK と 赤い ランプ。1枚の 絵。背景 透明）
  img/switch_up/b5f.webp・img/switch_down/b5f.webp … 配電盤の ナイフスイッチ（ON・OFF。1枚の 絵。背景 透明）
  img/gate/b5f.webp … 鉄格子に 電気が 流れる（アニメーション WebP。もとの 格子は img/gate/b5f_back.webp から 読む）
  を 上書きする。前の 絵は img/{種類}/b5f_back.webp に 取って ある。

絵は tools/dungeon_art/b5f_datacenter.html が canvas で 描く（ブラウザで 開くと 動く 見本）。
中で 一時的に サーバーを 立て、Chrome か Edge（ヘッドレス）で そのページを ?dump で 開いて コマを 取り出し、
ここで アニメーション WebP（VP8X ＋ ANIM ＋ ANMF）に まとめる。Pillow などは 使わない。
ゲームでの 動かし方は js/animwebp.js（コマに 分けて、時間で 貼りかえる）。
"""
import base64, functools, http.server, re, struct, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "img"
# ヘッドレスで 動かす ブラウザ（上から 順に、ある ものを 使う。Edge は 何も 返さない ことが あった）
BROWSERS = [r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"]
BROWSER = next((b for b in BROWSERS if Path(b).exists()), BROWSERS[-1])
FRAME_CHUNKS = (b"ALPH", b"VP8 ", b"VP8L")   # コマの 中身に なる チャンク


def chunks(webp):
    """WebP（RIFF）の チャンクを [(名前, 中身)] で 返す"""
    assert webp[:4] == b"RIFF" and webp[8:12] == b"WEBP", "WebP では ない"
    out, p = [], 12
    while p + 8 <= len(webp):
        name, size = webp[p:p + 4], struct.unpack("<I", webp[p + 4:p + 8])[0]
        out.append((name, webp[p + 8:p + 8 + size]))
        p += 8 + size + (size & 1)
    return out


def chunk(name, data):
    return name + struct.pack("<I", len(data)) + data + (b"\0" if len(data) & 1 else b"")


def u24(v):
    return struct.pack("<I", v)[:3]


def animated_webp(frames, w, h):
    """frames：[(1コマの WebP, ミリ秒)] → アニメーション WebP。どの コマも 全体を 描きかえる（まぜない）"""
    alpha = False
    body = b""
    for webp, ms in frames:
        data = b"".join(chunk(n, d) for n, d in chunks(webp) if n in FRAME_CHUNKS)
        alpha = alpha or any(n == b"ALPH" for n, _ in chunks(webp))
        # ANMF：位置（÷2）・幅−1・高さ−1・長さ・flags（2：まぜない、0：そのまま 残す）
        body += chunk(b"ANMF", u24(0) + u24(0) + u24(w - 1) + u24(h - 1) + u24(ms) + bytes([0b10]) + data)
    flags = 0x02 | (0x10 if alpha else 0)                 # アニメーション（＋透明）
    vp8x = chunk(b"VP8X", bytes([flags, 0, 0, 0]) + u24(w - 1) + u24(h - 1))
    anim = chunk(b"ANIM", struct.pack("<IH", 0, 0))         # 背景色・くり返し（0 ＝ ずっと）
    payload = b"WEBP" + vp8x + anim + body
    return b"RIFF" + struct.pack("<I", len(payload)) + payload


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/tools/dungeon_art/b5f_datacenter.html?dump"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
        r = subprocess.run([BROWSER, "--headless=new", f"--user-data-dir={prof}", "--virtual-time-budget=30000", "--dump-dom", url],
                           capture_output=True, encoding="utf-8", errors="replace", timeout=180)
    httpd.shutdown()
    found = re.findall(r'<pre hidden="" data-id="([a-z_]+)" data-i="(\d+)" data-ms="(\d+)">data:image/webp;base64,([^<]+)</pre>', r.stdout)
    if not found:
        sys.exit(f"画像が 取り出せなかった\n{r.stderr[-2000:]}")
    kinds = {}
    for kind, i, ms, b64 in found:
        kinds.setdefault(kind, []).append((int(i), int(ms), base64.b64decode(b64)))
    for kind, list_ in kinds.items():
        list_.sort()
        out = OUT / kind / "b5f.webp"
        if len(list_) == 1:
            data = list_[0][2]                              # 1枚の 絵（扉）
        else:
            data = animated_webp([(webp, ms) for _, ms, webp in list_], 512, 512)
        out.write_bytes(data)
        print(f"作った：img/{kind}/b5f.webp（{len(list_)}コマ・{len(data) // 1024} KB）")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
