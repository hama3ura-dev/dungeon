// アイテムの一覧
//
// 項目の意味
//   type   "weapon" 武器 / "armor" 鎧 / "shield" 盾 / "tool" 道具 / "key" 大事なもの
//   min,max 武器のダメージ
//   def    鎧・盾の防御力
//   price  武器屋での値段（売値はこの半分）
//   jobs   装備できる職業（省略すると全職業）
//   ranged 飛び道具（true なら 後列からも「たたかう」が できる）
//   element 武器の 属性 "fire" 火 / "ice" 氷 / "thunder" 雷 / "holy" 聖（モンスターの 弱点なら ダメージ 1.5倍。js/rules.js の ELEMENTS）
//   use    道具を使ったときの処理  async (ctx, 使った人, 対象) => { ... }
//
// 宝箱から出た武器・鎧・盾は「未鑑定」で、武器屋で鑑定するまで本当の名前がわからない。

import { rand } from "../util.js";

export const ITEMS = {
  /* ---------- 武器 ---------- */
  staff:      { name: "つえ",           type: "weapon", min: 1, max: 4,  price: 20 },
  dagger:     { name: "ダガー",         type: "weapon", min: 1, max: 5,  price: 30,  jobs: ["fighter", "thief", "mage"] },
  mace:       { name: "メイス",         type: "weapon", min: 2, max: 6,  price: 50,  jobs: ["fighter", "priest"] },
  shortsword: { name: "ショートソード", type: "weapon", min: 2, max: 7,  price: 60,  jobs: ["fighter", "thief"] },
  longsword:  { name: "ロングソード",   type: "weapon", min: 3, max: 9,  price: 150, jobs: ["fighter"] },
  magestaff:  { name: "まどうしのつえ", type: "weapon", min: 2, max: 6,  price: 300, jobs: ["mage"] },
  battleaxe:  { name: "バトルアックス", type: "weapon", min: 4, max: 12, price: 450, jobs: ["fighter"] },
  // ↓ ここから下は宝箱でしか手に入らない（2階より上の階）
  starstaff:    { name: "ほしのつえ",       type: "weapon", min: 3, max: 8,  price: 1000, jobs: ["mage"] },
  holymace:     { name: "せいなるメイス",   type: "weapon", min: 4, max: 10, price: 1100, jobs: ["fighter", "priest"], element: "holy" },
  mithrilsword: { name: "ミスリルソード",   type: "weapon", min: 5, max: 12, price: 1500, jobs: ["fighter", "thief"] },
  flamesword:   { name: "ほのおのつるぎ",   type: "weapon", min: 8, max: 16, price: 4000, jobs: ["fighter"], element: "fire" },

  // 飛び道具（ranged: true）：後列からでも「たたかう」が できる。そのぶん 同じ値段の 剣より 弱め
  sling:     { name: "スリング",     type: "weapon", min: 1, max: 3,  price: 25,  ranged: true },
  shortbow:  { name: "ショートボウ", type: "weapon", min: 2, max: 5,  price: 90,  ranged: true, jobs: ["fighter", "thief"] },
  knives:    { name: "なげナイフ",   type: "weapon", min: 2, max: 6,  price: 140, ranged: true, jobs: ["thief"] },
  crossbow:  { name: "クロスボウ",   type: "weapon", min: 3, max: 8,  price: 400, ranged: true, jobs: ["fighter", "thief"] },
  elvenbow:  { name: "エルフのゆみ", type: "weapon", min: 5, max: 11, price: 1800, ranged: true, jobs: ["fighter", "thief"] },  // 宝箱だけ

  /* ---------- 鎧 ---------- */
  clothes: { name: "ぬののふく",       type: "armor", def: 1, price: 15 },
  robe:    { name: "ローブ",           type: "armor", def: 1, price: 25,  jobs: ["priest", "mage"] },
  leather: { name: "かわのよろい",     type: "armor", def: 2, price: 60,  jobs: ["fighter", "thief", "priest"] },
  chain:   { name: "くさりかたびら",   type: "armor", def: 3, price: 180, jobs: ["fighter", "priest"] },
  mithril: { name: "ミスリルのよろい", type: "armor", def: 5, price: 700, jobs: ["fighter", "thief", "priest"] },
  elvencloak: { name: "エルフのマント",   type: "armor", def: 3, price: 800 },
  platemail:  { name: "プレートアーマー", type: "armor", def: 6, price: 2000, jobs: ["fighter", "priest"] },
  dragonmail: { name: "ドラゴンメイル",   type: "armor", def: 8, price: 5000, jobs: ["fighter", "priest"] },

  /* ---------- 盾 ---------- */
  buckler: { name: "ちいさなたて",   type: "shield", def: 1, price: 40,  jobs: ["fighter", "thief", "priest"] },
  kite:    { name: "カイトシールド", type: "shield", def: 2, price: 220, jobs: ["fighter", "priest"] },
  tower:   { name: "タワーシールド", type: "shield", def: 3, price: 1200, jobs: ["fighter", "priest"] },

  /* ---------- 道具 ---------- */
  herb: {
    name: "やくそう", type: "tool", price: 20, desc: "HPを8〜14回復",
    async use(ctx, user, target) { await ctx.heal(target, rand(8, 14)); },
  },
  highherb: {
    name: "じょうやくそう", type: "tool", price: 120, desc: "HPを30〜45回復",
    async use(ctx, user, target) { await ctx.heal(target, rand(30, 45)); },
  },
  antidote: {
    name: "どくけしそう", type: "tool", price: 15, desc: "毒を消す",
    async use(ctx, user, target) { await ctx.cure(target, "poison"); },
  },

  /* ---------- 大事なもの ---------- */
  // 昔の物語（地下迷宮）の だいじな物。今は 手に入らないが、古いセーブデータに 残っていても 困らないよう 残している
  orb: { name: "星のオーブ", type: "key", price: 0, desc: "昔の 冒険の 記念の 宝珠" },
};

// 未鑑定のときの名前
const UNKNOWN_NAME = { weapon: "？ぶき", armor: "？よろい", shield: "？たて" };
for (const [id, d] of Object.entries(ITEMS)) {
  d.id = id;
  d.unknownName = UNKNOWN_NAME[d.type] ?? d.name;
}

// 武器屋の品ぞろえ（宝箱でしか手に入らない物は入れない）
export const SHOP_STOCK = [
  "staff", "dagger", "mace", "shortsword", "longsword",
  "sling", "shortbow", "knives", "crossbow",
  "clothes", "robe", "leather", "chain",
  "buckler", "kite",
  "herb", "highherb", "antidote",
];

// 召喚したときの初期装備
export const STARTER = {
  fighter: ["shortsword", "leather"],
  thief:   ["dagger", "clothes"],
  priest:  ["mace", "clothes"],
  mage:    ["staff", "robe"],
};
