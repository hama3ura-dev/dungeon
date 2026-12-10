// ダンジョンの 絵（コードで 描く ドット絵）と、階ごとの 絵の 決まり
//   js/dungeon.js（ゲーム）と tools/dungeon_art/make_webp.html（見本の webp を 作る）の 両方で 使う。
//   three.js を 使わない（ブラウザの canvas だけ）
//
// ■ 階ごとの 絵（img/{種類}/{階の id}.webp。例 img/wall/b3f.webp）
//   土台（BASE_KINDS）：壁・床・天井。その 階の 色味は 絵に 焼きこんで おく（ゲームでは 色を 掛けない）
//   重ねる 絵（OVERLAY_KINDS）：扉・鍵の 扉・レバー・文字の 板。背景を 透明に した 絵で、
//     ゲームが その 階の 壁の 絵の 上に 重ねて 1枚に する（まわりの れんがは 描かない）
//   床・階段・格子戸（DECAL_KINDS）：そのまま 貼る（壁には 重ねない）
//   探す 順：img/{種類}/{階の id}.webp → img/{種類}.png（全階 共通。色味を 掛ける）→ コードで 描いた 絵（色味を 掛ける）

export const BASE_KINDS = ["wall", "floor", "ceil"];
export const OVERLAY_KINDS = ["door", "lock", "switch_up", "switch_down", "wall_msg"];
// 重ねる 絵の うち、階の 色味が かかる もの（レバーの 鉄の 板・文字の 板）。扉は 木の 色の まま
export const TINTED_OVERLAYS = new Set(["switch_up", "switch_down", "wall_msg"]);
//   床・階段・格子戸（DECAL_KINDS、この ファイルの 下）：下り階段・上り階段は 床と 同じ 色味、
//     ダメージ床は 各階の damageFloor.color を 焼きこむ。格子戸・エレベーター・メッセージの 床は 色味なし

/* ---------- 階の 色味（wallTint）から 各面の 色を 出す ----------
   three.js の 色の 計算（直線の 明るさで 掛け算・まぜる）と 同じ 結果に なるように する */
const toLin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toSrgb = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const hexRgb = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(v => toLin(v / 255));
const rgbCss = lin => "#" + lin.map(v => Math.round(Math.min(1, Math.max(0, toSrgb(v))) * 255).toString(16).padStart(2, "0")).join("");
/** 色味 → { wall, floor, ceil }（CSS の 色）。床は 白と 半分ずつ まぜて 明るく、天井は 0.8倍 */
export function tintColors(hex) {
  const c = hexRgb(hex);
  return {
    wall: rgbCss(c),
    floor: rgbCss(c.map(v => v + (1 - v) * 0.5)),
    ceil: rgbCss(c.map(v => v * 0.8)),
  };
}

/** 絵（img・canvas）に 色を 掛け算した 新しい canvas（透明な ところは 透明の まま）。size：一辺 */
export function tinted(src, css, size = src.width) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, size, size);
  if (css && css.toLowerCase() !== "#ffffff") {
    g.globalCompositeOperation = "multiply";
    g.fillStyle = css;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = "destination-in";      // もとの 絵の 透明さに もどす
    g.drawImage(src, 0, 0, size, size);
  }
  return c;
}

/** 壁の 絵の 上に 重ねる 絵を 描いて 1枚に する（大きい ほうの 大きさに そろえる。ドットは ぼかさない） */
export function compose(base, over) {
  const size = Math.max(base.width, over.width);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(base, 0, 0, size, size);
  g.drawImage(over, 0, 0, size, size);
  return c;
}

