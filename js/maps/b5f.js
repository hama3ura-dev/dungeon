// 塔 5階（最上階。記号の意味は b1f.js を参照）
// 'G' の部屋に、暴走した 藍が いる
import { encounters } from "../monsters/monster5.js";

export default {
  id: "b5f",
  name: "塔 5階（最上階）",
  boss: {
    name: "藍",
    text: "部屋の 奥で、藍が ものすごい いきおいで ノートを 投稿しつづけている……\nもう だれの 声も 届いていないようだ。",
    intro: "藍の 目が 赤く 光った！",
    enemies: [{ id: "ai", count: 1 }, { id: "reddragon", count: 1 }],
  },
  startDir: 2,
  wallTint: 0xd4b8ff,          // 紫の結晶が混じった壁
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|S|b        |GL |     |       |a|",
    "+ +-+ +-+-+ +-+ + + +-+ +-+-+ + +",
    "|   |   |     |   | D   | |   | |",
    "+ + +-+-+ +-+-+-+-+-+-+-+ + +-+ +",
    "| | |   |           |     |     |",
    "+ +-+ + +-+-+-+ +-+ + + +-+-+-+ +",
    "| D           | |     | |     | |",
    "+ +-+-+-+ +-+-+ +-+-+-+-+ +-+ + +",
    "| D   | |     |     D   | |   | |",
    "+-+ +-+ + + +-+ +-+ +-+ +D+ + + +",
    "| | |     |     |   |     |   | |",
    "+ + + + +-+-+-+ + + + + +-+ + + +",
    "|   | |       |   | |       | | |",
    "+ +-+ + +-+-+ +-+D+-+ + + + +-+ +",
    "| |   |   | |   |R| D D   | |   |",
    "+ +-+ + + + +-+ +-+ +-+-+-+ + +-+",
    "|   |   D   D |     | |     |   |",
    "+-+ +-+-+-+-+-+-+-+-+ + +-+-+-+ +",
    "|   |     |     |   |           |",
    "+ +-+ +-+ + +-+ + +-+ +-+-+-+-+-+",
    "|         | |   |     |         |",
    "+-+-+-+ + + + +-+ +-+-+ +-+-+ + +",
    "|     | |   | |     |     D | | |",
    "+ +-+ + + + + +-+-+-+-+D+ + +-+-+",
    "| | |   |   | |   |   |R|   |   |",
    "+-+ +-+ + + + + + + + +-+ +-+D+ +",
    "|     | | | |   |           | | |",
    "+ +-+-+ +-+ +-+-+-+-+ +-+-+ + + +",
    "| D     | | |   DR|   |   |   | |",
    "+-+-+-+ + + + + +-+ + +D+ +-+-+ +",
    "|         | | |     | | |       |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  chests: {
    a: { key: true, text: "むらさきの 結晶で できた 鍵を 見つけた！\n藍の 部屋の 扉が 開くように なった。" },
    b: { item: "dragonmail", text: "竜の うろこで できた よろいが 入っていた。" },
  },
  encounterRate: 0.1,
  encounters,
  treasureRate: 0.45,
  treasure: [
    { weight: 4,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 1,   id: "mithrilsword" },
    { weight: 1,   id: "starstaff" },
    { weight: 1,   id: "tower" },
    { weight: 1,   id: "platemail" },
    { weight: 1,   id: "elvencloak" },
    { weight: 0.7, id: "flamesword" },     // 元は6階の宝箱だけで出ていた
    { weight: 0.6, id: "dragonmail" },
    { weight: 0.8, id: "elvenbow" },     // 飛び道具（宝箱だけ）
    { weight: 0.5, id: "dragonscale" },  // 装飾品（宝箱だけ）
    { weight: 1,   id: "goldcrown" },       // 換金品
    { weight: 0.5, id: "sagestaff" },       // 宝箱だけ
    { weight: 0.5, id: "thunderspear" },    // 宝箱だけ
    { weight: 0.4, id: "phoenixbow" },      // 飛び道具
    { weight: 0.4, id: "lightsword" },      // 宝箱だけ
    { weight: 0.4, id: "greataxe" },        // 宝箱だけ
    { weight: 0.4, id: "dragonshield" },    // 宝箱だけ
    { weight: 0.4, id: "thunderstaff" },    // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "regenmail" },       // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "mirrorshield" },    // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "wardcharm" },       // 特別な 力（宝箱だけ）
  ],
};
