// 持ち物と装備の処理
// キャラクターの items は [{ id: "dagger", known: true, eq: false }, ...] の形で持つ
// 武器屋で 鍛えた 品は plus（1〜MAX_PLUS）を 持つ（武器は 攻撃の 最小・最大が +plus、鎧・盾は 防御が +plus）

import { ITEMS } from "./items/index.js";

export const MAX_ITEMS = 8;
/** 武器屋の 買値の 倍率（武器・鎧・盾・装飾品だけ）。売るときの 値段は 変わらない（もとの 値段の 半分） */
export const SHOP_MARKUP = 2;
const FISTS = { name: "素手", min: 1, max: 2 };
const EQUIP_TYPES = ["weapon", "armor", "shield", "accessory"];

/** 鍛える：いちばん 上の ＋の 数と、1段ごとの 値段（定価の 何倍か。＋1 が 3倍、＋2 が 9倍、＋3 が 18倍） */
export const MAX_PLUS = 3;
const FORGE_RATE = [3, 9, 18];
const FORGE_TYPES = ["weapon", "armor", "shield"];
/** 鍛えられる 種類か（武器・鎧・盾。装飾品は 鍛えない） */
export const isForgeable = it => FORGE_TYPES.includes(ITEMS[it.id].type);
/** 次の ＋1 に かかる 値段。もう 鍛えられなければ 0 */
export function forgeFee(it) {
  const n = it.plus ?? 0;
  return n < MAX_PLUS ? ITEMS[it.id].price * FORGE_RATE[n] : 0;
}

export const itemDef = it => ITEMS[it.id];
export const isEquipment = it => EQUIP_TYPES.includes(ITEMS[it.id].type);
export const isTool = it => ITEMS[it.id].type === "tool";
/** 戦闘の「どうぐ」で 使える 物（道具 ＋ 装備中で battleUse の ある 物。いかずちのつえ など） */
export const isBattleUsable = it => isTool(it) || (it.eq && it.known !== false && !!ITEMS[it.id].battleUse);

/** 表示用の名前（未鑑定なら「？ぶき」など） */
export function itemName(it) {
  const d = ITEMS[it.id];
  if (it.known === false) return d.unknownName;
  return it.plus ? `${d.name}+${it.plus}` : d.name;
}

/** 性能の説明（未鑑定なら「？」） */
export function itemDesc(it) {
  const d = ITEMS[it.id];
  if (it.known === false) return "効果は 鑑定するまで わからない";
  const p = it.plus ?? 0;
  if (d.type === "weapon") return [`攻撃 ${d.min + p}-${d.max + p}`, d.spellRate ? `呪文の ダメージ ${itemSpellRate(it)}倍` : "", d.twoHanded ? "両手もち（盾は 持てない）" : "", d.ranged ? "飛び道具（後列から攻撃できる）" : "", ...extraDesc(d)].filter(Boolean).join("　");
  if (d.type === "armor" || d.type === "shield") return [`防御 +${d.def + p}`, ...extraDesc(d)].filter(Boolean).join("　");
  if (d.type === "accessory") return [d.def ? `防御 +${d.def}` : "", ...extraDesc(d)].filter(Boolean).join("　");
  return d.desc ?? "";
}

export function canEquip(c, it) {
  const d = ITEMS[it.id];
  return EQUIP_TYPES.includes(d.type) && (!d.jobs || d.jobs.includes(c.job));
}

/** 両手もちの 武器か */
export const isTwoHanded = it => !!ITEMS[it.id].twoHanded;

/** 盾を 装備できなく している 両手もちの 武器（装備中の もの）。盾で なければ、または ない ときは null */
export function shieldBlocker(c, it) {
  if (ITEMS[it.id].type !== "shield") return null;
  return c.items.find(o => o.eq && ITEMS[o.id].type === "weapon" && isTwoHanded(o)) ?? null;
}

/** 今 すぐ 装備できるか（職業で 装備できて、両手もちの 武器に じゃま されて いない） */
export const canWearNow = (c, it) => canEquip(c, it) && !shieldBlocker(c, it);

/** 両手もちの 武器を 装備すると はずれる 盾（装備中の もの）。なければ null */
export function shieldToDrop(c, it) {
  if (!isTwoHanded(it) || it.eq) return null;
  return c.items.find(o => o.eq && ITEMS[o.id].type === "shield") ?? null;
}

/** 杖の 呪文の 倍率（鍛えた ぶんも 入れる。小数 2けたで まるめる）。倍率の ない 物は 1 */
export function itemSpellRate(it) {
  const d = ITEMS[it.id];
  if (!d.spellRate) return 1;
  return Math.round((d.spellRate + (it.plus ?? 0) * (d.spellStep ?? 0)) * 100) / 100;
}

/** 魔法使いの 攻撃呪文の ダメージ 倍率（装備中の 武器。js/spells/mage.js が 使う） */
export function spellRate(c) {
  const w = c.items?.find(i => i.eq && ITEMS[i.id].type === "weapon");
  return w && w.known !== false ? itemSpellRate(w) : 1;
}

/** 飛び道具を 装備しているか（後列からも 攻撃できる） */
export const hasRanged = c => c.items.some(i => i.eq && ITEMS[i.id].ranged);

