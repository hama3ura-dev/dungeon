# -*- coding: utf-8 -*-
"""
塔の 地図 ⇔ エクセル（tools/maps.xlsx）の 変換

  python tools/maps_xlsx.py export          js/maps/b1f.js〜b5f.js の 地図を maps.xlsx に 書き出す（シート B1〜B5 と「書き方」）
  python tools/maps_xlsx.py import B1       maps.xlsx の シート B1 の 地図を js/maps/b1f.js の layout に 書きこむ
  python tools/maps_xlsx.py import all      B1〜B5 を すべて 書きこむ
  python tools/maps_xlsx.py check           js の 地図と アトリビュートエリア（switches・messages・warps など）を 調べる

シートの 形（1つの 階 = 1つの シート）
  ・地図は 33行 × 33列（16マス ＋ 壁）。幅の 広い 列・高い 行が マス、細い 列・低い 行が 壁
  ・マス（広い ところ）に 文字：S > @ G E P Z R M W a〜z（空白は 通路）。マスを 塗りつぶす（か X）＝ 岩
  ・壁（細い ところ）：塗りつぶし ＝ 壁、何も ない ＝ 通れる。文字：D L H # $ m と 一方通行の ^ > v <
  ・座標は 左下の マスが (0,0)。右へ x、上へ y が 増える（ゲームの 画面の X・Y と 同じ）。地図の 上が 北
  ・まわりの 青い 帯の 数字が 座標。いちばん 外の 壁は 何も 書かなくても 壁に なる

js の ファイルの layout 以外（ボス・宝箱の 中身・switches・messages・warps など）は さわらない。
"""
import json, re, subprocess, sys
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "tools" / "maps.xlsx"
FLOORS = [f"b{n}f" for n in range(1, 6)]
SHEET = {f: f"B{n}" for n, f in enumerate(FLOORS, 1)}

N = 16                      # 1辺の マスの 数
SIZE = 2 * N + 1            # 地図の 文字の 行・列の 数（壁を ふくむ）
TOP, LEFT = 3, 2            # 地図の 左上の セル B3（3行目・2列目）。1行目 題名、2行目 と 36行目 x の 数字、A列 と AI列 y の 数字
CELL_OK = set(" SGEPZRMWX>@") | set("abcdefghijklmnopqrstuvwxyz")
EDGE_OK = set(" -|DLH#$m^>v<")
FONT = "Meiryo UI"

WALL_FILL = PatternFill("solid", fgColor="404040")
BAND_FILL = PatternFill("solid", fgColor="0070C0")
THIN = Side(style="thin", color="D9D9D9")
GRID = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

# 文字の 色分け（条件付き書式。セルに 文字を 打つと 色が 付く）。(文字, マス か 壁 か, 背景, 文字色, 意味)
LEGEND = [
    ("S", "マス", "9DC3E6", "000000", "下り階段（1階は 街へ）。上の 階から 来たときも ここに 着く"),
    (">", "マス", "A9D08E", "000000", "上り階段（@ の ない 階は 手前に その階の ボス）"),
    ("G", "マス", "FFD966", "000000", "藍の 部屋（5階だけ）"),
    ("E", "マス", "8EA9DB", "000000", "エレベーター（各階 1つ）"),
    ("P", "マス", "F4B084", "000000", "ダメージ床（強さは damageFloor）"),
    ("Z", "マス", "595959", "FFFFFF", "ダークゾーン"),
    ("R", "マス", "F8CBAD", "C00000", "玄室（かならず 戦闘・勝つと 宝箱）"),
    ("M", "マス", "FFFFFF", "000000", "メッセージの 床（文は messages）"),
    ("W", "マス", "D9C3FF", "5B2C9F", "ワープ（行き先は warps）"),
    ("a〜z", "マス", "FFF2CC", "7F6000", "宝箱（中身は chests）"),
    ("（塗る）", "マス", "262626", "FFFFFF", "岩（X）。マス まるごと 壁。扉や ワープで 入ると「いしのなかにいる」で 全滅"),
    ("（塗る）", "壁", "404040", "FFFFFF", "壁"),
    ("D", "壁", "F4B183", "000000", "扉"),
    ("L", "壁", "FF7C80", "000000", "鍵の かかった 扉（その階の 鍵で 開く）"),
    ("H", "壁", "A6A6A6", "000000", "すり抜ける 壁（見た目は 壁、両方から 通れる）"),
    ("#", "壁", "BDD7EE", "1F4E79", "格子戸（スイッチで 開く）"),
    ("$", "壁", "FFD966", "7F6000", "壁の スイッチ（つながりは switches）"),
    ("m", "壁", "E7E6E6", "000000", "メッセージの 壁（文と 読める 側は messages）"),
    ("^ > v <", "壁", "FFE699", "000000", "一方通行の 扉（矢印の 向きへ だけ 通れる。^ 北・> 東・v 南・< 西）"),
    ("@", "マス", "C00000", "FFFFFF", "ボス（踏むと その階の ボス戦。倒さなくても > は 上れる。各階 1つまで）"),
]
CELL_COLORS = {"S": 0, ">": 1, "G": 2, "E": 3, "P": 4, "Z": 5, "R": 6, "M": 7, "W": 8, "X": 10, "@": 19}
EDGE_COLORS = {"D": 12, "L": 13, "H": 14, "#": 15, "$": 16, "m": 17, "^": 18, ">": 18, "v": 18, "<": 18}
ROCK = 10                   # LEGEND の 岩


