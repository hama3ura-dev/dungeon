# -*- coding: utf-8 -*-
"""
モンスターの 一覧を エクセル（tools/monsters.xlsx）に 書き出す

  python tools/monsters_xlsx.py          js/monsters/monster1〜5.js・boss.js と 各階の ボス戦（js/maps/b1f〜b5f.js）から 作り直す

シート
  ・モンスター一覧：1体 1行（階の 順、ボスは その階の いちばん 下）。「平均」は 式
  ・出現テーブル：階ごとの 出てくる 組み合わせと 出やすさ（式）。ボス戦の 顔ぶれも
見るための 一覧。値を 変えるときは js の ほうを 直して、もう一度 これを 動かす。
"""
import json, subprocess, sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "tools" / "monsters.xlsx"
FONT = "Meiryo UI"
HEAD_FILL = PatternFill("solid", fgColor="44546A")
BOSS_FILL = PatternFill("solid", fgColor="FCE4D6")      # ボスの 行
FLOOR_FILL = PatternFill("solid", fgColor="F2F2F2")     # 階の 区切り（偶数の 階）
THIN = Side(style="thin", color="BFBFBF")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
ELEM = {"fire": "火", "ice": "氷", "thunder": "雷", "holy": "聖"}
STATUS = {"sleep": "眠り", "poison": "毒"}
TARGET = {"one": "1人", "all": "全員", "ally": "仲間1体", "allyAll": "仲間全員", "self": "自分"}


