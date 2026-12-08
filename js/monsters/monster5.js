// 塔 5階のモンスター（弱い順）と出現テーブル
// 目安のレベル：11〜14

export const monsters = [
  {
    id: "phantom", name: "ファントム", img: "img/monster/ghost.svg", flee: 0,
    tint: "hue-rotate(250deg) saturate(1.6)",
    level: 11, hp: [40, 50], def: 4, agi: 15, atk: [6, 12], sleepResist: 100,
    spell: { name: "いのちをすう", chance: 30, target: "one", dmg: [10, 16] },
    weak: ["holy"],
    poisonResist: 100,
    exp: 765, gold: [40, 80],
  },
  {
    id: "irongolem", name: "アイアンゴーレム", img: "img/monster/golem.svg", flee: 0,
    tint: "grayscale(1) brightness(1.15) sepia(.2) hue-rotate(180deg)",
    level: 11, hp: [70, 85], def: 6, agi: 5, atk: [9, 15], sleepResist: 70,
    weak: ["thunder"], resist: ["fire"],
    poisonResist: 100,
    exp: 835, gold: [30, 70],
  },
  {
    id: "wyvern", name: "ワイバーン", img: "img/monster/dragon.svg",
    tint: "hue-rotate(100deg)",
    level: 12, hp: [60, 75], def: 5, agi: 14, atk: [8, 14],
    spell: { name: "どくのいき", chance: 30, target: "all", dmg: [6, 12], status: "poison", statusChance: 40 },
    weak: ["ice"],
    exp: 925, gold: [50, 100],
  },
  {
    id: "ghoul", name: "グール", img: "img/monster/zombie.svg", flee: 0,
    tint: "hue-rotate(180deg)",
    level: 12, hp: [65, 80], def: 5, agi: 9, atk: [8, 14], attacks: 2, poison: 50, sleepResist: 100,
    weak: ["fire", "holy"],
    poisonResist: 100,
    exp: 1000, gold: [40, 90],
  },
  {
    id: "archfiend", name: "あくまのしさい", img: "img/monster/wizard.svg",
    tint: "hue-rotate(310deg) saturate(1.8)",
    level: 13, hp: [55, 65], def: 5, agi: 13, atk: [6, 12],
    mp: 30, castChance: 55,
    spells: [
      { name: "いかずち", mp: 6, target: "all", dmg: [10, 18] },
      { name: "こおりのやり", mp: 5, target: "one", dmg: [20, 30] },
      { name: "ふかいねむり", mp: 5, target: "all", status: "sleep", statusChance: 30 },
      { name: "いやしのかぜ", mp: 8, target: "allyAll", heal: [15, 25] },
    ],
    weak: ["holy"], resist: ["fire"],
    poisonResist: 50,
    exp: 1160, gold: [80, 150],
  },
];

// 元は6階のモンスター。5階（最上階）に合わせて少し弱くした（この階では一番強い）
monsters.push({
  id: "reddragon", name: "レッドドラゴン", img: "img/monster/dragon.svg", size: 1.2,
  level: 14, hp: [110, 130], def: 6, agi: 12, atk: [10, 18], sleepResist: 60,
  spell: { name: "ほのおのいき", chance: 30, target: "all", dmg: [12, 20] },
  weak: ["ice"], resist: ["fire"],
  poisonResist: 50,
  exp: 1625, gold: [150, 300],
});

export const encounters = [
  { weight: 4, enemies: [{ id: "phantom",   count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "irongolem", count: [1, 1] }, { id: "phantom", count: [1, 2] }] },
  { weight: 3, enemies: [{ id: "wyvern",    count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "ghoul",     count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "archfiend", count: [1, 1] }, { id: "ghoul",   count: [1, 1] }] },
  { weight: 1, enemies: [{ id: "reddragon", count: [1, 1] }] },
];