# ---------------- js の 地図を 読む ----------------
def load_maps():
    """node で js/maps/*.js を 読み、地図と アトリビュートエリアを JSON で もらう"""
    js = """
const out = {};
for (const id of %s) {
  const m = (await import(`./js/maps/${id}.js`)).default;
  out[id] = { name: m.name, layout: m.layout, startDir: m.startDir, boss: m.boss?.name,
    damageFloor: m.damageFloor ?? null, switches: m.switches ?? [], messages: m.messages ?? [],
    warps: m.warps ?? [], secretWalls: m.secretWalls ?? [],
    chests: Object.fromEntries(Object.entries(m.chests ?? {}).map(([k, v]) =>
      [k, [v.key ? "鍵" : "", v.item ?? "", v.gold ? v.gold + " G" : "", v.enemies ? "番人つき" : ""].filter(Boolean).join("・")])) };
}
process.stdout.write(JSON.stringify(out));
""" % json.dumps(FLOORS)
    r = subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, encoding="utf-8")
    if r.returncode:
        sys.exit("js の 地図を 読めない：\n" + r.stderr)
    return json.loads(r.stdout)


def cell_char(L, x, y):
    """外の 座標（左下が 0,0）の マスの 文字"""
    return L[2 * (N - 1 - y) + 1][2 * x + 1]


def edge_char(L, x, y, d):
    r, c = 2 * (N - 1 - y) + 1, 2 * x + 1
    return [L[r - 1][c], L[r][c + 1], L[r + 1][c], L[r][c - 1]][d]


