// アニメーション WebP を コマに 分ける（ダンジョンの 壁・床・天井の 絵を 時間で 貼りかえる ため。js/dungeon.js）
//
// <img> で 読んだ 絵を three.js に 渡すと、動く WebP でも 最初の 1コマしか 使われない。
// そこで ファイルを 読んで 中の コマ（ANMF）を 1枚ずつ ふつうの WebP に 包みなおし、ブラウザに 絵に して もらう。
//   → どの ブラウザでも 動く（ふつうの WebP が 読めれば よい。ImageDecoder は 使わない）
// 動かない WebP（ANIM が ない）なら null を 返す（今までどおり <img> の 絵を 使う）。
//
// 作り方の 見本：tools/dungeon_art/make_b5f_datacenter.py（5階の 光が 点滅する 絵）

const TEXT = new TextDecoder("ascii");
const name4 = (b, p) => TEXT.decode(b.subarray(p, p + 4));
const u24 = (b, p) => b[p] | (b[p + 1] << 8) | (b[p + 2] << 16);
const u32 = (b, p) => (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;

/** RIFF の チャンクを [{ id, start, size }] で 返す（start は 中身の 先頭） */
function readChunks(b, from, to) {
  const out = [];
  for (let p = from; p + 8 <= to;) {
    const size = u32(b, p + 4);
    out.push({ id: name4(b, p), start: p + 8, size });
    p += 8 + size + (size & 1);
  }
  return out;
}

/** チャンクを 1つ 作る（中身が 奇数の 長さなら 0 を 1つ 足す） */
function makeChunk(id, data) {
  const pad = data.length & 1;
  const out = new Uint8Array(8 + data.length + pad);
  out.set(new TextEncoder().encode(id), 0);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}
const concat = parts => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
};

/** コマの 中身（ALPH・VP8・VP8L）を 1枚の WebP に 包む */
function frameWebp(b, subs, w, h) {
  const parts = subs.map(c => makeChunk(c.id, b.subarray(c.start, c.start + c.size)));
  if (subs.some(c => c.id === "ALPH")) {               // 透明の ある 有損失の コマは VP8X が 要る
    const x = new Uint8Array(10);
    x[0] = 0x10;                                       // 透明あり
    x[4] = (w - 1) & 255; x[5] = ((w - 1) >> 8) & 255; x[6] = ((w - 1) >> 16) & 255;
    x[7] = (h - 1) & 255; x[8] = ((h - 1) >> 8) & 255; x[9] = ((h - 1) >> 16) & 255;
    parts.unshift(makeChunk("VP8X", x));
  }
  const body = concat([new TextEncoder().encode("WEBP"), ...parts]);
  const head = new Uint8Array(8);
  head.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(head.buffer).setUint32(4, body.length, true);
  return new Blob([head, body], { type: "image/webp" });
}

/**
 * アニメーション WebP を 読んで コマに 分ける
 * @returns { width, height, frames: [ImageBitmap], durations: [ミリ秒], total } / 動かない WebP や 読めない ときは null
 */
export async function loadAnimWebp(url) {
  let b;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    b = new Uint8Array(await res.arrayBuffer());
  } catch { return null; }
  if (name4(b, 0) !== "RIFF" || name4(b, 8) !== "WEBP") return null;
  const top = readChunks(b, 12, b.length);
  const vp8x = top.find(c => c.id === "VP8X");
  if (!vp8x || !(b[vp8x.start] & 0x02)) return null;   // アニメーションの しるしが ない
  const width = u24(b, vp8x.start + 4) + 1, height = u24(b, vp8x.start + 7) + 1;

  // コマを 順に 重ねて いく（コマが 一部だけの ことも ある ので、下の 絵に 重ねて 1枚に する）
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext("2d");
  const frames = [], durations = [];
  let dispose = null;                                  // 前の コマの「消す」範囲
  try {
    for (const c of top.filter(c => c.id === "ANMF")) {
      const s = c.start;
      const x = u24(b, s) * 2, y = u24(b, s + 3) * 2;
      const w = u24(b, s + 6) + 1, h = u24(b, s + 9) + 1;
      const ms = u24(b, s + 12), flags = b[s + 15];
      const subs = readChunks(b, s + 16, s + c.size).filter(k => k.id === "ALPH" || k.id === "VP8 " || k.id === "VP8L");
      const pic = await createImageBitmap(frameWebp(b, subs, w, h));
      if (dispose) g.clearRect(...dispose);
      if (flags & 0x02) g.clearRect(x, y, w, h);       // まぜない（下の 絵を 消してから 描く）
      g.drawImage(pic, x, y);
      pic.close();
      frames.push(await createImageBitmap(canvas));
      durations.push(Math.max(20, ms || 100));         // 0 や 小さすぎる 長さは 100ms・20ms に
      dispose = flags & 0x01 ? [x, y, w, h] : null;
    }
  } catch {
    for (const f of frames) f.close();
    return null;
  }
  if (frames.length < 2) { for (const f of frames) f.close(); return null; }
  return { width, height, frames, durations, total: durations.reduce((a, d) => a + d, 0) };
}

/** 今の 時刻（ミリ秒）で 見せる コマの 番号 */
export function frameAt(anim, now) {
  let t = now % anim.total;
  for (let i = 0; i < anim.durations.length; i++) {
    if (t < anim.durations[i]) return i;
    t -= anim.durations[i];
  }
  return 0;
}
