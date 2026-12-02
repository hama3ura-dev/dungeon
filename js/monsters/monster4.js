// 地下4階のモンスター（弱い順）と出現テーブル
// 目安のレベル：8〜11

export const monsters = [
  {
    id: "bloodbat", name: "ブラッドバット", img: "img/monster/bat.svg",
    tint: "hue-rotate(100deg) saturate(1.8)",
    level: 8, hp: [26, 34], def: 3, agi: 18, atk: [4, 9], attacks: 2,
    exp: 180, gold: [20, 40],
  },
  {
    id: "troll", name: "トロル", img: "img/monster/goblin.svg",
    tint: "hue-rotate(60deg) saturate(.6) brightness(.9)", size: 1.15,
    level: 8, hp: [45, 55], def: 3, agi: 7, atk: [7, 13],
    exp: 200, gold: [25, 50],
  },
  {
    id: "evileye", name: "ふしぎなめだま", img: "img/monster/eye.svg",
    level: 9, hp: [30, 38], def: 4, agi: 12, atk: [3, 7],
    spell: { name: "ねむりのまなざし", chance: 35, target: "one", status: "sleep", statusChance: 60 },
    exp: 220, gold: [30, 60],
  },
  {
    id: "queenspider", name: "じょおうグモ", img: "img/monster/spider.svg",
    tint: "hue-rotate(200deg) saturate(1.5)", size: 1.15,
    level: 9, hp: [40, 50], def: 4, agi: 13, atk: [6, 11], poison: 50,
    exp: 250, gold: [35, 70],
  },
  {
    id: "necromancer", name: "ネクロマンサー", img: "img/monster/wizard.svg",
    tint: "hue-rotate(180deg)",
    level: 10, hp: [40, 48], def: 3, agi: 11, atk: [4, 8], sleepResist: 40,
    spell: { name: "やみのほのお", chance: 40, target: "all", dmg: [6, 12] },
    exp: 300, gold: [50, 90],
  },
];

export const encounters = [
  { weight: 4, enemies: [{ id: "bloodbat",    count: [2, 3] }] },
  { weight: 3, enemies: [{ id: "troll",       count: [1, 2] }] },
  { weight: 3, enemies: [{ id: "evileye",     count: [1, 2] }, { id: "bloodbat", count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "queenspider", count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "necromancer", count: [1, 1] }, { id: "troll",    count: [1, 1] }] },
];
