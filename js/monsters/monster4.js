// 塔 4階のモンスター（弱い順）と出現テーブル
// 目安のレベル：13〜17（仲間の レベル。1つの 階で 4レベル 上がる つもり）

export const monsters = [
  {
    id: "vampire", name: "バンパイア", img: "img/monster/bat.svg", flee: 40,
    tint: "hue-rotate(100deg) saturate(1.8)",
    level: 12, hp: [36, 48], def: 3, agi: 18, atk: [8, 19], attacks: 2,
    drain: 80,                                     // 打撃の 80% が 吸血（与えた ダメージの ぶん 回復）、20% が ふつうの 攻撃
    weak: ["thunder"],
    exp: 460, gold: [20, 40],
  },
  {
    // 元は 3階（その前は 6階）の モンスター。2026-12-11 に 4階へ 移した（経験値 390 → 430）
    id: "crystalgolem", name: "クリスタルゴーレム", img: "img/monster/golem.svg", flee: 0,
    tint: "hue-rotate(150deg) saturate(2) brightness(1.3)", size: 1.1,
    level: 12, hp: [70, 84], def: 4, agi: 5, atk: [13, 23], sleepResist: 100,
    weak: ["thunder"], resist: ["ice"],
    poisonResist: 100,
    exp: 485, gold: [25, 55],
  },
  {
    id: "troll", name: "トロル", img: "img/monster/goblin.svg",
    tint: "hue-rotate(60deg) saturate(.6) brightness(.9)", size: 1.1,
    level: 12, hp: [63, 77], def: 3, agi: 7, atk: [15, 27],
    weak: ["fire"],
    exp: 505, gold: [25, 50],
  },
  {
    id: "tyranteye", name: "ふしぎなめだま", img: "img/monster/eye.svg",
    level: 13, hp: [42, 53], def: 4, agi: 12, atk: [6, 15],
    spell: { name: "ねむりのまなざし", chance: 35, target: "one", status: "sleep", statusChance: 60 },
    weak: ["thunder"],
    exp: 555, gold: [30, 60],
  },
  {
    id: "queenspider", name: "じょおうグモ", img: "img/monster/spider.svg",
    tint: "hue-rotate(200deg) saturate(1.5)", size: 1.1,
    level: 13, hp: [56, 70], def: 4, agi: 13, atk: [13, 23], poison: 50,
    weak: ["fire"],
    poisonResist: 50,
    exp: 630, gold: [35, 70],
  },
  {
    id: "necromancer", name: "ネクロマンサー", img: "img/monster/wizard.svg",
    tint: "hue-rotate(180deg)",
    level: 14, hp: [56, 67], def: 3, agi: 11, atk: [8, 17], sleepResist: 40,
    mp: 20, castChance: 55,
    spells: [
      { name: "やみのほのお", mp: 5, target: "all", dmg: [13, 25] },
      { name: "どくのきり", mp: 4, target: "all", status: "poison", statusChance: 40 },
      { name: "いやし", mp: 4, target: "ally", heal: [21, 35] },
    ],
    weak: ["holy"],
    poisonResist: 50,
    exp: 755, gold: [50, 90],
  },
];

// 元は6階のモンスター。4階に合わせて弱くした（この階では一番強い）
monsters.push({
  id: "bonedragon", name: "ボーンドラゴン", img: "img/monster/dragon.svg", flee: 0,
  tint: "grayscale(1) brightness(1.4)", size: 1.1,
  level: 15, hp: [84, 101], def: 5, agi: 9, atk: [17, 29], sleepResist: 100,
  spell: { name: "しのいき", chance: 30, target: "all", dmg: [17, 29] },
  weak: ["holy"], resist: ["ice"],
  poisonResist: 100,
  exp: 910, gold: [50, 100],
});

export const encounters = [
  // バンパイアが おおコウモリ（1階の モンスター）を 連れてくる
  { weight: 2, enemies: [{ id: "vampire",     count: [2, 3] }, { id: "bat",      count: [2, 5] }] },
  { weight: 3, enemies: [{ id: "troll",       count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "crystalgolem", count: [1, 2] }] },
  { weight: 3, enemies: [{ id: "tyranteye",     count: [1, 2] }, { id: "vampire",  count: [1, 2] }] },
  { weight: 2, enemies: [{ id: "queenspider", count: [1, 2] }] },
  // 2階の どくグモが じょおうグモに ついてくる（ほかの 階の モンスターも id で 呼べる）
  { weight: 1, enemies: [{ id: "queenspider", count: [1, 1] }, { id: "spider",   count: [2, 3] }] },
  { weight: 2, enemies: [{ id: "troll",       count: [1, 1] }, { id: "necromancer", count: [1, 1] }] },
  { weight: 1, enemies: [{ id: "bonedragon",  count: [1, 1] }] },
];