/* ================= 初期テクスチャ（コードで描くドット絵） ================= */
export function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function makeCanvas(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  draw(c.getContext("2d"));
  return c;
}
export function grain(g, r, amt) {
  const img = g.getImageData(0, 0, 64, 64), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i+1] += n; d[i+2] += n;
  }
  g.putImageData(img, 0, 0);
}
export function drawBricks(g, r) {
  g.fillStyle = "#2a2521"; g.fillRect(0, 0, 64, 64);
  for (let row = 0; row < 8; row++) {
    const y = row * 8, off = row % 2 ? 8 : 0;
    for (let bx = -16; bx < 64; bx += 16) {
      const v = 92 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${v+14},${v},${v-12})`;
      g.fillRect(bx + off + 1, y + 1, 14, 6);
      g.fillStyle = "rgba(255,240,220,.12)"; g.fillRect(bx + off + 1, y + 1, 14, 1);
      g.fillStyle = "rgba(0,0,0,.25)";       g.fillRect(bx + off + 1, y + 6, 14, 1);
    }
  }
}
/* 階段の 絵（128×128）。下り：絵の 下が 入り口、上へ 行くほど 深く 暗い */
function makeCanvas128(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  draw(g);
  return c;
}
function grainRect(g, r, amt, x, y, w, h) {
  const img = g.getImageData(x, y, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i+1] += n; d[i+2] += n;
  }
  g.putImageData(img, x, y);
}
export const STAIR_GEN = {
  down: () => makeCanvas128(g => {
    const r = rng(41);
    // まわりの 石の ふち（石を 並べた 枠）
    g.fillStyle = "#1c1916"; g.fillRect(0, 0, 128, 128);
    const stone = (x, y, w, h) => {
      const v = 96 + Math.floor(r() * 26);
      g.fillStyle = `rgb(${v+8},${v+2},${v-8})`; g.fillRect(x + 1, y + 1, w - 2, h - 2);
      g.fillStyle = "rgba(255,240,220,.16)"; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + 1, y + h - 2, w - 2, 1);
    };
    for (let x = 0; x < 128; x += 16) { stone(x, 0, 16, 12); stone(x, 116, 16, 12); }
    for (let y = 12; y < 116; y += 13) { stone(0, y, 14, 13); stone(114, y, 14, 13); }
    // 穴の 中：両側の 壁（奥ほど 狭く 暗い）
    const top = 12, bottom = 116, left = 14, right = 114;
    const grad = g.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, "#000"); grad.addColorStop(1, "#2b2620");
    g.fillStyle = grad; g.fillRect(left, top, right - left, bottom - top);
    // 石段：手前（下）から 奥（上）へ、だんだん 細く 暗く なる
    const heights = [16, 14, 12, 11, 10, 9, 8];
    let y = bottom, inset = 2;
    heights.forEach((hgt, k) => {
      const v = Math.max(18, 150 - k * 20);
      const x0 = left + inset, x1 = right - inset;
      g.fillStyle = `rgb(${v+6},${v},${v-8})`;                     // 段の 上の面
      g.fillRect(x0, y - hgt, x1 - x0, hgt);
      g.fillStyle = `rgba(255,240,220,${0.22 - k * 0.03})`;         // 段の ふちの 光
      g.fillRect(x0, y - hgt, x1 - x0, 1);
      g.fillStyle = "rgba(0,0,0,.55)";                              // 次の 段との さかい目の 影
      g.fillRect(x0, y - hgt - 2, x1 - x0, 2);
      for (let j = 0; j < 2; j++) {                                 // 石の つぎ目
        const sx = x0 + Math.floor(((j + 1) / 3 + (r() - 0.5) * 0.12) * (x1 - x0));
        g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(sx, y - hgt, 1, hgt);
      }
      y -= hgt + 2;
      inset += 4;
    });
    // いちばん 奥は 闇
    const dark = g.createLinearGradient(0, top, 0, y + 4);
    dark.addColorStop(0, "rgba(0,0,0,1)"); dark.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = dark; g.fillRect(left, top, right - left, y + 4 - top);
    grainRect(g, r, 16, 0, 0, 128, 128);
  }),
  // 格子戸：鉄の 格子だけを 描く（すきまは 透明で、向こうの 通路が 見える）。img/gate.png（背景 透明）で 差し替え
  gate: () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const r = rng(71);
    const iron = (x, y, w, h, vertical) => {
      // 丸い 鉄の 棒：まん中を 明るく、ふちを 暗く
      const grad = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "#26282c"); grad.addColorStop(0.45, "#8a8f98"); grad.addColorStop(0.6, "#5d626b"); grad.addColorStop(1, "#1c1e22");
      g.fillStyle = grad; g.fillRect(x, y, w, h);
    };
    iron(0, 0, 128, 7, false);                            // 上の 枠
    iron(0, 121, 128, 7, false);                          // 下の 枠
    iron(0, 44, 128, 5, false);                           // 横の 桟（2本）
    iron(0, 86, 128, 5, false);
    for (let x = 3; x < 128; x += 16) iron(x, 0, 6, 124, true);   // 縦の 棒（8本）
    iron(0, 0, 5, 128, true); iron(123, 0, 5, 128, true);         // 左右の 枠
    for (let x = 3; x < 128; x += 16) {                   // 下の 先を とがらせた 鋲と、交わる ところの 鋲
      for (const y of [46, 88]) { g.fillStyle = "#9aa0aa"; g.fillRect(x + 1, y - 1, 4, 4); g.fillStyle = "#2a2c30"; g.fillRect(x + 3, y + 2, 2, 1); }
    }
    // 少し さびを 散らす
    const img = g.getImageData(0, 0, 128, 128), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const n = (r() - 0.5) * 22, rust = r() < 0.06 ? 1 : 0;
      d[i] += n + rust * 40; d[i + 1] += n + rust * 12; d[i + 2] += n - rust * 10;
    }
    g.putImageData(img, 0, 0);
    return c;
  },
  // メッセージの 床：白い 線の 四角い 枠だけ（中は 透明。img/message.png（背景 透明）で 差し替え）
  message: () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 5;
    g.strokeRect(12, 12, 104, 104);
    g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2;   // 内がわの 細い 線
    g.strokeRect(20, 20, 88, 88);
    return c;
  },
  // エレベーターの 台：金属の 床板に 丸い 魔法陣と 上下の 矢印（img/elevator.png で 差し替え）
  elevator: () => makeCanvas128(g => {
    const r = rng(61);
    g.fillStyle = "#3a3d48"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#5c6070"; g.fillRect(6, 6, 116, 116);
    g.fillStyle = "#474a57";
    for (let i = 14; i < 120; i += 12) g.fillRect(6, i, 116, 2);         // すべり止めの 筋
    g.fillStyle = "#9aa0b4";
    for (const [x, y] of [[12, 12], [112, 12], [12, 112], [112, 112]]) g.fillRect(x - 3, y - 3, 6, 6);   // 鋲
    g.strokeStyle = "#8fb6ff"; g.lineWidth = 4;
    g.beginPath(); g.arc(64, 64, 40, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 32, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#cfe0ff";                                              // 上下の 矢印
    g.beginPath(); g.moveTo(64, 34); g.lineTo(78, 54); g.lineTo(50, 54); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(64, 94); g.lineTo(78, 74); g.lineTo(50, 74); g.closePath(); g.fill();
    grainRect(g, r, 14, 0, 0, 128, 128);
  }),
  // ダメージ床：明るい 灰色の とげ・ひび（各階の damageFloor.color で 色を つける。img/damage.png で 差し替え）
  damage: () => makeCanvas128(g => {
    const r = rng(67);
    g.fillStyle = "#6e6e6e"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) {                                        // まだらの しみ
      const x = r() * 128, y = r() * 128, rad = 4 + r() * 12;
      g.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.18})`;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {       // とげ（三角）
      const cx = 16 + tx * 32 + (r() - 0.5) * 8, cy = 16 + ty * 32 + (r() - 0.5) * 8;
      g.fillStyle = "#ffffff";
      g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 7, cy + 6); g.lineTo(cx - 7, cy + 6); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.45)";
      g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 7, cy + 6); g.lineTo(cx, cy + 6); g.closePath(); g.fill();
    }
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 2;                    // ふちの 影
    g.strokeRect(2, 2, 124, 124);
    grainRect(g, r, 18, 0, 0, 128, 128);
  }),
  up: () => makeCanvas(g => {
    const r = rng(53);
    g.fillStyle = "#86807a"; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 3; i++) {                                    // 石の つぎ目
      const x = 10 + Math.floor(r() * 44);
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x, 0, 1, 64);
    }
    g.fillStyle = "rgba(255,245,230,.25)"; g.fillRect(0, 0, 64, 3);   // ふちの 光
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, 61, 64, 3);
    grain(g, r, 26);
  }),
};

