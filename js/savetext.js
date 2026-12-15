// 冒険の書：セーブデータ（localStorage）を 英字だけの 文字に して、ほかの 機種へ 移す
//
// ゲーム（お城の「冒険の書」・タイトルの「冒険の書を読む」。js/book.js）と
// 開発用の tools/save/index.html の 両方で 使う。どちらで 書いた 文字も どちらで 読める。
//
// 文字の 作り：セーブの JSON → 圧縮（deflate-raw）→ 頭に 形式の 版（1バイト）と チェック（CRC32、4バイト）
//            → 英字 52文字に 置きかえ → 8文字ずつ 区切って 1行 6つ、前後に「====」の 行
//   読むときは「====」の 行の 間の 英字だけを 見る（空白・改行・記号は 無視）
//   暗号では ない（ずるい 書きかえを 止める ものでは ない）。書きまちがい・欠けを 見つける ための チェック
//
// 上書きする ときは 今の セーブを BACKUP_KEY に 1つだけ 取っておく。ゲームの 画面では このことを 出さない
//   （もどすのは 開発用の tools/save の「上書きする 前に もどす」だけ）

export const SAVE_KEY = "mygame-dungeon-save-v2";          // js/state.js と 同じ
export const BACKUP_KEY = SAVE_KEY + "-text-backup";        // 上書きする 前の セーブ
const FORMAT = 1;
const HEAD = "==== 冒険の書", TAIL = "==== ここまで ====";   // 頭の 行は 日時こみで 半角 35文字ぶん（前の 版の「==== Misskeyの塔 セーブ」なども 読める）
const PER_GROUP = 8, GROUPS_PER_LINE = 4;                   // 8文字 × 4 ＝ 1行 35文字（空白 こみ。スマホの 幅に 入る）
// 読むときは 英字 以外を 捨てるので、区切り方を 変えても 前に 書いた ものは そのまま 読める

// ---------------------------------------------------------------- 英字（52文字）⇔ バイト

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE = 52n;
// k バイトを 表すのに いる 文字数（52^n ≥ 256^k に なる いちばん 小さい n）。k ごとに ちがう 数なので、読むときに 逆に 引ける
const LETTERS_FOR = [0];
for (let k = 1; k <= 9; k++) { let n = 1; while (52n ** BigInt(n) < 256n ** BigInt(k)) n++; LETTERS_FOR.push(n); }
const BYTES_FOR = new Map(LETTERS_FOR.map((n, k) => [n, k]));

function toLetters(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 9) {
    const chunk = bytes.subarray(i, i + 9);
    let v = 0n;
    for (const b of chunk) v = (v << 8n) | BigInt(b);
    const part = [];
    for (let n = LETTERS_FOR[chunk.length]; n > 0; n--) { part.push(ABC[Number(v % BASE)]); v /= BASE; }
    s += part.reverse().join("");
  }
  return s;
}

function fromLetters(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 13) {
    const part = s.slice(i, i + 13);
    const k = BYTES_FOR.get(part.length);
    if (k == null) throw new Error("文字の 数が 合いません（どこかが 欠けて いる か 多すぎ）");
    let v = 0n;
    for (const ch of part) v = v * BASE + BigInt(ABC.indexOf(ch));
    if (v >= 256n ** BigInt(k)) throw new Error("文字が こわれて います（文字の まちがい）");
    for (let j = k - 1; j >= 0; j--) out.push(Number((v >> BigInt(j * 8)) & 0xffn));
  }
  return new Uint8Array(out);
}

// ---------------------------------------------------------------- 圧縮・チェック

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** セーブの JSON → 英字 */
export async function encode(json) {
  const raw = new TextEncoder().encode(json);
  const packed = await pipe(raw, new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(5 + packed.length);
  bytes[0] = FORMAT;
  new DataView(bytes.buffer).setUint32(1, crc32(raw));
  bytes.set(packed, 5);
  return toLetters(bytes);
}

/** 貼りつけた 文字 → セーブの JSON。読めないときは 理由を 書いた Error */
export async function decode(text) {
  // 「====」の 行が あれば その 間だけ、無ければ ぜんぶ。英字 以外は 無視
  const lines = text.split(/\r?\n/);
  const marks = lines.map((l, i) => (l.trim().startsWith("====") ? i : -1)).filter(i => i >= 0);
  const body = marks.length >= 2 ? lines.slice(marks[0] + 1, marks[1]).join("") : marks.length === 1 ? lines.slice(marks[0] + 1).join("") : text;
  const letters = body.replace(/[^A-Za-z]/g, "");
  if (!letters) throw new Error("英字が ありません（冒険の書を 貼りつけて ください）");
  const bytes = fromLetters(letters);
  if (bytes.length < 6) throw new Error("文字が 短すぎます");
  if (bytes[0] !== FORMAT) throw new Error(`知らない 形式です（版 ${bytes[0]}）`);
  const want = new DataView(bytes.buffer).getUint32(1);
  let raw;
  try { raw = await pipe(bytes.subarray(5), new DecompressionStream("deflate-raw")); }
  catch { throw new Error("文字が こわれて います（文字の まちがい・抜け）"); }
  if (crc32(raw) !== want) throw new Error("文字が こわれて います（チェックが 合わない）");
  const json = new TextDecoder().decode(raw);
  const data = JSON.parse(json);
  if (!data || typeof data !== "object" || !Array.isArray(data.roster)) throw new Error("この ゲームの 冒険の書では ありません");
  return json;
}

const pad = n => String(n).padStart(2, "0");
/** 「2026-12-15 21:30」 */
export const stampOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** 英字を 読みやすく 区切って、前後に「====」の 行（メモ帳 向けに CRLF） */
export function wrap(letters, stamp = stampOf()) {
  const groups = letters.match(new RegExp(`.{1,${PER_GROUP}}`, "g")) || [];
  const lines = [];
  for (let i = 0; i < groups.length; i += GROUPS_PER_LINE) lines.push(groups.slice(i, i + GROUPS_PER_LINE).join(" "));
  return [`${HEAD} ${stamp} ====`, ...lines, TAIL].join("\r\n");
}

/** 貼りつけた 文字の 頭の 行から 書いた 日時（「2026-12-15 21:30」）。無ければ "" */
export function stampIn(text) {
  return /^====.*?(\d{4}-\d\d-\d\d \d\d:\d\d)/m.exec(text)?.[1] ?? "";
}

/** 今の セーブを 冒険の書の 文字に する（セーブが 無ければ null） */
export async function writeBook() {
  const json = localStorage.getItem(SAVE_KEY);
  return json ? wrap(await encode(json)) : null;
}

/** 読みとった セーブで 上書きする。今の セーブは BACKUP_KEY に 1つだけ 取っておく */
export function applySave(json) {
  const now = localStorage.getItem(SAVE_KEY);
  if (now) localStorage.setItem(BACKUP_KEY, now);
  localStorage.setItem(SAVE_KEY, json);
}
