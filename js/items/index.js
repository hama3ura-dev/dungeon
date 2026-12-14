// アイテムの一覧（表で 見るなら tools/items.xlsx）
//
// 項目の意味
//   type   "weapon" 武器 / "armor" 鎧 / "shield" 盾 / "accessory" 装飾品 / "tool" 道具 / "loot" 換金品 / "key" 大事なもの
//   min,max 武器のダメージ
//   def    鎧・盾・装飾品の防御力
//   装備したときの 特別な 効果（どの 装備にも 書ける。省略できる。いくつ 書いても よい）
//     hit   命中率 +（%）       crit  会心の一撃 +（%）
//     flee  逃げる 成功率 +（%。パーティーで 一番 大きい 値が 効く）
//     guard ふせぐ 状態 ["poison"] 毒 / ["sleep"] 眠り（その 人には かからない）
//     regen 1歩 歩くごとに HPが この 数だけ 回復する（いやしのよろい・ドラゴンメイル）
//     mpRegen 1歩 歩くごとに MPが この 数だけ 回復する（けんじゃのつえ）
//     noAmbush true なら パーティーが 不意を つかれない（けいかいのおまもり）
//     sight 3Dの 景色が この マス数だけ 先まで 見える（ほしあかりのランタン。パーティーで 一番 大きい 値）
//     battleUse 装備中なら 戦闘の「どうぐ」から 使える（MPも 使わず、なくならない）
//               { name: "いかずちの あらし", desc: "敵全体に 雷の ダメージ", use: async (ctx, 使った人) => { ... } }
//   price  もとの 値段。売値は この 半分（js/inventory.js の sellPrice）。
//          武器屋の 買値は 武器・鎧・盾・装飾品だけ この SHOP_MARKUP 倍（js/inventory.js の buyPrice）。道具は そのまま。
//          武器屋で 売っている 物は 下の SHOP_STOCK
//   jobs   装備できる職業（省略すると全職業）
//   ranged 飛び道具（true なら 後列からも「たたかう」が できる）
//   spellRate 魔法使いの 攻撃呪文の ダメージ 倍率（杖。js/inventory.js の spellRate）
//   spellStep 鍛えるごとに spellRate に 足す 値（+1〜+3）
//   twoHanded 両手もちの 武器（true なら 盾を 装備できない。装備すると 盾は はずれる。js/inventory.js の shieldBlocker）
//   element 武器の 属性 "fire" 火 / "ice" 氷 / "thunder" 雷 / "holy" 聖（モンスターの 弱点なら ダメージ 1.5倍。js/rules.js の ELEMENTS）
//   use    道具を使ったときの処理  async (ctx, 使った人, 対象) => { ... }
//   noTarget 道具で だれに 使うか 選ばない（きかんのまきもの）
//   campOnly 塔の 中の キャンプでだけ 使える（戦闘・街・ステータス画面では 使えない）
//
// 武器・鎧・盾は 種類ごとに 弱い 順に ならべてある。
// 宝箱から出た武器・鎧・盾・装飾品は「未鑑定」で、武器屋で鑑定するまで本当の名前がわからない。

import { rand } from "../util.js";