/** れんがを 描いた ときと 同じ だけ 乱数を 進める（重ねる 絵の ざらつきを 前の 絵と 同じに する ため） */
function skipBricks(r) { for (let i = 0; i < 40; i++) r(); }

/** 壁の スイッチ：鉄の 板と みぞ、レバー（up：上を 向いている／down：おろした あと）。まわりは 透明 */
function drawSwitch(g, up) {
  const r = rng(17); skipBricks(r);
  g.fillStyle = "#24262a"; g.fillRect(20, 14, 24, 38);           // 鉄の 板（影）
  g.fillStyle = "#5b6068"; g.fillRect(21, 15, 22, 36);           // 鉄の 板
  g.fillStyle = "#7d838d"; g.fillRect(21, 15, 22, 2);            // 板の ふちの 光
  g.fillStyle = "#9aa0aa";                                       // 四すみの 鋲
  for (const [x, y] of [[23, 17], [39, 17], [23, 47], [39, 47]]) g.fillRect(x, y, 2, 2);
  g.fillStyle = "#15161a"; g.fillRect(30, 20, 4, 26);            // レバーの みぞ
  g.fillStyle = "#3a3d44"; g.fillRect(28, 31, 8, 4);             // 回る 軸
  // レバーの 棒と 赤い にぎり（上 または 下）
  const tip = up ? 10 : 54;
  g.fillStyle = "#8a8f98"; g.fillRect(31, Math.min(33, tip), 2, Math.abs(33 - tip));
  g.fillStyle = "#b0322a"; g.fillRect(28, up ? tip - 3 : tip - 2, 8, 6);
  g.fillStyle = "#e06a58"; g.fillRect(29, up ? tip - 2 : tip - 1, 6, 1);
  grain(g, r, 14);
}

