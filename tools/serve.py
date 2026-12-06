# 開発用の サーバー（ブラウザに ファイルを 覚えさせない）
#
#   python tools/serve.py          → http://localhost:8770/
#   python tools/serve.py 8137     → ポート番号を 変える
#
# python -m http.server だと、ブラウザが 古い js を 覚えたまま 使うことが あり、
# 書きかえた 曲や プログラムが 反映されない。この サーバーは 毎回 新しい ファイルを 渡す。

import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # dungeon フォルダ


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
    handler = functools.partial(NoCacheHandler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"http://localhost:{port}/  （{ROOT}）", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
