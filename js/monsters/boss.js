// 祭壇の番人（地下6階の G のマスで戦う）
// 出現テーブルは無く、maps/b6f.js の boss で呼び出す

export const monsters = [
  {
    id: "darkknight", name: "やみのきし", img: "img/monster/darkknight.svg", size: 1.35,
    level: 20, hp: [300, 340], def: 7, agi: 16, atk: [18, 30], attacks: 2, hitBonus: 10, sleepResist: 100,
    spell: { name: "あんこくけん", chance: 25, target: "all", dmg: [15, 25] },
    exp: 5000, gold: [1000, 1500],
  },
];

export const encounters = [];
