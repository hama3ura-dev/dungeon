// 持ち物と装備の処理
// キャラクターの items は [{ id: "dagger", known: true, eq: false }, ...] の形で持つ

import { ITEMS } from "./items/index.js";

export const MAX_ITEMS = 8;
const FISTS = { name: "素手", min: 1, max: 2 };
const EQUIP_TYPES = ["weapon", "armor", "shield"];

export const itemDef = it => ITEMS[it.id];
export const isEquipment = it => EQUIP_TYPES.includes(ITEMS[it.id].type);
export const isTool = it => ITEMS[it.id].type === "tool";

/** 表示用の名前（未鑑定なら「？ぶき」など） */
export function itemName(it) {
  const d = ITEMS[it.id];
  return it.known === false ? d.unknownName : d.name;
}

/** 性能の説明（未鑑定なら「？」） */
export function itemDesc(it) {
  const d = ITEMS[it.id];
  if (it.known === false) return "効果は 鑑定するまで わからない";
  if (d.type === "weapon") return `攻撃 ${d.min}-${d.max}${d.ranged ? "　飛び道具（後列から攻撃できる）" : ""}`;
  if (d.type === "armor" || d.type === "shield") return `防御 +${d.def}`;
  return d.desc ?? "";
}

export function canEquip(c, it) {
  const d = ITEMS[it.id];
  return EQUIP_TYPES.includes(d.type) && (!d.jobs || d.jobs.includes(c.job));
}

/** 飛び道具を 装備しているか（後列からも 攻撃できる） */
export const hasRanged = c => c.items.some(i => i.eq && ITEMS[i.id].ranged);

/** 装備から攻撃力・防御力を計算し直す（rules.js は c.weapon と c.def を使う） */
export function recalc(c) {
  c.items ??= [];
  const w = c.items.find(i => i.eq && ITEMS[i.id].type === "weapon");
  c.weapon = w ? { name: itemName(w), min: ITEMS[w.id].min, max: ITEMS[w.id].max, element: ITEMS[w.id].element ?? null } : { ...FISTS };
  c.def = c.items.filter(i => i.eq && ITEMS[i.id].def).reduce((s, i) => s + ITEMS[i.id].def, 0);
}

/** 装備する／はずす。装備できなければ false */
export function toggleEquip(c, it) {
  if (it.eq) {
    it.eq = false;
  } else {
    if (!canEquip(c, it)) return false;
    const type = ITEMS[it.id].type;
    for (const o of c.items) if (o.eq && ITEMS[o.id].type === type) o.eq = false;   // 同じ部位は1つだけ
    it.eq = true;
  }
  recalc(c);
  return true;
}

/** アイテムを持たせる。持ち物がいっぱいなら false（大事なものは必ず持てる） */
export function giveItem(c, id, known = true) {
  if (c.items.length >= MAX_ITEMS && ITEMS[id].type !== "key") return false;
  c.items.push({ id, known, eq: false });
  return true;
}

export function removeItem(c, it) {
  const i = c.items.indexOf(it);
  if (i < 0) return false;
  c.items.splice(i, 1);
  recalc(c);
  return true;
}

/** 武器屋の買い取り価格（未鑑定品は 1G） */
export function sellPrice(it) {
  const d = ITEMS[it.id];
  if (!d.price) return 0;
  return it.known === false ? 1 : Math.floor(d.price / 2);
}

/** 鑑定料 */
export const identifyFee = it => Math.max(10, Math.floor(ITEMS[it.id].price / 4));

/* ---------- 持ち物の ならべかえ ---------- */
// 装備中 → 装備していない の 順。その中は 武器 → 鎧 → 盾 → 兜 → 靴 → 道具 → 大事なもの
// （兜 helmet・靴 boots は まだ ない。作ったときに この 順に ならぶ）
const SORT_TYPES = ["weapon", "armor", "shield", "helmet", "boots", "tool", "key"];
const sortRank = it => {
  const t = SORT_TYPES.indexOf(ITEMS[it.id].type);
  return (it.eq ? 0 : 100) + (t < 0 ? 50 : t);
};
/** 持ち物を 決まった 順に ならべかえる（同じ 種類どうしは 今の 順の まま） */
export function sortItems(c) {
  c.items = c.items.map((it, i) => [it, i]).sort((a, b) => sortRank(a[0]) - sortRank(b[0]) || a[1] - b[1]).map(x => x[0]);
}
