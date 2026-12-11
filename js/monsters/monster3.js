// 塔 3階のモンスター（弱い順）と出現テーブル
// 目安のレベル：9〜13（仲間の レベル。1つの 階で 4レベル 上がる つもり）

export const monsters = [
  {
    id: "acidslime", name: "毒にゃんぷっぷ", img: "img/monster/slime.svg",
    tint: "hue-rotate(260deg) saturate(1.3)",
    level: 8, hp: [22, 29], def: 2, agi: 7, atk: [6, 13], poison: 30,
    weak: ["thunder"],
    poisonResist: 50,
    exp: 210, gold: [10, 25],
  },
  {
    id: "hellhound", name: "ヘルハウンド", img: "img/monster/wolf.svg",
    tint: "sepia(1) saturate(4) hue-rotate(-30deg)",
    level: 9, hp: [26, 36], def: 2, agi: 15, atk: [8, 15],
    spell: { name: "ひのいき", chance: 25, target: "all", dmg: [6, 13] },
    weak: ["ice"], resist: ["fire"],
    exp: 275, gold: [15, 30],
  },
  {
    id: "sorcerer", name: "まどうし", img: "img/monster/wizard.svg",
    level: 9, hp: [22, 29], def: 1, agi: 10, atk: [4, 10],
    mp: 12, castChance: 60,
    spells: [
      { name: "ほのおのや", mp: 3, target: "one", dmg: [15, 27] },
      { name: "ねむりのきり", mp: 3, target: "all", status: "sleep", statusChance: 35 },
      { name: "まもりのひかり", mp: 2, target: "allyAll", buffDef: 2 },
    ],
    exp: 300, gold: [20, 40],
  },
  {
    id: "stonegolem", name: "ストーンゴーレム", img: "img/monster/golem.svg", flee: 0,
    level: 10, hp: [48, 60], def: 3, agi: 4, atk: [10, 19], sleepResist: 50,
    resist: ["fire", "thunder"],
    poisonResist: 100,
    exp: 350, gold: [15, 35],
  },
  {
    id: "skeletonknight", name: "がいこつきし", img: "img/monster/skeleton.svg", flee: 0,
    tint: "sepia(1) saturate(3) hue-rotate(-15deg)",
    level: 10, hp: [38, 48], def: 3, agi: 10, atk: [10, 19], attacks: 2, sleepResist: 100,
    weak: ["holy"],
    poisonResist: 100,
    exp: 370, gold: [25, 50],
  },
];

export const encounters = [
  { weight: 4, enemies: [{ id: "acidslime",      count: [2, 3] }] },
  { weight: 3, enemies: [{ id: "hellhound",      count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "sorcerer",       count: [1, 2] }, { id: "acidslime", count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "stonegolem",     count: [1, 1] }, { id: "sorcerer",  count: [1, 1] }] },
  { weight: 2, enemies: [{ id: "skeletonknight", count: [1, 2] }] },
];
