// 地下5階のモンスター（弱い順）と出現テーブル
// 目安のレベル：11〜14

export const monsters = [
  {
    id: "phantom", name: "ファントム", img: "img/monster/ghost.svg",
    tint: "hue-rotate(250deg) saturate(1.6)",
    level: 11, hp: [40, 50], def: 4, agi: 15, atk: [6, 12], sleepResist: 100,
    spell: { name: "いのちをすう", chance: 30, target: "one", dmg: [10, 16] },
    exp: 330, gold: [40, 80],
  },
  {
    id: "irongolem", name: "アイアンゴーレム", img: "img/monster/golem.svg",
    tint: "grayscale(1) brightness(1.15) sepia(.2) hue-rotate(180deg)",
    level: 11, hp: [70, 85], def: 6, agi: 5, atk: [9, 15], sleepResist: 70,
    exp: 360, gold: [30, 70],
  },
  {
    id: "wyvern", name: "ワイバーン", img: "img/monster/dragon.svg",
    tint: "hue-rotate(100deg)",
    level: 12, hp: [60, 75], def: 5, agi: 14, atk: [8, 14],
    spell: { name: "どくのいき", chance: 30, target: "all", dmg: [6, 12], status: "poison", statusChance: 40 },
    exp: 400, gold: [50, 100],
  },
  {
    id: "ghoul", name: "グール", img: "img/monster/zombie.svg",
    tint: "hue-rotate(180deg)",
    level: 12, hp: [65, 80], def: 5, agi: 9, atk: [8, 14], attacks: 2, poison: 50, sleepResist: 100,
    exp: 430, gold: [40, 90],
  },
  {
    id: "archfiend", name: "あくまのしさい", img: "img/monster/wizard.svg",
    tint: "hue-rotate(310deg) saturate(1.8)",
    level: 13, hp: [55, 65], def: 5, agi: 13, atk: [6, 12],
    spell: { name: "いかずち", chance: 45, target: "all", dmg: [10, 18] },
    exp: 500, gold: [80, 150],
  },
];

export const encounters = [
  { weight: 4, enemies: [{ id: "phantom",   count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "irongolem", count: [1, 1] }, { id: "phantom", count: [1, 2] }] },
  { weight: 3, enemies: [{ id: "wyvern",    count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "ghoul",     count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "archfiend", count: [1, 1] }, { id: "ghoul",   count: [1, 1] }] },
];
