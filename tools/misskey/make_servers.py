# -*- coding: utf-8 -*-
"""
酒場の ログインで 選べる Misskey サーバーの 一覧（js/misskey-servers.js）を 作る

  python tools/misskey/make_servers.py            ユーザー 1000人 以上の サーバー（最大 60）
  python tools/misskey/make_servers.py 500 100    ユーザー 500人 以上・最大 100

もとの データは joinmisskey の サーバー一覧（https://instanceapp.misskey.page/instances.json。約 5MB）。
ゲームが 毎回 これを 読むと 重いので、ここで 必要な ぶん（名前と ユーザー数）だけを 取り出して js に する。
一覧に ない サーバーの 人は、ゲームの 画面で「そのほか」を 選んで 手で 入力できる。
"""
import json, sys, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "js" / "misskey-servers.js"
SRC = "https://instanceapp.misskey.page/instances.json"


def main():
    min_users = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
    limit = int(sys.argv[2]) if len(sys.argv) > 2 else 60
    req = urllib.request.Request(SRC, headers={"User-Agent": "dungeon-tools"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.load(r)
    rows = []
    for x in data["instancesInfos"]:
        if x.get("isAlive") is False:
            continue
        users = (((x.get("nodeinfo") or {}).get("usage") or {}).get("users") or {}).get("total") or 0
        if users < min_users:
            continue
        name = (x.get("name") or (x.get("meta") or {}).get("name") or x["url"]).strip()
        rows.append({"host": x["url"], "name": " ".join(name.split()), "users": users})
    rows.sort(key=lambda r: -r["users"])
    rows = rows[:limit]
    lines = [
        "// 酒場の ログインで 選べる Misskey サーバー（ユーザーの 多い 順）",
        f"// tools/misskey/make_servers.py が 作った ファイル（{date.today().isoformat()}・ユーザー {min_users}人 以上・{len(rows)}件）。手で 書きかえない",
        f"// もとの データ：{SRC}",
        "export const MISSKEY_SERVERS = [",
        *[f"  {json.dumps(r, ensure_ascii=False)}," for r in rows],
        "];",
        "",
    ]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"作った：{OUT}（{len(rows)}件）")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