const GUARD_NAME = { poison: "毒", sleep: "眠り" };
const ELEMENT_NAME = { fire: "火", ice: "氷", thunder: "雷", holy: "聖" };
/** 装備の 特別な 効き目の 説明（「命中 +10%」「毒を ふせぐ」「歩くと HP回復」など） */
function extraDesc(d) {
  return [
    d.element ? `${ELEMENT_NAME[d.element]}属性` : "",
    d.hit ? `命中 +${d.hit}%` : "",
    d.crit ? `会心 +${d.crit}%` : "",
    d.flee ? `にげる +${d.flee}%` : "",
    ...(d.guard ?? []).map(g => `${GUARD_NAME[g]}を ふせぐ`),
    d.regen ? `1歩ごとに HP +${d.regen}` : "",
    d.mpRegen ? `1歩ごとに MP +${d.mpRegen}` : "",
    d.noAmbush ? "不意を つかれない" : "",
    d.sight ? "3Dの 景色が 先まで 見える" : "",
    d.battleUse ? `戦闘で 使うと ${d.battleUse.name}（${d.battleUse.desc}）` : "",
  ];
}

/**
 * 装備から 戦闘の 数字を 計算し直す（rules.js・battle.js・main.js が 使う）
 *   c.weapon 武器 / c.def 防御力 / c.hitBonus 命中+ / c.critBonus 会心+ / c.fleeBonus にげる+ / c.guard ふせぐ 状態
 *   c.regen 1歩ごとの HP回復 / c.mpRegen 1歩ごとの MP回復 / c.noAmbush 不意を つかれない / c.sight 景色が 先まで 見える（マス）
 */
export function recalc(c) {
  c.items ??= [];
  const eq = c.items.filter(i => i.eq).map(i => ITEMS[i.id]);
  const w = c.items.find(i => i.eq && ITEMS[i.id].type === "weapon");
  const wp = w?.plus ?? 0;                          // 鍛えた 武器は 最小・最大とも +plus
  c.weapon = w ? { name: itemName(w), min: ITEMS[w.id].min + wp, max: ITEMS[w.id].max + wp, element: ITEMS[w.id].element ?? null } : { ...FISTS };
  c.def = eq.reduce((s, d) => s + (d.def ?? 0), 0)
    + c.items.reduce((s, i) => s + (i.eq && ITEMS[i.id].type !== "weapon" ? i.plus ?? 0 : 0), 0);   // 鍛えた 鎧・盾は 防御 +plus
  c.hitBonus = eq.reduce((s, d) => s + (d.hit ?? 0), 0);
  c.critBonus = eq.reduce((s, d) => s + (d.crit ?? 0), 0);
  c.fleeBonus = eq.reduce((s, d) => s + (d.flee ?? 0), 0);
  c.guard = [...new Set(eq.flatMap(d => d.guard ?? []))];
  c.regen = eq.reduce((s, d) => s + (d.regen ?? 0), 0);
  c.mpRegen = eq.reduce((s, d) => s + (d.mpRegen ?? 0), 0);
  c.noAmbush = eq.some(d => d.noAmbush);
  c.sight = Math.max(0, ...eq.map(d => d.sight ?? 0));
}

/** 装備する／はずす。装備できなければ false */
export function toggleEquip(c, it) {
  if (it.eq) {
    it.eq = false;
  } else {
    if (!canWearNow(c, it)) return false;          // 両手もちの 武器を 持って いると 盾は 装備できない
    const drop = shieldToDrop(c, it);
    if (drop) drop.eq = false;                     // 両手もちの 武器を 持つと 盾は はずれる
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

/** 武器屋で 買うときの 値段。装備品は もとの 値段の SHOP_MARKUP 倍（終盤に お金の 使いみちを 残すため）。道具は そのまま */
export function buyPrice(id) {
  const d = ITEMS[id];
  return EQUIP_TYPES.includes(d.type) ? d.price * SHOP_MARKUP : d.price;
}

/** 武器屋の買い取り価格（未鑑定品は 1G）。もとの 値段の 半分 */
export function sellPrice(it) {
  const d = ITEMS[it.id];
  if (!d.price) return 0;
  return it.known === false ? 1 : Math.floor(d.price / 2);
}

/** 鑑定料 */
export const identifyFee = it => Math.max(10, Math.floor(ITEMS[it.id].price / 4));

/* ---------- 持ち物の ならべかえ ---------- */
// 装備中 → 装備していない の 順。その中は 武器 → 鎧 → 盾 → 装飾品 → 兜 → 靴 → 道具 → 換金品 → 大事なもの
// （兜 helmet・靴 boots は まだ ない。作ったときに この 順に ならぶ）
const SORT_TYPES = ["weapon", "armor", "shield", "accessory", "helmet", "boots", "tool", "loot", "key"];
const sortRank = it => {
  const t = SORT_TYPES.indexOf(ITEMS[it.id].type);
  return (it.eq ? 0 : 100) + (t < 0 ? 50 : t);
};
/** 持ち物を 決まった 順に ならべかえる（同じ 種類どうしは 今の 順の まま） */
export function sortItems(c) {
  c.items = c.items.map((it, i) => [it, i]).sort((a, b) => sortRank(a[0]) - sortRank(b[0]) || a[1] - b[1]).map(x => x[0]);
}