# ---------------- 書き出し ----------------
def style_sheet(ws, title):
    ws.sheet_view.showGridLines = False
    ws["A1"] = title
    ws["A1"].font = Font(name=FONT, size=14, bold=True)
    for i in range(SIZE):
        wide = i % 2 == 1
        ws.column_dimensions[get_column_letter(LEFT + i)].width = 3.5 if wide else 1.75
        ws.row_dimensions[TOP + i].height = 22.5 if wide else 12
    ws.column_dimensions["A"].width = 3.5
    ws.column_dimensions[get_column_letter(LEFT + SIZE)].width = 3.5
    # まわりの 青い 帯と 座標の 数字（x は 上と 下、y は 左と 右。左下が 0,0）
    band_font = Font(name=FONT, size=9, bold=True, color="FFFFFF")
    for i in range(-1, SIZE + 1):
        for (r, c) in [(TOP - 1, LEFT + i), (TOP + SIZE, LEFT + i), (TOP + i, LEFT - 1), (TOP + i, LEFT + SIZE)]:
            cell = ws.cell(r, c)
            cell.fill = BAND_FILL
            cell.font = band_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
    for x in range(N):
        for r in (TOP - 1, TOP + SIZE):
            ws.cell(r, LEFT + 2 * x + 1, x)
    for y in range(N):
        for c in (LEFT - 1, LEFT + SIZE):
            ws.cell(TOP + 2 * (N - 1 - y) + 1, c, y)
    # 地図の 中：細い 枠線と 文字の 形
    for i in range(SIZE):
        for j in range(SIZE):
            cell = ws.cell(TOP + i, LEFT + j)
            cell.border = GRID
            small = not (i % 2 == 1 and j % 2 == 1)
            cell.font = Font(name=FONT, size=8 if small else 11, bold=True)
            cell.alignment = Alignment(horizontal="center", vertical="center", shrink_to_fit=small)
    # 条件付き書式：打った 文字で 色が 付く（マスと 壁で 分ける。小文字と 大文字も 区別）
    first = ws.cell(TOP, LEFT).coordinate
    rng = f"{first}:{ws.cell(TOP + SIZE - 1, LEFT + SIZE - 1).coordinate}"
    is_cell = f"AND(ISEVEN(ROW()-{TOP}+1),ISEVEN(COLUMN()-{LEFT}+1))"
    is_edge = f"ISODD(ROW()-{TOP}+COLUMN()-{LEFT})"

    def rule(cond, idx):
        _, _, bg, fg, _ = LEGEND[idx]
        ws.conditional_formatting.add(rng, FormulaRule(formula=[cond], fill=PatternFill("solid", fgColor=bg, bgColor=bg),
                                                       font=Font(color=fg, bold=True), stopIfTrue=True))
    for ch, idx in CELL_COLORS.items():
        rule(f'AND({is_cell},EXACT({first},"{ch}"))', idx)
    rule(f'AND({is_cell},LEN({first})=1,CODE({first})>=97,CODE({first})<=122)', 9)
    for ch, idx in EDGE_COLORS.items():
        rule(f'AND({is_edge},EXACT({first},"{ch}"))', idx)
    ws.freeze_panes = None
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True


def write_map(ws, L):
    for i in range(SIZE):
        for j in range(SIZE):
            ch = L[i][j]
            cell = ws.cell(TOP + i, LEFT + j)
            if i % 2 == 0 and j % 2 == 0:                       # 柱：となりに 壁が あれば 塗る
                near = [L[i][j - 1] if j else " ", L[i][j + 1] if j < SIZE - 1 else " ",
                        L[i - 1][j] if i else " ", L[i + 1][j] if i < SIZE - 1 else " "]
                if any(c not in " " for c in near):
                    cell.fill = WALL_FILL
            elif i % 2 == 1 and j % 2 == 1:                     # マス
                if ch == "X":
                    cell.fill = PatternFill("solid", fgColor=LEGEND[ROCK][2])
                elif ch != " ":
                    cell.value = ch
            else:                                               # 壁の 位置
                if ch in "-|H$m":
                    cell.fill = WALL_FILL
                if ch not in " -|":
                    cell.value = ch


def write_attrs(ws, m):
    """地図の 右に、アトリビュートエリアの 写しを 書く（さがしやすく するため。正しいのは js）"""
    col = LEFT + SIZE + 2
    ws.column_dimensions[get_column_letter(col)].width = 60
    lines = [("アトリビュートエリア（js から 書き出した 写し。直すのは js の ほう）", True)]
    dirs = {"N": "北", "E": "東", "S": "南", "W": "西"}
    if m["boss"]:
        where = "@ の マス" if any("@" in line for line in m["layout"]) else "上り階段 > の 手前"
        lines.append((f"ボス：{m['boss']}（{where}）", False))
    if m["damageFloor"]:
        lines.append((f"ダメージ床 P：1歩 {m['damageFloor'].get('dmg', 1)}", False))
    for k, v in m["chests"].items():
        lines.append((f"宝箱 {k}：{v or '？'}", False))
    for s in m["switches"]:
        opens = "・".join(f"({o['x']},{o['y']}) {dirs.get(o['dir'], o['dir'])}" for o in s.get("opens", []))
        lines.append((f"スイッチ $：({s['x']},{s['y']}) の {dirs.get(s['dir'], s['dir'])}の 壁 → 格子戸 {opens}", False))
    for s in m["messages"]:
        where = f"({s['x']},{s['y']}) の 床" if s.get("dir") is None else f"({s['x']},{s['y']}) から {dirs.get(s['dir'], s['dir'])}の 壁"
        lines.append((f"メッセージ：{where}「{s.get('text', '').replace(chr(10), ' ')}」", False))
    for w in m["warps"]:
        t = w["to"]
        lines.append((f"ワープ W：({w['x']},{w['y']}) → {t.get('map', 'この階')} ({t['x']},{t['y']}) {dirs.get(t.get('dir'), '向き そのまま')}", False))
    for s in m["secretWalls"]:
        lines.append((f"片方だけ すり抜ける 壁：({s['x']},{s['y']}) の {dirs.get(s['dir'], s['dir'])}{'（一方通行）' if s.get('oneWay') else ''}", False))
    lines.append(("", False))
    lines.append(("メモ（Claude Code への お願い・アイデアなど）↓", True))
    # 細い 行（壁の 行）には 書かず、マスの 行に 1行ずつ 書く
    rows = [TOP + 1 + 2 * k if k < N else TOP + SIZE + 2 + (k - N) for k in range(len(lines) + 1)]
    for k, (text, bold) in enumerate(lines):
        c = ws.cell(rows[k], col, text)
        c.font = Font(name=FONT, size=10, bold=bold)
    memo = ws.cell(rows[len(lines)], col)
    memo.fill = PatternFill("solid", fgColor="FFFFE0")


