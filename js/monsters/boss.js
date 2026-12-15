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
    level: 6, hp: [135, 165], def: 1, agi: 8, atk: [9, 21], sleepResist: 50,
    spell: { name: "のしかかり", chance: 25, target: "one", dmg: [18, 30] },
    exp: 420, gold: [80, 120],
  },
  {
    // 2階のボス
    id: "tsuchikonomurakami", name: "ツチコノ村上さん", img: "img/monster/mushroom.svg", flee: 0,
    tint: "hue-rotate(40deg) saturate(.8) brightness(1.1)", size: 1.25,
    level: 10, hp: [230, 270], def: 2, agi: 12, atk: [12, 27], sleepResist: 60,
    spell: { name: "しっぽで なぎはらう", chance: 30, target: "all", dmg: [12, 24] },
    weak: ["ice"],
    poisonResist: 50,
    exp: 980, gold: [150, 250],
  },
  {
    // 3階のボス
    id: "murakami", name: "村上さん", img: "img/monster/goblin.svg", flee: 0,
    tint: "hue-rotate(180deg) saturate(.6) brightness(1.2)", size: 1.25,
    level: 14, hp: [390, 450], def: 3, agi: 11, atk: [21, 42], attacks: 2, sleepResist: 70,
    spell: { name: "ながい しごとの はなし", chance: 30, target: "all", status: "sleep", statusChance: 40 },
    weak: ["ice"],
    exp: 2240, gold: [300, 450],
  },
  {
    // 4階のボス
    id: "shuriro", name: "しゅいろ", img: "img/monster/wizard.svg", flee: 0,
    tint: "hue-rotate(200deg) saturate(1.6)", size: 1.25,
    level: 18, hp: [396, 462], def: 5, agi: 14, atk: [22, 39], attacks: 2, sleepResist: 100,
    spell: { name: "きょうせい デプロイ", chance: 30, target: "all", dmg: [28, 45] },
    mp: 30, castChance: 35,
    spells: [
      { name: "ホットフィックス", mp: 8, target: "self", heal: [66, 88] },
      { name: "レビューまち", mp: 6, target: "all", status: "sleep", statusChance: 35 },
    ],
    poisonResist: 50,
    weak: ["fire"],
    exp: 5040, gold: [500, 700],
  },
  {
    // 5階のボス（ラスボス）
    id: "ai", name: "藍（暴走中）", img: "img/monster/darkknight.svg", flee: 0,
    tint: "hue-rotate(200deg) saturate(1.5) brightness(1.15)", size: 1.25,
    level: 23, hp: [442, 510], def: 6, agi: 16, atk: [26, 44], attacks: 2, hitBonus: 10, sleepResist: 100,
    spell: { name: "ぼうそう ノート", chance: 30, target: "all", dmg: [31, 48] },
    mp: 50, castChance: 35,
    spells: [
      { name: "じこしゅうふく", mp: 12, target: "self", heal: [68, 102] },
      { name: "ハルシネーション", mp: 8, target: "all", status: "sleep", statusChance: 30 },
      { name: "けいさんの あらし", mp: 10, target: "all", dmg: [35, 53] },
    ],
    poisonResist: 100,
    weak: ["thunder"],
    exp: 16240, gold: [1000, 1500],
  },
];

export const encounters = [];
