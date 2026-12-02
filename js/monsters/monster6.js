// 地下6階のモンスター（弱い順）と出現テーブル
// 目安のレベル：14〜17

export const monsters = [
  {
    id: "shadowwolf", name: "シャドウウルフ", img: "img/monster/wolf.svg",
    tint: "brightness(.55) saturate(.4) hue-rotate(220deg)",
    level: 14, hp: [70, 85], def: 5, agi: 18, atk: [10, 16], attacks: 2,
    exp: 560, gold: [60, 120],
  },
  {
    id: "crystalgolem", name: "クリスタルゴーレム", img: "img/monster/golem.svg",
    tint: "hue-rotate(150deg) saturate(2) brightness(1.3)", size: 1.15,
    level: 15, hp: [110, 130], def: 7, agi: 6, atk: [12, 20], sleepResist: 100,
    exp: 650, gold: [50, 120],
  },
  {
    id: "tyranteye", name: "イビルアイ", img: "img/monster/eye.svg",
    tint: "hue-rotate(140deg) saturate(1.8)",
    level: 15, hp: [80, 95], def: 6, agi: 14, atk: [8, 14],
    spell: { name: "ねむりのひかり", chance: 40, target: "all", status: "sleep", statusChance: 45 },
    exp: 700, gold: [80, 160],
  },
  {
    id: "bonedragon", name: "ボーンドラゴン", img: "img/monster/dragon.svg",
    tint: "grayscale(1) brightness(1.4)", size: 1.15,
    level: 16, hp: [120, 140], def: 6, agi: 10, atk: [12, 20], sleepResist: 100,
    spell: { name: "しのいき", chance: 35, target: "all", dmg: [12, 22] },
    exp: 800, gold: [100, 200],
  },
  {
    id: "reddragon", name: "レッドドラゴン", img: "img/monster/dragon.svg", size: 1.3,
    level: 17, hp: [150, 180], def: 7, agi: 13, atk: [14, 24], sleepResist: 60,
    spell: { name: "ほのおのいき", chance: 35, target: "all", dmg: [16, 28] },
    exp: 1000, gold: [200, 400],
  },
];

export const encounters = [
  { weight: 4, enemies: [{ id: "shadowwolf",   count: [1, 3] }] },
  { weight: 3, enemies: [{ id: "crystalgolem", count: [1, 1] }, { id: "shadowwolf", count: [1, 1] }] },
  { weight: 3, enemies: [{ id: "tyranteye",    count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "bonedragon",   count: [1, 1] }, { id: "tyranteye",  count: [0, 1] }] },
  { weight: 1, enemies: [{ id: "reddragon",    count: [1, 1] }] },
];