def write_help(wb, ref_url):
    ws = wb.create_sheet("書き方", 0)
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 10
    ws.column_dimensions["B"].width = 8
    ws.column_dimensions["C"].width = 70
    rows = [
        ("塔の 地図の 書き方（シート B1〜B5 が 1階〜5階）", None),
        ("", None),
        ("・16×16 マス。座標は 左下の マスが (0,0)、右へ x、上へ y が 増える（ゲーム画面の X・Y と 同じ）。地図の 上が 北", None),
        ("・幅の 広い 列・高い 行が マス、細い 列・低い 行が 壁の 場所", None),
        ("・壁は 細い セルを 塗りつぶす（色は 何でも よい）。何も ない ＝ 通れる。いちばん 外は 何も しなくても 壁", None),
        ("・広い セル（マス）を 塗りつぶすと 岩（マス まるごと 壁）。岩と 通路の 間は 壁を 書かなくても 壁に なる", None),
        ("・柱（細い 行と 細い 列が 交わる 小さな セル）は 見た目だけ。塗っても 塗らなくても よい", None),
        ("・特別な もの は 下の 文字を 打つ（打つと 色が 付く）。大文字・小文字を 区別する（M と m は 別）", None),
        ("・1階の S（塔の 入口）は 左下 (0,0)。2階から 上の S は、下の 階の >（上り階段）と 同じ 座標に 置くと 階段が つながる", None),
        ("・宝箱の 中身・スイッチの つながり・メッセージの 文・ワープの 行き先 などは js の アトリビュートエリアに 書く", None),
        ("  （各シートの 右に 今の 中身の 写しが ある。そこの メモ欄に お願いを 書いても よい）", None),
        ("", None),
        ("使い方：このシートを 直したら Claude Code に「maps.xlsx の B1 を 1階の 地図に して」のように 頼む", None),
        ("  （中で python tools/maps_xlsx.py import B1 を 使う。js から 書き出し直すのは python tools/maps_xlsx.py export）", None),
        ("", None),
        ("文字", "場所", "意味"),
    ]
    r = 1
    for row in rows:
        if row[1] is None:
            ws.cell(r, 1, row[0]).font = Font(name=FONT, size=14 if r == 1 else 10, bold=r == 1)
        else:
            for k, v in enumerate(row):
                c = ws.cell(r, k + 1, v)
                c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
                c.fill = BAND_FILL
        r += 1
    for ch, where, bg, fg, text in LEGEND:
        a = ws.cell(r, 1, ch)
        a.fill = PatternFill("solid", fgColor=bg)
        a.font = Font(name=FONT, size=10, bold=True, color=fg)
        a.alignment = Alignment(horizontal="center")
        ws.cell(r, 2, where).font = Font(name=FONT, size=10)
        ws.cell(r, 3, text).font = Font(name=FONT, size=10)
        r += 1
    if ref_url:
        r += 1
        ws.cell(r, 1, "参考").font = Font(name=FONT, size=10, bold=True)
        ws.cell(r + 1, 1, ref_url).font = Font(name=FONT, size=10, color="0563C1", underline="single")
        ws.cell(r + 1, 1).hyperlink = ref_url
    ws.page_setup.fitToWidth = ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True