/** 土台の 絵（64×64）：壁・床・天井 */
export const TEX_GEN = {
  wall: () => makeCanvas(g => { const r = rng(7); drawBricks(g, r); grain(g, r, 18); }),
  floor: () => makeCanvas(g => {
    const r = rng(23);
    g.fillStyle = "#171412"; g.fillRect(0, 0, 64, 64);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const v = 62 + Math.floor(r() * 16);
      g.fillStyle = `rgb(${v+6},${v},${v-6})`;
      g.fillRect(tx * 32 + 1, ty * 32 + 1, 30, 30);
    }
    grain(g, r, 22);
  }),
  ceil: () => makeCanvas(g => {
    const r = rng(31);
    g.fillStyle = "#24201c"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#1a1714"; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
    grain(g, r, 16);
  }),
};

/** 壁に 重ねる 絵（64×64、まわりは 透明）：扉・鍵の 扉・レバー・文字の 板
 *  扉は 絵の 下の はし（床）まで 描く。壁の 絵の 上に 重ねて 1枚に する（compose） */
export const OVERLAY_GEN = {
  switch_up: () => makeCanvas(g => drawSwitch(g, true)),
  switch_down: () => makeCanvas(g => drawSwitch(g, false)),
  // メッセージの 壁：壁に はめこんだ 石の 板と、刻んだ 文字の 列
  wall_msg: () => makeCanvas(g => {
    const r = rng(23); skipBricks(r);
    g.fillStyle = "#1e1b18"; g.fillRect(9, 12, 46, 38);            // 板の 影
    g.fillStyle = "#a39d92"; g.fillRect(10, 13, 44, 36);           // 石の 板
    g.fillStyle = "#c4beb2"; g.fillRect(10, 13, 44, 2);            // 上の ふちの 光
    g.fillStyle = "#6e6860"; g.fillRect(10, 47, 44, 2);            // 下の ふちの 影
    for (let row = 0; row < 5; row++) {                            // 刻んだ 文字（短い 線の ならび）
      let x = 14;
      const y = 18 + row * 6, end = row === 4 ? 36 : 50;
      while (x < end) {
        const w = 2 + Math.floor(r() * 4);
        g.fillStyle = "#3a352f"; g.fillRect(x, y, w, 3);
        g.fillStyle = "rgba(255,250,240,.25)"; g.fillRect(x, y + 3, w, 1);
        x += w + 1 + Math.floor(r() * 2);
      }
    }
    grain(g, r, 14);
  }),
  door: () => makeCanvas(g => {
    const r = rng(11); skipBricks(r);
    g.fillStyle = "#3a332c"; g.fillRect(10, 6, 44, 58);
    g.fillStyle = "#6b4423"; g.fillRect(14, 10, 36, 54);
    g.fillStyle = "#4e3018";
    for (let x = 14; x < 50; x += 9) g.fillRect(x, 10, 1, 54);
    g.fillStyle = "#2d2c2e"; g.fillRect(14, 18, 36, 4); g.fillRect(14, 50, 36, 4);
    g.fillStyle = "#8a8a90";
    for (let x = 17; x < 50; x += 8) { g.fillRect(x, 19, 2, 2); g.fillRect(x, 51, 2, 2); }
    g.fillStyle = "#d9b45a"; g.fillRect(42, 36, 4, 4);
    grain(g, r, 14);
  }),
  // 鍵の かかった 扉：ふつうの 扉に 鉄の 帯と 金の 錠前
  lock: () => makeCanvas(g => {
    const r = rng(13); skipBricks(r);
    g.fillStyle = "#3a332c"; g.fillRect(10, 6, 44, 58);
    g.fillStyle = "#5a3a1e"; g.fillRect(14, 10, 36, 54);
    g.fillStyle = "#43290f";
    for (let x = 14; x < 50; x += 9) g.fillRect(x, 10, 1, 54);
    g.fillStyle = "#3c3b40"; g.fillRect(14, 16, 36, 5); g.fillRect(14, 30, 36, 5); g.fillRect(14, 50, 36, 5);
    g.fillStyle = "#c9a227"; g.fillRect(25, 36, 14, 12);            // 錠前
    g.strokeStyle = "#c9a227"; g.lineWidth = 2;
    g.beginPath(); g.arc(32, 36, 4.5, Math.PI, 0); g.stroke();       // つる
    g.fillStyle = "#2a1c08"; g.fillRect(31, 40, 2, 5);               // 鍵穴
    grain(g, r, 14);
  }),
};

/** 床・階段・格子戸の 絵（階ごとに 変えられる。img/{種類}/{階の id}.webp）
 *  gate 格子戸（背景 透明）・stairs_down 下り階段（床の 絵）・stairs_up 上り階段の 石・
 *  elevator エレベーターの 床・damage ダメージ床・message メッセージの 床の 枠（背景 透明） */
export const DECAL_KINDS = ["gate", "stairs_down", "stairs_up", "elevator", "damage", "message"];
export const DECAL_GEN = {
  gate: STAIR_GEN.gate,
  stairs_down: STAIR_GEN.down,
  stairs_up: STAIR_GEN.up,
  elevator: STAIR_GEN.elevator,
  damage: STAIR_GEN.damage,
  message: STAIR_GEN.message,
};
