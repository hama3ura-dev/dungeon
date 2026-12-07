// 塔 3階（記号の意味は b1f.js を参照）
import { encounters } from "../monsters/monster3.js";

export default {
  id: "b3f",
  name: "塔 3階",
  boss: {
    name: "村上さん",
    text: "上り階段の 前に、村上さんが 立っている。\n「ここから 先は 通せませんね」",
    intro: "村上さんが しごとの かおに なった！",
    enemies: [{ id: "murakami", count: 1 }, { id: "sorcerer", count: 2 }],
  },
  startDir: 0,
  wallTint: 0xbfe8bf,          // 苔むした石
  damageFloor: { dmg: 2, color: 0x6fbf4a, text: "毒の 沼に 足を とられた！" },   // P ダメージ床（毒の 沼）。dmg：1歩の ダメージ・color：床の 色
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|   |                   |     |>|",
    "+ + + + +-+ +-+-+ + + + + +-+ +L+",
    "| | | |   | |   | |   | | |     |",
    "+ +-+ + + + + + +-+-+-+ + +-+-+-+",
    "|     | | | | |         |   D   |",
    "+ +-+-+ + +-+ +-+-+-+-+ +-+ +-+ +",
    "| | |   |   |   |   |   |R|   | |",
    "+ + + +D+-+ +-+ + + + +-+D+-+ + +",
    "| | | |   | D   | | | | | |   | |",
    "+ + +D+-+ +-+-+-+ +-+ + + +-+-+ +",
    "| | |   | | |  P P P P      |   |",
    "+ + +-+ + + +-+-+-+-+-+-+-+ + +-+",
    "|     | |   |   |           |   |",
    "+-+ + + +-+ + + + + + +-+-+ +-+ +",
    "| |   |   |   |   |     |   |R| |",
    "+ + +-+-+ + + +-+-+ +-+ +-+-+D+ +",
    "|      b|   | |   |   | |     | |",
    "+ +-+-+-+-+-+ + + +-+-+ +D+-+-+ +",
    "| |       D   | |       |   | D |",
    "+ + + + +-+ +-+ +-+-+ + +-+ + +-+",
    "| | | |   | |   |   | |     |   |",
    "+D+-+-+-+ + + +-+ +-+ +-+ + +-+ +",
    "|       |     |     | D |   | | |",
    "+ +-+ + + + +-+-+-+ +-+ + +-+ + +",
    "|a|   |   | |   | | DR|       | |",
    "+-+ + + + + + + + + +-+-+-+-+ + +",
    "|   | | | |   | | |         | | |",
    "+-+ +-+ + +-+-+ + +D+-+-+-+ + + +",
    "|E| |   | |   | | |   D |       |",
    "+ + + +-+-+ +-+ + +-+-+ +-+-+-+ +",
    "|S  |       |     |  Z Z Z Z Z  |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  chests: {
    a: { key: true, text: "苔の ついた 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "holymace", text: "清らかな 光を はなつ メイスが 入っていた。" },
  },
  encounterRate: 0.1,
  encounters,
  treasureRate: 0.4,
  treasure: [
    { weight: 3,   id: "herb" },
    { weight: 3,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 1,   id: "battleaxe" },
    { weight: 1,   id: "magestaff" },
    { weight: 1,   id: "mithril" },
    { weight: 1,   id: "kite" },
    { weight: 0.6, id: "holymace" },
    { weight: 0.6, id: "elvencloak" },
    { weight: 0.8, id: "crossbow" },     // 飛び道具
    { weight: 0.5, id: "wakebell" },     // 装飾品（宝箱だけ）
    { weight: 0.4, id: "thiefgloves" },  // 装飾品（宝箱だけ）
    { weight: 1,   id: "silvercup" },       // 換金品
    { weight: 0.5, id: "runestaff" },       // 宝箱だけ
    { weight: 0.5, id: "morningstar" },     // 宝箱だけ
    { weight: 0.5, id: "longbow" },         // 飛び道具
    { weight: 0.4, id: "assassindagger" },  // 宝箱だけ
    { weight: 0.4, id: "holyrobe" },        // 宝箱だけ
    { weight: 0.4, id: "breastplate" },     // 宝箱だけ
    { weight: 0.4, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "wardcharm" },       // 特別な 力（宝箱だけ）
  ],
};