def export():
    maps = load_maps()
    ref_url = None
    if XLSX.exists():                                       # 前の ファイルの 参考 URL は 残す
        old = load_workbook(XLSX)
        for ws in old:
            for row in ws.iter_rows():
                for c in row:
                    if isinstance(c.value, str) and c.value.startswith("http"):
                        ref_url = ref_url or c.value
    wb = Workbook()
    wb.remove(wb.active)
    write_help(wb, ref_url)
    for f in FLOORS:
        m = maps[f]
        ws = wb.create_sheet(SHEET[f])
        style_sheet(ws, f"{m['name']}（js/maps/{f}.js）")
        write_map(ws, m["layout"])
        write_attrs(ws, m)
    wb.active = 1
    wb.save(XLSX)
    print(f"書き出した：{XLSX}（{', '.join(SHEET.values())}）")


# ---------------- 取りこみ ----------------
def filled(cell):
    f = cell.fill
    if not f or f.fill_type != "solid":
        return False
    c = f.fgColor
    if c.type == "rgb":
        return c.rgb not in ("FFFFFFFF", "00000000")
    if c.type == "theme":
        return not (c.theme == 0 and not c.tint)              # テーマの 白（背景 1）は 塗っていない あつかい
    return True


def read_sheet(ws):
    L = []
    for i in range(SIZE):
        row = []
        for j in range(SIZE):
            cell = ws.cell(TOP + i, LEFT + j)
            v = "" if cell.value is None else str(cell.value).strip()
            if i % 2 == 0 and j % 2 == 0:
                row.append("+")
            elif i % 2 == 1 and j % 2 == 1:
                row.append(v[:1] if v else "X" if filled(cell) else " ")
            else:
                border = i in (0, SIZE - 1) or j in (0, SIZE - 1)
                wall = "-" if i % 2 == 0 else "|"
                if v in ("-", "|", "ー", "－"):
                    v = ""
                    row.append(wall)
                elif v:
                    row.append(v[:1])
                else:
                    row.append(wall if (filled(cell) or border) else " ")
        L.append("".join(row))
    return L


def find(L, ch):
    return next(((x, y) for y in range(N) for x in range(N) if cell_char(L, x, y) == ch), None)


def check_stairs(layouts):
    """上の 階の S（着く 場所）が 下の 階の >（上り階段）と 同じ 座標か。ずれていても 遊べるので 注意だけ"""
    bad = []
    for lower, upper in zip(FLOORS, FLOORS[1:]):
        up, down = find(layouts[lower], ">"), find(layouts[upper], "S")
        if up and down and up != down:
            bad.append(f"{SHEET[upper]} の S {down} が {SHEET[lower]} の > {up} と ずれている（階段の 位置を そろえるなら 同じ 座標に）")
    return bad


def check_layout(L, name):
    bad = []
    for i in range(SIZE):
        for j in range(SIZE):
            ch = L[i][j]
            if i % 2 == 1 and j % 2 == 1:
                if ch not in CELL_OK:
                    bad.append(f"マス ({(j - 1) // 2},{N - 1 - (i - 1) // 2}) に「{ch}」（マスに 置けない 文字）")
            elif i % 2 != j % 2 and ch not in EDGE_OK:
                bad.append(f"壁の 場所（{TOP + i}行 {get_column_letter(LEFT + j)}列）に「{ch}」（壁に 置けない 文字）")
    flat = "".join(L[i][j] for i in range(1, SIZE, 2) for j in range(1, SIZE, 2))
    if flat.count("S") != 1:
        bad.append(f"S（下り階段）が {flat.count('S')}こ（1こ に する）")
    elif name in ("B1", "b1f") and cell_char(L, 0, 0) != "S":
        bad.append("1階の S（塔の 入口）が 左下 (0,0) に ない")
    if flat.count("E") > 1:
        bad.append("E（エレベーター）が 2こ 以上")
    if flat.count("@") > 1:
        bad.append("@（ボス）が 2こ 以上（1こ まで）")
    return [f"{name}：{b}" for b in bad]


