// ロゴの 剣（ドット絵）と 文字の 描き方。tools/logo/logo.html（タイトルの ロゴ）と tools/icon/icon.html（アプリの アイコン）で 使う

// 色
const C = {
  o: "#11132c",                    // ふち
  h: "#ffffff", l: "#f6f8ff", m: "#e6eaf8", f: "#c4cae4", d: "#b0b8d8",   // 刃（白。明るい → 少し 影）
  G: "#ffd88a", g: "#e7a650", b: "#a8692a",                                // つば・柄頭（金）
  w: "#3a4290", v: "#262c66",                                              // 柄の 巻き（藍）
  r: "#ff6b8a", R: "#c23a5c",                                              // 宝石（塔の 目と 同じ 色）
};

/**
 * 剣（横向き。左が 切っ先、右が つか）の ドットの 一覧 [x, y, 色]（マス 単位）
 * tip：切っ先の 左端 ／ guard：つばの 左端 ／ cy：剣の 中心の 行 ／ gl：柄の 長さ
 * 右端は guard + 6 + gl + 9
 */
export function sword({ tip = 10, guard = 128, cy = 20, gl = 16 } = {}) {
  const px = [];
  const put = (x, y, c) => px.push([x, y, C[c]]);
  // 刃：上から ふち・明・明・中・中・溝・中・中・暗・暗・ふち（11行）。切っ先に 向かって 細くなる
  const rows = ["o", "h", "l", "l", "m", "f", "m", "m", "d", "d", "o"];
  for (let x = tip; x < guard; x++) {
    const t = x - tip;
    const half = t < 2 ? 0 : t < 5 ? 1 : t < 8 ? 2 : t < 11 ? 3 : t < 14 ? 4 : 5;   // 切っ先の とがり
    for (let k = -half; k <= half; k++) {
      let c = k === -half || k === half ? "o" : rows[k + 5];
      if (c === "f" && t < 40) c = "m";                      // 溝は 根元側だけ
      put(x, cy + k, c);
    }
    if (half === 0) put(x, cy, "o");
  }
  put(tip - 1, cy, "o");
  // 刃の 光（白い すじ）
  for (let x = tip + 20; x < tip + 28 && x < guard; x++) put(x, cy - 3, "h");
  for (let x = tip + 60; x < tip + 64 && x < guard; x++) put(x, cy - 3, "h");
  // つば（縦に 長い 金の 棒。両端は 少し ふくらむ）
  const gw = 6, gh = 13;
  for (let x = guard; x < guard + gw; x++)
    for (let y = cy - gh; y <= cy + gh; y++) {
      const end = Math.abs(y - cy) >= gh - 2;               // 両端の ふくらみ
      if (x === guard && end) put(guard - 1, y, "o");
      const edge = x === guard || x === guard + gw - 1 || Math.abs(y - cy) === gh;
      put(x, y, edge && !(end && (x === guard || x === guard + gw - 1)) ? "o" : x === guard + 1 ? "G" : x >= guard + gw - 2 ? "b" : "g");
      if (x === guard + gw - 1 && end) put(guard + gw, y, "o");
    }
  // つばの 真ん中の 宝石
  for (const [dx, dy, c] of [[2, -1, "o"], [3, -1, "o"], [1, 0, "o"], [2, 0, "r"], [3, 0, "R"], [4, 0, "o"], [2, 1, "o"], [3, 1, "o"]]) put(guard + dx, cy + dy, c);
  // 柄（藍の 巻き。ななめの 縞）
  const grip = guard + gw;
  for (let x = grip; x < grip + gl; x++)
    for (let y = cy - 3; y <= cy + 3; y++) {
      const edge = Math.abs(y - cy) === 3;
      put(x, y, edge ? "o" : (x - grip + y) % 4 < 2 ? "w" : "v");
    }
  // 柄頭（丸い 金に 宝石）
  const pm = grip + gl;
  const shape = ["  ooooo  ", " oGGggbo ", "oGGgggbbo", "oGgoRogbo", "oGgRrRgbo", "oGgoRogbo", "oGggggbbo", " oggbbbo ", "  ooooo  "];
  shape.forEach((row, i) => [...row].forEach((ch, j) => { if (ch !== " ") put(pm + j, cy - 4 + i, ch); }));
  return px;
}

/** 剣を 描く（U：1マスの px。うしろに 青い 光） */
export function drawSword(g, U, opts) {
  g.save();
  g.shadowColor = "rgba(98,116,255,.55)"; g.shadowBlur = U * 4.5;
  for (const [x, y, c] of sword(opts)) { g.fillStyle = c; g.fillRect(x * U, y * U, U, U); }
  g.restore();
}

/**
 * ロゴの 文字を 描く。parts：[[文字, 色, 大きさ?], …] を 横に 並べる（大きさを 書かない 文字は size）。
 * cx：まんなかの x、y：まんなかの 高さ、size：文字の 大きさ（16の 倍数が くっきり）。文字の 高さの まんなかを そろえる
 * bold：文字を 太らせる 量（大きさに 対する 割合。0 で 元の 太さ）
 */
export async function drawTitleText(g, parts, cx, y, size, { bold = 0 } = {}) {
  const items = parts.map(([t, c, s]) => ({ t, c, font: `${s ?? size}px "DotGothic16"`, s: s ?? size }));
  for (const it of items) await document.fonts.load(it.font, it.t);
  g.textBaseline = "middle";
  for (const it of items) { g.font = it.font; it.w = g.measureText(it.t).width; }
  let x = Math.round(cx - items.reduce((a, it) => a + it.w, 0) / 2);
  for (const it of items) { it.x = x; x += it.w; }
  const each = fn => items.forEach(it => { g.font = it.font; fn(it); });
  // ふち取り（ドット感を 残すため 太い 四角い ふち）
  g.lineJoin = "miter"; g.strokeStyle = "#070818";
  each(it => { g.lineWidth = it.s * (0.15 + bold); g.strokeText(it.t, it.x, y); });
  // 文字を 描く（bold の ときは 同じ 色の ふちで 太らせる）
  const body = it => {
    g.fillStyle = it.c; g.fillText(it.t, it.x, y);
    if (bold) { g.strokeStyle = it.c; g.lineWidth = it.s * bold; g.strokeText(it.t, it.x, y); }
  };
  // 光 → もう一度 くっきり
  g.save();
  each(it => { g.shadowColor = "rgba(98,116,255,.9)"; g.shadowBlur = it.s * 0.27; body(it); });
  g.restore();
  each(body);
}

export const BLUE = "#9fb4ff", BONE = "#e9e0cf";
