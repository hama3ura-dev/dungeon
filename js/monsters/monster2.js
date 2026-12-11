// 塔 2階のモンスター（弱い順）と出現テーブル
// 目安のレベル：5〜9（仲間の レベル。1つの 階で 4レベル 上がる つもり）

export const monsters = [
  {
    id: "wolf", name: "はぐれオオカミ", img: "img/monster/wolf.svg", flee: 40,
    level: 5, hp: [14, 21], def: 1, agi: 14, atk: [3, 10],
    weak: ["fire"],
    exp: 100, gold: [4, 10],
  },
  {
    id: "spider", name: "どくグモ", img: "img/monster/spider.svg",
    level: 5, hp: [13, 20], def: 1, agi: 12, atk: [3, 8], poison: 40,
    weak: ["fire"],
    poisonResist: 50,
    exp: 105, gold: [5, 12],
  },
  {
    id: "goblinwarrior", name: "ゴブリンせんし", img: "img/monster/goblin.svg", flee: 40,
    tint: "hue-rotate(-80deg) saturate(1.4)",
    level: 6, hp: [22, 31], def: 2, agi: 10, atk: [5, 12],
    exp: 145, gold: [10, 20],
  },
  {
    id: "ghost", name: "さまようゆうれい", img: "img/monster/ghost.svg", flee: 0,
    level: 6, hp: [17, 25], def: 2, agi: 13, atk: [3, 10], sleepResist: 100,
    spell: { name: "のろいのこえ", chance: 25, target: "one", dmg: [7, 14] },
    weak: ["holy"],
    poisonResist: 100,
    exp: 170, gold: [8, 18],
  },
  {
    id: "zombie", name: "くさったしたい", img: "img/monster/zombie.svg", flee: 0,
    level: 7, hp: [34, 45], def: 1, agi: 5, atk: [7, 14], poison: 25, sleepResist: 100,
    weak: ["fire", "holy"],
    poisonResist: 100,
    exp: 205, gold: [10, 25],
  },
];

// 元は6階のモンスター。2階に合わせて弱くした（この階では一番強い）
monsters.push({
  id: "evileye", name: "イビルアイ", img: "img/monster/eye.svg",
  tint: "hue-rotate(140deg) saturate(1.8)",
  level: 7, hp: [28, 36], def: 2, agi: 12, atk: [5, 10],
  spell: { name: "ねむりのひかり", chance: 30, target: "all", status: "sleep", statusChance: 35 },
  weak: ["thunder"],
  exp: 225, gold: [15, 30],
});

export const encounters = [
  { weight: 4, enemies: [{ id: "wolf",          count: [2, 3] }] },
  // 1階の シャドウウルフが はぐれオオカミの 群れに まざる（ほかの 階の モンスターも id で 呼べる）
  { weight: 1, enemies: [{ id: "wolf",          count: [2, 3] }, { id: "shadowwolf", count: [1, 1] }] },
  { weight: 3, enemies: [{ id: "spider",        count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "goblinwarrior", count: [1, 2] }, { id: "wolf",   count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "ghost",         count: [1, 3] }] },
  { weight: 2, enemies: [{ id: "zombie",        count: [1, 2] }, { id: "spider", count: [1, 1] }] },
  { weight: 1, enemies: [{ id: "evileye",     count: [1, 2] }] },
];
