// 各階のボス
//   1〜4階：上り階段（>）の前で 待ちかまえている。倒すと 上の階へ 進める
//   5階   ：最上階の 奥（G）に 暴走した 藍が いる。止めると ゲームクリア
// 出現テーブルは無く、maps/ の各階の boss で呼び出す。
//
// 絵は 今は 既存のモンスターの絵を 色違いにした 仮の絵。
// 自分で用意した絵（使ってよい絵）は img/monster/{id}.webp に置けば 差し替わる（例: giantnyanpuppu.webp）。
// そのときは tint は かからない。くわしくは mod.txt。

export const monsters = [
  {
    // 1階のボス
    id: "giantnyanpuppu", name: "巨大にゃんぷっぷ", img: "img/monster/slime.svg", flee: 0,
    tint: "hue-rotate(-150deg) saturate(1.3) brightness(1.3)", size: 1.25,
    level: 4, hp: [45, 55], def: 1, agi: 8, atk: [3, 7], sleepResist: 50,
    spell: { name: "のしかかり", chance: 25, target: "one", dmg: [6, 10] },
    exp: 300, gold: [80, 120],
  },
  {
    // 2階のボス
    id: "tsuchikonomurakami", name: "ツチコノ村上さん", img: "img/monster/mushroom.svg", flee: 0,
    tint: "hue-rotate(40deg) saturate(.8) brightness(1.1)", size: 1.25,
    level: 7, hp: [85, 100], def: 2, agi: 12, atk: [4, 9], sleepResist: 60,
    spell: { name: "しっぽで なぎはらう", chance: 30, target: "all", dmg: [4, 8] },
    weak: ["ice"],
    poisonResist: 50,
    exp: 700, gold: [150, 250],
  },
  {
    // 3階のボス
    id: "murakami", name: "村上さん", img: "img/monster/goblin.svg", flee: 0,
    tint: "hue-rotate(180deg) saturate(.6) brightness(1.2)", size: 1.25,
    level: 10, hp: [130, 150], def: 3, agi: 11, atk: [6, 12], attacks: 2, sleepResist: 70,
    spell: { name: "ながい しごとの はなし", chance: 30, target: "all", status: "sleep", statusChance: 40 },
    exp: 1600, gold: [300, 450],
  },
  {
    // 4階のボス
    id: "shuriro", name: "しゅりろ", img: "img/monster/wizard.svg", flee: 0,
    tint: "hue-rotate(200deg) saturate(1.6)", size: 1.25,
    level: 13, hp: [180, 210], def: 5, agi: 14, atk: [8, 14], attacks: 2, sleepResist: 100,
    spell: { name: "きょうせい デプロイ", chance: 30, target: "all", dmg: [10, 16] },
    mp: 30, castChance: 35,
    spells: [
      { name: "ホットフィックス", mp: 8, target: "self", heal: [30, 40] },
      { name: "レビューまち", mp: 6, target: "all", status: "sleep", statusChance: 35 },
    ],
    poisonResist: 50,
    exp: 3600, gold: [500, 700],
  },
  {
    // 5階のボス（ラスボス）
    id: "ai", name: "藍（暴走中）", img: "img/monster/darkknight.svg", flee: 0,
    tint: "hue-rotate(200deg) saturate(1.5) brightness(1.15)", size: 1.25,
    level: 17, hp: [260, 300], def: 6, agi: 16, atk: [12, 20], attacks: 2, hitBonus: 10, sleepResist: 100,
    spell: { name: "ぼうそう ノート", chance: 30, target: "all", dmg: [14, 22] },
    mp: 50, castChance: 35,
    spells: [
      { name: "じこしゅうふく", mp: 12, target: "self", heal: [40, 60] },
      { name: "ハルシネーション", mp: 8, target: "all", status: "sleep", statusChance: 30 },
      { name: "けいさんの あらし", mp: 10, target: "all", dmg: [16, 24] },
    ],
    poisonResist: 100,
    exp: 11600, gold: [1000, 1500],
  },
];

export const encounters = [];