def load():
    js = """
const root = process.argv[1];
const out = { floors: [], bosses: [], fights: [] };
for (let n = 1; n <= 5; n++) {
  const m = await import(`file:///${root}/js/monsters/monster${n}.js`);
  out.floors.push({ monsters: m.monsters, encounters: m.encounters });
  out.fights.push((await import(`file:///${root}/js/maps/b${n}f.js`)).default.boss ?? null);
}
out.bosses = (await import(`file:///${root}/js/monsters/boss.js`)).monsters;
console.log(JSON.stringify(out));
"""
    r = subprocess.run(["node", "--input-type=module", "-e", js, str(ROOT).replace("\\", "/")],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        sys.exit("js の モンスターを 読めない：\n" + r.stderr)
    return json.loads(r.stdout)


def rng(v):
    return v if isinstance(v, list) else [v, v]


def skill_text(m):
    """特技の 欄：spell（攻撃の かわりに 使う 特技）と、吸血（drain）など 打撃に つく 特技"""
    parts = [spell_text(m["spell"])] if m.get("spell") else []
    if m.get("drain"):
        parts.append(f"吸血（打撃の {m['drain']}%。与えた ダメージの ぶん HP 回復）")
    return "\n".join(parts) or None


def spell_text(s):
    """特技（spell）・呪文（spells の 1つ）を 1行の 文に"""
    parts = [f"{s['name']}（{TARGET.get(s.get('target'), s.get('target', ''))}"]
    if "dmg" in s:
        parts.append(f"{s['dmg'][0]}〜{s['dmg'][1]} ダメージ")
    if "status" in s:
        parts.append(f"{STATUS.get(s['status'], s['status'])} {s.get('statusChance', 100)}%")
    if "heal" in s:
        parts.append(f"回復 {s['heal'][0]}〜{s['heal'][1]}")
    if "buffDef" in s:
        parts.append(f"防御 +{s['buffDef']}")
    if s.get("drain"):
        parts.append("与えた ダメージの ぶん 回復")
    if "mp" in s:
        parts.append(f"MP {s['mp']}")
    if "chance" in s:
        parts.append(f"{s['chance']}%")
    return parts[0] + " " + "・".join(parts[1:]) + "）"


def head(ws, row, names, widths):
    for k, (name, w) in enumerate(zip(names, widths), 1):
        c = ws.cell(row, k, name)
        c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
        c.fill = HEAD_FILL
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = BOX
        ws.column_dimensions[get_column_letter(k)].width = w
    ws.row_dimensions[row].height = 30


def title(ws, text, note):
    ws.sheet_view.showGridLines = False
    ws["A1"] = text
    ws["A1"].font = Font(name=FONT, size=14, bold=True)
    ws["A3"] = note
    ws["A3"].font = Font(name=FONT, size=9, color="595959")


def cell(ws, r, k, v, center=False, fill=None, fmt=None):
    c = ws.cell(r, k, v)
    c.font = Font(name=FONT, size=10)
    c.border = BOX
    c.alignment = Alignment(horizontal="center" if center else None, vertical="center", wrap_text=not center)
    if fill:
        c.fill = fill
    if fmt:
        c.number_format = fmt
    return c


COLS = [
    ("階", 5), ("種類", 7), ("名前", 18), ("id", 16), ("Lv", 5),
    ("HP 最小", 6), ("HP 最大", 6), ("HP 平均", 7), ("防御", 6), ("素早さ", 7),
    ("攻撃 最小", 6), ("攻撃 最大", 6), ("攻撃 平均", 7), ("攻撃 回数", 6), ("命中 +", 6), ("毒に する %", 7), ("吸血 %", 6),
    ("弱点（1.5倍）", 9), ("効きにくい（0.5倍）", 10), ("眠り 耐性 %", 7), ("毒 耐性 %", 7), ("ちんもく 耐性 %", 8),
    ("特技（攻撃の かわりに 使う）", 30), ("MP", 5), ("呪文を 唱える %", 7), ("呪文", 44),
    ("経験値", 8), ("お金 最小", 7), ("お金 最大", 7), ("大きさ", 6), ("絵", 26),
]


def monster_sheet(wb, d):
    ws = wb.active
    ws.title = "モンスター一覧"
    count = sum(len(f["monsters"]) for f in d["floors"]) + len(d["bosses"])
    title(ws, f"モンスター一覧（ゲームに 入っている {count}体）",
          "すべて js/monsters/monster1〜5.js・boss.js から 写した 値（python tools/monsters_xlsx.py で 作り直す）。"
          "値を 変えるときは js を 直す。「平均」は 式。オレンジの 行は その階の ボス")
    HEAD = 5
    head(ws, HEAD, [n for n, _ in COLS], [w for _, w in COLS])
    r = HEAD + 1
    for n, f in enumerate(d["floors"], 1):
        rows = [(m, False) for m in f["monsters"]]
        fight = d["fights"][n - 1]                              # その階の ボス戦の 1体目が ボス
        boss = fight and next((b for b in d["bosses"] if b["id"] == fight["enemies"][0]["id"]), None)
        if boss:
            rows.append((boss, True))
        for m, boss in rows:
            fill = BOSS_FILL if boss else (FLOOR_FILL if n % 2 == 0 else None)
            hp, atk, gold = rng(m["hp"]), rng(m["atk"]), rng(m.get("gold", 0))
            vals = [
                (f"{n}階", True), ("ボス" if boss else "ふつう", True), (m["name"], False), (m["id"], False), (m["level"], True),
                (hp[0], True), (hp[1], True), (f"=ROUND((F{r}+G{r})/2,1)", True), (m.get("def", 0), True), (m.get("agi", 0), True),
                (atk[0], True), (atk[1], True), (f"=ROUND((K{r}+L{r})/2,1)", True), (m.get("attacks", 1), True),
                (m.get("hitBonus") or None, True), (m.get("poison") or None, True), (m.get("drain") or None, True),
                ("・".join(ELEM.get(e, e) for e in m.get("weak", [])) or None, True),
                ("・".join(ELEM.get(e, e) for e in m.get("resist", [])) or None, True),
                (m.get("sleepResist") or None, True), (m.get("poisonResist") or None, True), (m.get("silenceResist") or None, True),
                (skill_text(m), False),
                (m.get("mp") or None, True), ((m.get("castChance", 50) if m.get("spells") else None), True),
                ("\n".join(spell_text(s) for s in m.get("spells", [])) or None, False),
                (m.get("exp", 0), True), (gold[0], True), (gold[1], True), (m.get("size") or None, True), (m.get("img"), False),
            ]
            for k, (v, center) in enumerate(vals, 1):
                cell(ws, r, k, v, center, fill, "0.0" if k in (8, 13) else None)
            r += 1
    last = r - 1
    ws.freeze_panes = ws.cell(HEAD + 1, 5)
    ws.auto_filter.ref = f"A{HEAD}:{get_column_letter(len(COLS))}{last}"
    notes = [
        "見かた",
        "HP・攻撃・お金：出てくる たびに 最小〜最大の あいだで 決まる。攻撃は 1回の ダメージ（味方の 防御を 引く）",
        "Lv：命中・回避・眠りやすさに 効く。素早さ：行動の 順番と 回避",
        "弱点：その 属性の 呪文・武器で ダメージ 1.5倍。効きにくい：0.5倍（火・氷・雷・聖）",
        "耐性 %：その 状態に ならない 確率（100 なら ならない）",
        "吸血 %：打撃が 吸血に なる 確率。吸血の ときは 与えた ダメージの ぶん 自分の HPが 回復する",
        "特技：その %の ターンに 攻撃の かわりに 使う。ダメージは 防御を 無視する（ぼうぎょ 中なら 半分）",
        "呪文：MPを 使う。「呪文を 唱える %」の ターンに、役に 立つ ものから 1つ（回復は 仲間の HPが 6割 未満の ときだけ）。MPが 切れたら ふつうに 攻撃",
        "大きさ：絵の 大きさの 倍率（ふつう 200px）。絵：img/monster/{id}.webp が あれば そちらを 使う",
    ]
    r = last + 3
    for k, t in enumerate(notes):
        c = ws.cell(r + k, 1, t)
        c.font = Font(name=FONT, size=10 if k else 11, bold=k == 0)
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


def encounter_sheet(wb, d):
    ws = wb.create_sheet("出現テーブル")
    title(ws, "階ごとの 出現テーブル（ふつうの 戦闘で 出てくる 組み合わせ）",
          "js/monsters/monster1〜5.js の encounters と、各階の ボス戦（js/maps/b1f〜b5f.js の boss）。重みが 大きいほど 出やすい。「出やすさ」は 式")
    HEAD = 5
    head(ws, HEAD, ["階", "重み", "出やすさ", "組み合わせ（数は 出てくる はば）"], [6, 7, 10, 60])
    names = {m["id"]: m["name"] for f in d["floors"] for m in f["monsters"]}
    names.update({m["id"]: m["name"] for m in d["bosses"]})
    r = HEAD + 1
    for n, f in enumerate(d["floors"], 1):
        first = r
        last = r + len(f["encounters"]) - 1
        fill = FLOOR_FILL if n % 2 == 0 else None
        for e in f["encounters"]:
            group = "　＋　".join(
                f"{names.get(x['id'], x['id'])} {x['count'][0]}〜{x['count'][1]}" if x["count"][0] != x["count"][1]
                else f"{names.get(x['id'], x['id'])} {x['count'][0]}"
                for x in e["enemies"])
            cell(ws, r, 1, f"{n}階", True, fill)
            cell(ws, r, 2, e["weight"], True, fill)
            cell(ws, r, 3, f"=B{r}/SUM($B${first}:$B${last})", True, fill, "0%")
            cell(ws, r, 4, group, False, fill)
            r += 1
    r += 1
    head(ws, r, ["階", "", "", "ボス戦の 顔ぶれ"], [6, 7, 10, 60])
    r += 1
    for n, b in enumerate(d["fights"], 1):
        if not b:
            continue
        group = "　＋　".join(f"{names.get(x['id'], x['id'])} {x['count']}" for x in b["enemies"])
        cell(ws, r, 1, f"{n}階", True, BOSS_FILL)
        cell(ws, r, 2, None, True, BOSS_FILL)
        cell(ws, r, 3, None, True, BOSS_FILL)
        cell(ws, r, 4, group, False, BOSS_FILL)
        r += 1
    ws.freeze_panes = ws.cell(HEAD + 1, 1)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    d = load()
    wb = Workbook()
    monster_sheet(wb, d)
    encounter_sheet(wb, d)
    wb.save(XLSX)
    print(f"書き出した：{XLSX}")


if __name__ == "__main__":
    main()
