// 塔 3階のモンスター（弱い順）と出現テーブル
// 目安のレベル：5〜8

export const monsters = [
  {
    id: "acidslime", name: "毒にゃんぷっぷ", img: "img/monster/slime.svg",
    tint: "hue-rotate(260deg) saturate(1.3)",
    level: 5, hp: [18, 24], def: 2, agi: 7, atk: [3, 7], poison: 30,
    weak: ["thunder"],
    poisonResist: 50,
    exp: 185, gold: [10, 25],
  },
  {
    id: "hellhound", name: "ヘルハウンド", img: "img/monster/wolf.svg",
    tint: "sepia(1) saturate(4) hue-rotate(-30deg)",
    level: 6, hp: [22, 30], def: 2, agi: 15, atk: [4, 8],
    spell: { name: "ひのいき", chance: 25, target: "all", dmg: [3, 7] },
    weak: ["ice"], resist: ["fire"],
    exp: 245, gold: [15, 30],
  },
  {
    id: "sorcerer", name: "まどうし", img: "img/monster/wizard.svg",
    level: 6, hp: [18, 24], def: 1, agi: 10, atk: [2, 5],
    mp: 12, castChance: 60,
    spells: [
      { name: "ほのおのや", mp: 3, target: "one", dmg: [8, 14] },
      { name: "ねむりのきり", mp: 3, target: "all", status: "sleep", statusChance: 35 },
      { name: "まもりのひかり", mp: 2, target: "allyAll", buffDef: 2 },
    ],
    exp: 270, gold: [20, 40],
  },
  {
    id: "stonegolem", name: "ストーンゴーレム", img: "img/monster/golem.svg", flee: 0,
    level: 7, hp: [40, 50], def: 3, agi: 4, atk: [5, 10], sleepResist: 50,
    resist: ["fire", "thunder"],
    poisonResist: 100,
    exp: 310, gold: [15, 35],
  },
  {
    id: "skeletonknight", name: "がいこつきし", img: "img/monster/skeleton.svg", flee: 0,
    tint: "sepia(1) saturate(3) hue-rotate(-15deg)",
    level: 7, hp: [32, 40], def: 3, agi: 10, atk: [5, 10], attacks: 2, sleepResist: 100,
    weak: ["holy"],
    poisonResist: 100,
    exp: 330, gold: [25, 50],
  },
];

// 元は6階のモンスター。3階に合わせて弱くした（この階では一番強い）
monsters.push({
  id: "crystalgolem", name: "クリスタルゴーレム", img: "img/monster/golem.svg", flee: 0,
  tint: "hue-rotate(150deg) saturate(2) brightness(1.3)", size: 1.1,
  level: 8, hp: [50, 60], def: 4, agi: 5, atk: [6, 11], sleepResist: 100,
  weak: ["thunder"], resist: ["ice"],
  poisonResist: 100,
  exp: 390, gold: [25, 55],
});

export const encounters = [
  { weight: 4, enemies: [{ id: "acidslime",      count: [2, 3] }] },
  { weight: 3, enemies: [{ id: "hellhound",      count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "sorcerer",       count: [1, 2] }, { id: "acidslime", count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "stonegolem",     count: [1, 1] }, { id: "sorcerer",  count: [1, 1] }] },
  { weight: 2, enemies: [{ id: "skeletonknight", count: [1, 2] }] },
  { weight: 1, enemies: [{ id: "crystalgolem",   count: [1, 1] }, { id: "acidslime", count: [0, 2] }] },
];