export const ITEMS = {
  /* ---------- 武器（弱い 順）。★ は 宝箱でしか 手に入らない ---------- */
  staff:          { name: "つえ",             type: "weapon", min: 1, max: 4,  price: 20 },
  dagger:         { name: "ダガー",           type: "weapon", min: 1, max: 6,   price: 30,   jobs: ["fighter", "thief", "mage"] },
  club:           { name: "こんぼう",         type: "weapon", min: 2, max: 4,   price: 15 },
  mace:           { name: "メイス",           type: "weapon", min: 2, max: 6,  price: 50,   jobs: ["fighter", "priest"] },
  magestaff:      { name: "まどうしのつえ",   type: "weapon", min: 3, max: 6,   price: 300,  jobs: ["mage"], spellRate: 1.2, spellStep: 0.1 },                       // ★
  shortsword:     { name: "ショートソード",   type: "weapon", min: 2, max: 7,  price: 60,   jobs: ["fighter", "thief"] },
  runestaff:      { name: "ルーンのつえ",     type: "weapon", min: 4, max: 7,   price: 500,  jobs: ["mage"], spellRate: 1.5, spellStep: 0.15 },                       // ★
  thunderstaff:   { name: "いかずちのつえ",   type: "weapon", min: 3, max: 7,  price: 3500, jobs: ["priest", "mage"],              // ★ 特別
                    battleUse: {
                      name: "いかずちの あらし", desc: "敵全体に 雷の ダメージ（MPを 使わない）",
                      async use(ctx) { for (const t of ctx.enemies()) await ctx.damage(t, rand(10, 18), "thunder"); },
                    } },
  rapier:         { name: "レイピア",         type: "weapon", min: 3, max: 8,  price: 120,  jobs: ["fighter", "thief"], hit: 5 },
  handaxe:        { name: "ハンドアックス",   type: "weapon", min: 2, max: 9,  price: 100,  jobs: ["fighter"] },
  starstaff:      { name: "ほしのつえ",       type: "weapon", min: 5, max: 8,   price: 1000, jobs: ["mage"], spellRate: 1.9, spellStep: 0.2 },                       // ★
  longsword:      { name: "ロングソード",     type: "weapon", min: 3, max: 9,  price: 150,  jobs: ["fighter"] },
  warhammer:      { name: "ウォーハンマー",   type: "weapon", min: 3, max: 10, price: 220,  jobs: ["fighter", "priest"] },
  sagestaff:      { name: "けんじゃのつえ",   type: "weapon", min: 4, max: 9,  price: 2400, jobs: ["priest", "mage"], mpRegen: 1 }, // ★ 特別：歩くと MP 回復
  assassindagger: { name: "アサシンダガー",   type: "weapon", min: 4, max: 9,  price: 800,  jobs: ["thief"], crit: 10 },            // ★
  holymace:       { name: "せいなるメイス",   type: "weapon", min: 4, max: 10, price: 1100, jobs: ["fighter", "priest"], element: "holy" },   // ★
  morningstar:    { name: "モーニングスター", type: "weapon", min: 4, max: 11, price: 700,  jobs: ["fighter", "priest"] },             // ★
  battleaxe:      { name: "バトルアックス",   type: "weapon", min: 6, max: 16, price: 450,  jobs: ["fighter"], twoHanded: true },                    // ★
  bastardsword:   { name: "バスタードソード", type: "weapon", min: 6, max: 14, price: 650,  jobs: ["fighter"] },                    // ★
  mithrilsword:   { name: "ミスリルソード",   type: "weapon", min: 6, max: 12, price: 1500, jobs: ["fighter", "thief"] },           // ★
  icesword:       { name: "こおりのやいば",   type: "weapon", min: 6, max: 14, price: 2200, jobs: ["fighter", "thief"], element: "ice" },     // ★
  thunderspear:   { name: "いかずちのやり",   type: "weapon", min: 11, max: 21, price: 2600, jobs: ["fighter"], element: "thunder", twoHanded: true },          // ★
  flamesword:     { name: "ほのおのつるぎ",   type: "weapon", min: 14, max: 26, price: 4000, jobs: ["fighter"], element: "fire" },             // ★
  lightsword:     { name: "ひかりのつるぎ",   type: "weapon", min: 17, max: 31, price: 5000, jobs: ["fighter"], element: "holy" },             // ★
  greataxe:       { name: "グレートアックス", type: "weapon", min: 20, max: 40, price: 4500, jobs: ["fighter"], twoHanded: true },                    // ★

  // 飛び道具（ranged: true）：後列からでも「たたかう」が できる（弱い 順）
  //   2026-12-14 に 見直し：盗賊が 後半 弱かったので、ほうおうのゆみを 2倍（8-15 → 16-30）に して 間を 約1.4倍ずつ 上げた。スリングは そのまま。
  //   クロスボウを ロングボウより 上に し、ロングボウを 武器屋へ・クロスボウを 宝箱だけ（3階）に 入れかえた
  // 弓・クロスボウは 両手もち（盾を 持てない）。スリング・なげナイフは 片手
  sling:      { name: "スリング",       type: "weapon", min: 1, max: 3,  price: 25,   ranged: true },
  shortbow:   { name: "ショートボウ",   type: "weapon", min: 2, max: 6,  price: 100,  ranged: true, jobs: ["fighter", "thief"], twoHanded: true },
  knives:     { name: "なげナイフ",     type: "weapon", min: 3, max: 8,  price: 180,  ranged: true, jobs: ["thief"] },
  longbow:    { name: "ロングボウ",     type: "weapon", min: 5, max: 11, price: 800,  ranged: true, jobs: ["fighter", "thief"], twoHanded: true },
  crossbow:   { name: "クロスボウ",     type: "weapon", min: 8, max: 15, price: 1500, ranged: true, jobs: ["fighter", "thief"], twoHanded: true },                      // ★
  elvenbow:   { name: "エルフのゆみ",   type: "weapon", min: 12, max: 21, price: 2600, ranged: true, jobs: ["fighter", "thief"], twoHanded: true },                      // ★
  phoenixbow: { name: "ほうおうのゆみ", type: "weapon", min: 16, max: 30, price: 5000, ranged: true, jobs: ["fighter", "thief"], element: "fire", twoHanded: true },    // ★

  /* ---------- 鎧（弱い 順） ---------- */
  clothes:     { name: "ぬののふく",         type: "armor", def: 1, price: 15 },
  robe:        { name: "ローブ",             type: "armor", def: 2, price: 40,   jobs: ["priest", "mage"] },
  travelgarb:  { name: "たびびとのふく",     type: "armor", def: 2, price: 90, flee: 10 },
  leather:     { name: "かわのよろい",       type: "armor", def: 3, price: 80,   jobs: ["fighter", "thief", "priest"] },
  magerobe:    { name: "まどうしのローブ",   type: "armor", def: 4, price: 300,  jobs: ["priest", "mage"] },
  elvencloak:  { name: "エルフのマント",     type: "armor", def: 4, price: 800, flee: 15 },                                       // ★
  chain:       { name: "くさりかたびら",     type: "armor", def: 5, price: 250,  jobs: ["fighter", "priest"] },
  scalemail:   { name: "スケイルメイル",     type: "armor", def: 6, price: 500,  jobs: ["fighter", "priest"] },
  holyrobe:    { name: "せいじゃのころも",   type: "armor", def: 6, price: 1200, jobs: ["priest", "mage"], guard: ["poison"] },   // ★
  shadowgarb:  { name: "やみのころも",       type: "armor", def: 6, price: 1500, jobs: ["thief"], crit: 8 },             // ★
  breastplate: { name: "ブレストプレート",   type: "armor", def: 7, price: 900,  jobs: ["fighter", "thief"] },          // ★
  regenmail:   { name: "いやしのよろい",     type: "armor", def: 7, price: 3500, jobs: ["fighter", "thief", "priest"], regen: 1 },   // ★ 特別：歩くと 回復
  mithril:     { name: "ミスリルのよろい",   type: "armor", def: 8, price: 1500, jobs: ["fighter", "thief", "priest"] },  // ★
  platemail:   { name: "プレートアーマー",   type: "armor", def: 9, price: 2500, jobs: ["fighter", "priest"] },          // ★
  dragonmail:  { name: "ドラゴンメイル",     type: "armor", def: 10, price: 5000, jobs: ["fighter", "priest"], regen: 1 },  // ★ 特別：歩くと HP 回復

  /* ---------- 盾（弱い 順） ---------- */
  woodshield:    { name: "きのたて",         type: "shield", def: 1, price: 20 },
  buckler:       { name: "ちいさなたて",     type: "shield", def: 2, price: 60,   jobs: ["fighter", "thief", "priest"] },
  kite:          { name: "カイトシールド",   type: "shield", def: 3, price: 300,  jobs: ["fighter", "priest"] },
  mirrorshield:  { name: "かがみのたて",     type: "shield", def: 3, price: 2500, jobs: ["fighter", "thief", "priest"], guard: ["sleep"] },   // ★ 特別：眠らない
  tower:         { name: "タワーシールド",   type: "shield", def: 4, price: 1200, jobs: ["fighter", "priest"] },              // ★
  mithrilshield: { name: "ミスリルのたて",   type: "shield", def: 4, price: 1800, jobs: ["fighter", "thief", "priest"], hit: 5 },    // ★
  dragonshield:  { name: "ドラゴンシールド", type: "shield", def: 5, price: 4000, jobs: ["fighter", "priest"] },              // ★

  /* ---------- 装飾品（だれでも 1つ 装備できる） ---------- */
  protectring: { name: "まもりのゆびわ",     type: "accessory", def: 1,         price: 300 },
  hitbangle:   { name: "めいちゅうのうでわ", type: "accessory", hit: 10,        price: 400 },
  poisoncharm: { name: "どくよけのおまもり", type: "accessory", guard: ["poison"], price: 450 },
  windpendant: { name: "かぜのペンダント",   type: "accessory", flee: 15,       price: 600 },
  // ↓ ここから下は宝箱でしか手に入らない
  wakebell:    { name: "めざめのすず",       type: "accessory", guard: ["sleep"], price: 900 },
  thiefgloves: { name: "ぬすっとのてぶくろ", type: "accessory", crit: 10, hit: 5, price: 1200 },
  dragonscale: { name: "りゅうのうろこ",     type: "accessory", def: 3, guard: ["poison"], price: 3000 },
  lantern:     { name: "ほしあかりのランタン", type: "accessory", sight: 2.5,  price: 1200 },   // 特別：3Dの 景色が 先まで 見える
  wardcharm:   { name: "けいかいのおまもり",   type: "accessory", noAmbush: true, price: 1500 },  // 特別：不意を つかれない

  /* ---------- 道具 ---------- */
  herb: {
    name: "やくそう", type: "tool", price: 20, desc: "HPを8〜14回復", heals: true,   // heals：HP が 満タンの 人には 使えない（キャンプ・ステータス画面）
    async use(ctx, user, target) { await ctx.heal(target, rand(8, 14)); },
  },
  highherb: {
    name: "じょうやくそう", type: "tool", price: 120, desc: "HPを30〜45回復", heals: true,
    async use(ctx, user, target) { await ctx.heal(target, rand(30, 45)); },
  },
  antidote: {
    name: "どくけしそう", type: "tool", price: 15, desc: "毒を消す", cures: "poison",   // cures：その 状態で ない 人には 使えない
    async use(ctx, user, target) { await ctx.cure(target, "poison"); },
  },
  warpscroll: {
    name: "きかんのまきもの", type: "tool", price: 300, noTarget: true, campOnly: true,
    desc: "塔の 1階の 入り口へ 一瞬で もどる（塔の 中の キャンプで 使う。なくなる。僧侶の 呪文「きかん」と 同じ）",
    async use(ctx) { await ctx.warpEntrance(); },
  },

  /* ---------- 換金品（武器屋で 売って お金に する。宝箱で 手に入る） ---------- */
  amber:     { name: "こはくのかけら",     type: "loot", price: 200,  desc: "換金用" },
  silvercup: { name: "ぎんのさかずき",     type: "loot", price: 800,  desc: "換金用" },
  goldcrown: { name: "おうごんのかんむり", type: "loot", price: 3000, desc: "換金用" },

  /* ---------- 大事なもの ---------- */
  // 昔の物語（地下迷宮）の だいじな物。今は 手に入らないが、古いセーブデータに 残っていても 困らないよう 残している
  orb: { name: "星のオーブ", type: "key", price: 0, desc: "昔の 冒険の 記念の 宝珠" },
};

// 未鑑定のときの名前
const UNKNOWN_NAME = { weapon: "？ぶき", armor: "？よろい", shield: "？たて", accessory: "？そうしょくひん" };
for (const [id, d] of Object.entries(ITEMS)) {
  d.id = id;
  d.unknownName = UNKNOWN_NAME[d.type] ?? d.name;
}

// 武器屋の品ぞろえ（宝箱でしか手に入らない物は入れない）
export const SHOP_STOCK = [
  "staff", "dagger", "club", "mace", "shortsword", "rapier", "handaxe", "longsword", "warhammer",
  "sling", "shortbow", "knives", "longbow",
  "clothes", "robe", "travelgarb", "leather", "magerobe", "chain", "scalemail",
  "buckler", "woodshield", "kite",
  "protectring", "hitbangle", "poisoncharm", "windpendant",
  "herb", "highherb", "antidote", "warpscroll",
];

// 召喚したときの初期装備
export const STARTER = {
  fighter: ["shortsword", "leather"],
  thief:   ["dagger", "clothes"],
  priest:  ["mace", "clothes"],
  mage:    ["staff", "robe"],
};
