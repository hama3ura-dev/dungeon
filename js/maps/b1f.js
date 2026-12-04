// 塔 1階
// '+' 柱 / '-' '|' 壁 / 'D' 扉 / ' ' 通路
// 'S' 下り階段（1階では街へ） / '>' 上り階段（手前に その階の ボスが いる） / 'G' 藍の 部屋（5階だけ）
// 'L' 鍵の かかった 扉（壁の 位置に 置く。その階の 鍵で 開く） / 'a'〜'z' 宝箱（中身は 下の chests）

import { encounters } from "../monsters/monster1.js";

export default {
  id: "b1f",
  name: "塔 1階",
  // この階の ボス（上り階段の 前で 待ちかまえている）
  boss: {
    name: "巨大にゃんぷっぷ",
    text: "上り階段の 前を、巨大な にゃんぷっぷが ふさいでいる……！",
    intro: "巨大にゃんぷっぷが ぷっぷと ふくらんだ！",
    enemies: [{ id: "giantnyanpuppu", count: 1 }, { id: "slime", count: 2 }],
  },
  startDir: 2,                 // 階段から降りたときの向き（0北 1東 2南 3西）
  wallTint: 0xffffff,          // 壁の色味（階ごとの雰囲気）
  layout: [
    "+-+-+-+-+-+-+-+-+",
    "|S  |     D     |",
    "+ + + +-+-+ +-+ +",
    "| | |   |   | | |",
    "+ + +-+ + +-+ + +",
    "| |     D |   | |",
    "+ +-+-+-+ + +-+ +",
    "|   |     |     |",
    "+-+ + +-+-+-+D+-+",
    "|   D |       |a|",
    "+ +-+ + +-+-+ + +",
    "| |   | |   | | |",
    "+ + +-+ + + + + +",
    "|   |b    |   D |",
    "+-+ +-+-+-+-+-+L+",
    "|             |>|",
    "+-+-+-+-+-+-+-+-+",
  ],

  // 宝箱（地図の a〜z の マス）。key: その階の 鍵 / item: アイテム / gold: お金 / enemies: 番人
  //   find: 見つけたときの 文 / text: 開けたときの 文 / intro: 番人が 出たときの 文
  chests: {
    a: { key: true, text: "さびた 鉄の 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "longsword", text: "使いこまれた 剣が しまわれていた。" },
  },

  encounterRate: 0.1,          // 1歩ごとに敵と出会う確率
  encounters,                  // 出現テーブルは monsters/monster1.js

  // 戦闘に勝ったとき宝箱が出る確率と中身（武器・鎧・盾は未鑑定で出る）
  treasureRate: 0.35,
  treasure: [
    { weight: 5,   id: "herb" },
    { weight: 2,   id: "antidote" },
    { weight: 2,   id: "shortsword" },
    { weight: 1,   id: "longsword" },
    { weight: 2,   id: "leather" },
    { weight: 1,   id: "chain" },
    { weight: 2,   id: "buckler" },
    { weight: 0.8, id: "kite" },
    { weight: 0.6, id: "magestaff" },
    { weight: 0.6, id: "battleaxe" },
    { weight: 0.4, id: "mithril" },
    { weight: 1,   id: "shortbow" },     // 飛び道具
  ],
};
