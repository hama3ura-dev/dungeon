// 塔 2階のモンスター（弱い順）と出現テーブル
// 目安のレベル：3〜5

export const monsters = [
  {
    id: "wolf", name: "はぐれオオカミ", img: "img/monster/wolf.svg", flee: 40,
    level: 3, hp: [10, 15], def: 1, agi: 14, atk: [2, 6],
    weak: ["fire"],
    exp: 75, gold: [4, 10],
  },
  {
    id: "spider", name: "どくグモ", img: "img/monster/spider.svg",
    level: 3, hp: [9, 14], def: 1, agi: 12, atk: [2, 5], poison: 40,
    weak: ["fire"],
    poisonResist: 50,
    exp: 85, gold: [5, 12],
  },
  {
    id: "goblinwarrior", name: "ゴブリンせんし", img: "img/monster/goblin.svg", flee: 40,
    tint: "hue-rotate(-80deg) saturate(1.4)",
    level: 4, hp: [16, 22], def: 2, agi: 10, atk: [3, 7],
    exp: 115, gold: [10, 20],
  },
  {
    id: "ghost", name: "さまようゆうれい", img: "img/monster/ghost.svg", flee: 0,
    level: 4, hp: [12, 18], def: 2, agi: 13, atk: [2, 6], sleepResist: 100,
    spell: { name: "のろいのこえ", chance: 25, target: "one", dmg: [4, 8] },
    weak: ["holy"],
    poisonResist: 100,
    exp: 135, gold: [8, 18],
  },
  {
    id: "zombie", name: "くさったしたい", img: "img/monster/zombie.svg", flee: 0,
    level: 5, hp: [24, 32], def: 1, agi: 5, atk: [4, 8], poison: 25, sleepResist: 100,
    weak: ["fire", "holy"],
    poisonResist: 100,
    exp: 160, gold: [10, 25],
  },
];

// 元は6階のモンスター。2階に合わせて弱くした（この階では一番強い）
monsters.push({
  id: "evileye", name: "イビルアイ", img: "img/monster/eye.svg",
  tint: "hue-rotate(140deg) saturate(1.8)",
  level: 5, hp: [20, 26], def: 2, agi: 12, atk: [3, 6],
  spell: { name: "ねむりのひかり", chance: 30, target: "all", status: "sleep", statusChance: 35 },
  weak: ["thunder"],
  exp: 180, gold: [15, 30],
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
