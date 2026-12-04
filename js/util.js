// どのファイルからも使う小さな道具

/** HTML に埋め込む文字をエスケープする（SNSの名前などに < が入っていても安全にする） */
export const esc = s => String(s ?? "").replace(/[&<>"']/g,
  ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

/** a 以上 b 以下の整数をランダムに返す */
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** 能力値の補正値：10 を基準に 2 ごとに ±1（例：16→+3、7→-2） */
export const mod = v => Math.floor((v - 10) / 2);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** pct% の確率で true */
export const chance = pct => Math.random() * 100 < pct;

/** 配列からランダムに1つ */
export const pick = list => list[Math.floor(Math.random() * list.length)];

/** weight（重み）付きで1つ選ぶ */
export function pickWeighted(list) {
  const total = list.reduce((s, e) => s + (e.weight ?? 1), 0);
  let r = Math.random() * total;
  for (const e of list) {
    r -= e.weight ?? 1;
    if (r < 0) return e;
  }
  return list[list.length - 1];
}
