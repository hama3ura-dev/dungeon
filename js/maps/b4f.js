// 塔 4階（記号の意味は b1f.js を参照）
import { encounters } from "../monsters/monster4.js";

export default {
  id: "b4f",
  name: "塔 4階",
  boss: {
    name: "しゅりろ",
    text: "上り階段の 前で、しゅりろが 端末を たたいている。\n「藍の ところへは 行かせない」",
    intro: "しゅりろが こちらを ふりむいた！",
    enemies: [{ id: "shuriro", count: 1 }, { id: "necromancer", count: 1 }],
  },
  startDir: 0,
  wallTint: 0xffd2a0,          // 赤茶けた岩
  damageFloor: { dmg: 3, color: 0xff7a2a, text: "溶岩で 足が 焼ける！" },   // P ダメージ床（溶岩）。dmg：1歩の ダメージ・color：床の 色
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|           |     |           | |",
    "+D+-+-+D+-+ + + +-+ +-+-+ +-+ + +",
    "|R|     |   | | |   |     |     |",
    "+-+ +-+-+ +-+-+ + + +-+-+ +-+-+-+",
    "| |   |         | | DR|       |>|",
    "+ +-+ +-+-+-+-+ + +-+-+ +-+-+ +L+",
    "|   | |     |   | | |   | |   | |",
    "+-+ + + +-+ +-+-+ + +-+ + + +-+ +",
    "|   |   | |       | |   |     D |",
    "+ +-+ +-+ +-+ +-+-+ + +-+-+-+-+ +",
    "| | D |a|     |     |       |   |",
    "+ + +-+ + +-+-+ +-+ + +-+-+ + +-+",
    "|   |   |     | |RD | |   | |   |",
    "+D+-+ +-+-+-+ +D+-+-+-+ + + +-+-+",
    "| |         |   |  Z Z Z|   |   |",
    "+ +-+-+-+-+ + + + + + + +-+-+-+ +",
    "|   |   |     | D |Z Z ZD       |",
    "+-+ + + + +-+ +-+ +-+-+-+-+-+ +-+",
    "| D |   |   |   |  P P P P P    |",
    "+ +-+ + +-+ +-+ +-+ + +-+-+-+-+ +",
    "|     | | |       | |     |     |",
    "+-+-+ + + + +-+-+ + +-+-+D+ + + +",
    "|     | |     D | |   | | | |   |",
    "+ +-+-+ +-+-+-+ + +-+ + +-+ + +-+",
    "|   |         |   |b|     |     |",
    "+ +-+ +-+ +-+ +-+ + + +-+-+-+-+ +",
    "| |   |     |   |   |     |   | |",
    "+-+ +-+ +-+ + +-+-+-+-+-+ +-+ + +",
    "|E| |   |   | | D   |   |   | | |",
    "+ + +-+ + +-+ + +-+ + +-+ +D+ + +",
    "|S      |       |         |     |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  chests: {
    a: { key: true, text: "赤茶けた 重い 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "tower", text: "大きな 盾が 立てかけて あった。" },
  },
  encounterRate: 0.1,
  encounters,
  treasureRate: 0.42,
  treasure: [
    { weight: 4,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 1.2, id: "mithril" },
    { weight: 1,   id: "holymace" },
    { weight: 1,   id: "starstaff" },
    { weight: 1,   id: "elvencloak" },
    { weight: 0.6, id: "mithrilsword" },
    { weight: 0.6, id: "tower" },
    { weight: 0.5, id: "platemail" },
    { weight: 0.6, id: "elvenbow" },     // 飛び道具（宝箱だけ）
    { weight: 0.5, id: "thiefgloves" },  // 装飾品（宝箱だけ）
    { weight: 0.3, id: "dragonscale" },  // 装飾品（宝箱だけ）
    { weight: 1,   id: "silvercup" },       // 換金品
    { weight: 0.5, id: "goldcrown" },       // 換金品
    { weight: 0.5, id: "sagestaff" },       // 宝箱だけ
    { weight: 0.5, id: "icesword" },        // 宝箱だけ
    { weight: 0.4, id: "thunderspear" },    // 宝箱だけ
    { weight: 0.4, id: "assassindagger" },  // 宝箱だけ
    { weight: 0.4, id: "shadowgarb" },      // 宝箱だけ
    { weight: 0.4, id: "holyrobe" },        // 宝箱だけ
    { weight: 0.4, id: "mithrilshield" },   // 宝箱だけ
    { weight: 0.3, id: "thunderstaff" },    // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "regenmail" },       // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "mirrorshield" },    // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "wardcharm" },       // 特別な 力（宝箱だけ）
  ],
};
