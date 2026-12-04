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
  startDir: 2,
  wallTint: 0xbfe8bf,          // 苔むした石
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+",
    "|S  |   D     |     |",
    "+-+ +-+-+ + + + +-+ +",
    "| |   |   | |   |   |",
    "+ +-+ + +-+D+-+-+ +-+",
    "|   |   |   | | D |b|",
    "+-+ +-+-+ + + + +-+ +",
    "|   |     |   | |   |",
    "+ + + + +-+ +-+ + + +",
    "|     |   | |   | | |",
    "+ + +-+-+ + + +-+ + +",
    "| | |   |         | |",
    "+ +-+ + +D+-+-+ +-+ +",
    "|     | |   D |   | |",
    "+ +-+-+ + +-+-+-+ + +",
    "|   D | | | D   |   |",
    "+-+-+ + + + +-+ +-+ +",
    "|     | | |   | |   |",
    "+L+-+ + + +-+ + +D+-+",
    "|>|   |       |   Da|",
    "+-+-+-+-+-+-+-+-+-+-+",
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
  ],
};
