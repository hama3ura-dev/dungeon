// 塔 2階（記号の意味は b1f.js を参照）
import { encounters } from "../monsters/monster2.js";

export default {
  id: "b2f",
  name: "塔 2階",
  boss: {
    name: "ツチコノ村上さん",
    text: "上り階段の 前で、ツチコノ村上さんが とぐろを まいている……！",
    intro: "ツチコノ村上さんが こちらに 気づいた！",
    enemies: [{ id: "tsuchikonomurakami", count: 1 }, { id: "spider", count: 2 }],
  },
  startDir: 2,
  wallTint: 0xc8d4ff,          // 青みがかった石
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|S      D   |   |           |   |",
    "+ +-+-+-+ + + + +-+ +-+-+-+-+ + +",
    "|       | | | |   | |         | |",
    "+ + +-+-+ + + +-+ + + + + +-+ +-+",
    "| | |     |   | |     |     |   |",
    "+ + +-+ + + +-+ +-+-+ +-+-+ +-+ +",
    "| |   | |   | |   |     |>|   | |",
    "+ +-+-+-+ +-+ +-+ + +-+ +L+-+ + +",
    "|   |   |   | D   |   | |   | | |",
    "+-+ + +-+-+ +-+ +-+-+ +-+-+ + +-+",
    "|   |       |     |   | |   |   |",
    "+ + + +-+ +-+ +D+-+ + + + +-+-+ +",
    "| | | | | |   | |   |   | |     |",
    "+ + + +D+ + +-+-+ +-+ + + + +-+-+",
    "| | | | D   |     |RD | | | D   |",
    "+ +-+ + + + + +-+-+-+-+ + +-+-+ +",
    "|     | |     |   |     |       |",
    "+ + + + + + +-+ +-+ +-+ +-+-+-+-+",
    "| |   |   | |   |   | |   |     |",
    "+-+ + +-+-+ + + + +-+ +-+ + +-+D+",
    "|   |     | | |   |     | | |   |",
    "+-+-+-+ + +-+ + +-+ +-+-+ + + +-+",
    "| |     | |   | |         | |   |",
    "+ + +-+-+ + + + + +-+-+-+ + +-+ +",
    "|   |   |   |   |   |  a|     D |",
    "+ +-+ + +-+ + +-+-+-+ +-+-+ +-+ +",
    "|   | |   | |     |   |       | |",
    "+-+ + +-+ + +-+-+ + +-+ + +-+ + +",
    "|R| | D | | |R| |   |   | | |b| |",
    "+D+ +-+ + +-+D+ +-+-+-+-+ + +-+ +",
    "|       |                 |     |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  chests: {
    a: { key: true, text: "青く さびた 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "mithril", text: "銀色に 光る よろいが ねむっていた。" },
  },
  encounterRate: 0.1,
  encounters,
  treasureRate: 0.38,
  treasure: [
    { weight: 5,   id: "herb" },
    { weight: 3,   id: "antidote" },
    { weight: 1,   id: "highherb" },
    { weight: 1,   id: "longsword" },
    { weight: 1,   id: "chain" },
    { weight: 1,   id: "kite" },
    { weight: 0.8, id: "magestaff" },
    { weight: 0.6, id: "battleaxe" },
    { weight: 0.4, id: "mithril" },
    { weight: 0.8, id: "knives" },       // 飛び道具
    { weight: 0.5, id: "windpendant" },  // 装飾品
    { weight: 0.4, id: "wakebell" },     // 装飾品（宝箱だけ）
    { weight: 1,   id: "amber" },           // 換金品
    { weight: 0.6, id: "silvercup" },       // 換金品
    { weight: 0.5, id: "runestaff" },       // 宝箱だけ
    { weight: 0.5, id: "bastardsword" },    // 宝箱だけ
    { weight: 0.4, id: "breastplate" },     // 宝箱だけ
    { weight: 0.3, id: "lantern" },         // 特別な 力（宝箱だけ）
  ],
};
