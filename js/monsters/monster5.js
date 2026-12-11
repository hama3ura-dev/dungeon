// 塔 5階のモンスター（弱い順）と出現テーブル
// 目安のレベル：17〜21（仲間の レベル。1つの 階で 4レベル 上がる つもり）

export const monsters = [
  {
    id: "phantom", name: "ファントム", img: "img/monster/ghost.svg", flee: 0,
    tint: "hue-rotate(250deg) saturate(1.6)",
    level: 16, hp: [44, 55], def: 4, agi: 15, atk: [10, 20], sleepResist: 100,
    spell: { name: "いのちをすう", chance: 50, target: "one", dmg: [17, 27], drain: true },   // 防御を 無視、前列・後列 どちらも。与えた ダメージの ぶん 回復
    weak: ["holy"],
    poisonResist: 100,
    exp: 695, gold: [40, 80],
  },
  {
    id: "irongolem", name: "アイアンゴーレム", img: "img/monster/golem.svg", flee: 0,
    tint: "grayscale(1) brightness(1.15) sepia(.2) hue-rotate(180deg)",
    level: 16, hp: [77, 94], def: 6, agi: 5, atk: [15, 26], sleepResist: 70,
    weak: ["thunder"], resist: ["fire"],
    poisonResist: 100,
    exp: 765, gold: [30, 70],
  },
  {
    id: "wyvern", name: "ワイバーン", img: "img/monster/dragon.svg",
    tint: "hue-rotate(100deg)",
    level: 17, hp: [66, 82], def: 5, agi: 14, atk: [14, 24],
    spell: { name: "どくのいき", chance: 30, target: "all", dmg: [10, 20], status: "poison", statusChance: 40 },
    weak: ["ice"],
    exp: 840, gold: [50, 100],
  },
  {
    id: "ghoul", name: "グール", img: "img/monster/zombie.svg", flee: 0,
    tint: "hue-rotate(180deg)",
    level: 17, hp: [72, 88], def: 5, agi: 9, atk: [14, 24], attacks: 2, poison: 50, sleepResist: 100,
    weak: ["fire", "holy"],
    poisonResist: 100,
    exp: 910, gold: [40, 90],
  },
  {
    id: "archfiend", name: "あくまのしさい", img: "img/monster/wizard.svg",
    tint: "hue-rotate(310deg) saturate(1.8)",
    level: 18, hp: [61, 72], def: 5, agi: 13, atk: [10, 20],
    mp: 30, castChance: 55,
    spells: [
      { name: "いかずち", mp: 6, target: "all", dmg: [17, 31] },
      { name: "こおりのやり", mp: 5, target: "one", dmg: [34, 51] },
      { name: "ふかいねむり", mp: 5, target: "all", status: "sleep", statusChance: 30 },
      { name: "いやしのかぜ", mp: 8, target: "allyAll", heal: [16, 28] },
    ],
    weak: ["holy"], resist: ["fire"],
    poisonResist: 50,
    exp: 1055, gold: [80, 150],
  },
];

// 元は6階のモンスター。5階（最上階）に合わせて少し弱くした（この階では一番強い）
monsters.push({
  id: "reddragon", name: "レッドドラゴン", img: "img/monster/dragon.svg", size: 1.2,
  level: 19, hp: [121, 143], def: 6, agi: 12, atk: [17, 31], sleepResist: 60,
  spell: { name: "ほのおのいき", chance: 30, target: "all", dmg: [20, 34] },
  weak: ["ice"], resist: ["fire"],
  poisonResist: 50,
  exp: 1475, gold: [150, 300],
});

export const encounters = [
  { weight: 4, enemies: [{ id: "phantom",   count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "irongolem", count: [1, 1] }, { id: "phantom", count: [1, 2] }] },
  { weight: 3, enemies: [{ id: "wyvern",    count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "ghoul",     count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "archfiend", count: [1, 1] }, { id: "ghoul",   count: [1, 1] }] },
  { weight: 1, enemies: [{ id: "reddragon", count: [1, 1] }] },
];
