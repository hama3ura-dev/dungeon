// 塔 1階のモンスター（弱い順）と出現テーブル
// 目安のレベル：1〜5（仲間の レベル。1つの 階で 4レベル 上がる つもり）

export const monsters = [
  {
    id: "slime", name: "にゃんぷっぷ", img: "img/monster/slime.svg",
    level: 2, hp: [5, 10], def: 0, agi: 6, atk: [1, 4],
    weak: ["thunder"],
    exp: 30, gold: [1, 4],
  },
  {
    id: "bat", name: "おおコウモリ", img: "img/monster/bat.svg", flee: 40,
    level: 2, hp: [4, 7], def: 0, agi: 16, atk: [1, 4],
    weak: ["thunder"],
    exp: 30, gold: [0, 2],
  },
  {
    id: "mushroom", name: "どくキノコ", img: "img/monster/mushroom.svg", flee: 0,
    level: 3, hp: [7, 12], def: 1, agi: 5, atk: [1, 4], poison: 35,
    weak: ["fire"],
    poisonResist: 50,
    exp: 50, gold: [2, 6],
  },
  {
    id: "goblin", name: "ゴブリン", img: "img/monster/goblin.svg", flee: 40,
    level: 3, hp: [8, 14], def: 1, agi: 9, atk: [2, 6],
    exp: 55, gold: [3, 10],
  },
  {
    id: "skeleton", name: "がいこつけんし", img: "img/monster/skeleton.svg", flee: 0,
    level: 4, hp: [14, 22], def: 2, agi: 8, atk: [4, 8], hitBonus: 5, sleepResist: 100,
    weak: ["holy"],
    poisonResist: 100,
    exp: 105, gold: [8, 20],
  },
];

// 元は6階のモンスター。1階に合わせて弱くした（この階では一番強い）
monsters.push({
  id: "shadowwolf", name: "シャドウウルフ", img: "img/monster/wolf.svg", flee: 40,
  tint: "brightness(.55) saturate(.4) hue-rotate(220deg)",
  level: 4, hp: [14, 19], def: 1, agi: 15, atk: [1, 5], attacks: 2,
  weak: ["holy"],
  exp: 120, gold: [10, 22],
});

// 出現の 重み（合計 10）：にゃんぷっぷ 30%・コウモリ 20%・ゴブリン 20%・ゴブリン＋キノコ 10%・がいこつけんし 10%・シャドウウルフ 10%
// （2026-12-10：がいこつけんし・シャドウウルフが 出にくかったので 7% から 10% に）
export const encounters = [
  { weight: 3, enemies: [{ id: "slime",    count: [2, 4] }] },
  { weight: 2, enemies: [{ id: "bat",      count: [2, 3] }] },
  { weight: 2, enemies: [{ id: "goblin",   count: [1, 3] }] },
  { weight: 1, enemies: [{ id: "goblin",   count: [1, 2] }, { id: "mushroom", count: [1, 2] }] },
  { weight: 1, enemies: [{ id: "skeleton", count: [1, 1] }, { id: "slime",    count: [1, 2] }] },
  { weight: 1, enemies: [{ id: "shadowwolf", count: [1, 2] }] },
];