def check_attrs(L, m, name):
    """アトリビュートエリアの 座標が 地図の 文字と 合っているか"""
    D = {"N": 0, "E": 1, "S": 2, "W": 3}
    bad = []
    inside = lambda x, y: 0 <= x < N and 0 <= y < N

    def edge_is(x, y, d, chars):
        return inside(x, y) and d in D and edge_char(L, x, y, D[d]) in chars
    for s in m["switches"]:
        if not edge_is(s["x"], s["y"], s["dir"], "$"):
            bad.append(f"switches ({s['x']},{s['y']}) {s['dir']} に $ が ない")
        for o in s.get("opens", []):
            if not edge_is(o["x"], o["y"], o["dir"], "#"):
                bad.append(f"switches の opens ({o['x']},{o['y']}) {o['dir']} に # が ない")
    for s in m["messages"]:
        if s.get("dir") is None:
            if not (inside(s["x"], s["y"]) and cell_char(L, s["x"], s["y"]) == "M"):
                bad.append(f"messages ({s['x']},{s['y']}) に M が ない")
        elif not edge_is(s["x"], s["y"], s["dir"], "m"):
            bad.append(f"messages ({s['x']},{s['y']}) {s['dir']} に m が ない")
    for w in m["warps"]:
        if not (inside(w["x"], w["y"]) and cell_char(L, w["x"], w["y"]) == "W"):
            bad.append(f"warps ({w['x']},{w['y']}) に W が ない")
    for s in m["secretWalls"]:
        if not edge_is(s["x"], s["y"], s["dir"], "-|"):
            bad.append(f"secretWalls ({s['x']},{s['y']}) {s['dir']} が 壁 では ない")
    for k in m["chests"]:
        if not any(L[i][j] == k for i in range(1, SIZE, 2) for j in range(1, SIZE, 2)):
            bad.append(f"chests の {k} が 地図に ない")
    have = {(x, y) for x in range(N) for y in range(N)}
    for ch, key, lst in [("M", "messages", [s for s in m["messages"] if s.get("dir") is None]), ("W", "warps", m["warps"])]:
        listed = {(s["x"], s["y"]) for s in lst}
        for (x, y) in sorted(have):
            if cell_char(L, x, y) == ch and (x, y) not in listed:
                bad.append(f"({x},{y}) の {ch} が {key} に 書かれて いない")
    return [f"{name}：{b}" for b in bad]


def write_layout(f, L):
    p = ROOT / "js" / "maps" / f"{f}.js"
    s = p.read_bytes().decode("utf-8")
    m = re.search(r"layout: \[\r?\n(.*?)\r?\n  \],", s, re.S)
    if not m:
        sys.exit(f"{p} の layout が 見つからない")
    nl = "\r\n" if "\r\n" in s else "\n"
    body = nl.join(f'    "{line}",' for line in L)
    p.write_bytes((s[:m.start(1)] + body + s[m.end(1):]).encode("utf-8"))


def do_import(which):
    wb = load_workbook(XLSX)
    targets = FLOORS if which.lower() == "all" else [f for f in FLOORS if SHEET[f].lower() == which.lower()]
    if not targets:
        sys.exit(f"シート {which} は ない（B1〜B5 か all）")
    maps = load_maps()
    problems = []
    for f in targets:
        if SHEET[f] not in wb.sheetnames:
            sys.exit(f"maps.xlsx に シート {SHEET[f]} が ない")
        L = read_sheet(wb[SHEET[f]])
        bad = check_layout(L, SHEET[f])
        if any("置けない" in b for b in bad):
            print("\n".join(bad))
            sys.exit(f"{SHEET[f]}：書きまちがいが あるので 書きこまなかった")
        old = maps[f]["layout"]
        changed = sum(a != b for a, b in zip(old, L))
        write_layout(f, L)
        print(f"{SHEET[f]} → js/maps/{f}.js（{changed} 行 かわった）")
        problems += bad + check_attrs(L, maps[f], SHEET[f])
        maps[f]["layout"] = L
    problems += check_stairs({f: maps[f]["layout"] for f in FLOORS})
    print("\n".join(["注意："] + problems) if problems else "アトリビュートエリアとの くいちがい：なし")


def check():
    maps = load_maps()
    problems = []
    for f in FLOORS:
        L = maps[f]["layout"]
        problems += check_layout(L, f) + check_attrs(L, maps[f], f)
    problems += check_stairs({f: maps[f]["layout"] for f in FLOORS})
    print("\n".join(problems) if problems else "問題なし")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "export":
        export()
    elif cmd == "import" and len(sys.argv) > 2:
        do_import(sys.argv[2])
    elif cmd == "check":
        check()
    else:
        print(__doc__)
