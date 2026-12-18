// 塔 4階（記号の意味は b1f.js を参照）
import { encounters } from "../monsters/monster4.js";

export default {
  id: "b4f",
  name: "塔 4階",
  boss: {
    name: "しゅいろ",
    text: "上り階段の 前で、しゅいろが 端末を たたいている。\n「藍の ところへは 行かせない」",
    intro: "しゅいろが こちらを ふりむいた！",
    enemies: [{ id: "shuriro", count: 1 }, { id: "necromancer", count: 1 }],
  },
  startDir: 0,
  wallTint: 0xffd2a0,          // 赤茶けた岩
  damageFloor: { dmg: 3, color: 0xff7a2a, text: "溶岩で 足が 焼ける！" },   // P ダメージ床（溶岩）。dmg：1歩の ダメージ・color：床の 色
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+m+",
    "|               |W   RD     D  S|",
    "+ +-+ +-+-+m+-+ +-+ + +-+-+-+ + +",
    "| |E| |     HR$   |   |     |   |",
    "+ +#+ + + + +-+-+ +-+-+ +-+ +-+ +",
    "|     |     D   |       |     |W|",
    "+ +-+ +-+-+-+-+ +-+-+-+-+ + + +-+",
    "| |W|         | |         | |   |",
    "+ +D+-+-+-+ +-+D+-+-+-+-+-+ +-+ +",
    "| m D     | |  R  DR|    W| |   |",
    "+ + + + + + + + + + + + + + + +-+",
    "| | |     | |     | DR    | |   |",
    "+ + +-+-+-+ +-+-+-+-+-+-+-+ +-+ +",
    "| | |W                      |   |",
    "+ + +-+-+-+-+ +-+-+-+-+-+-+-+ +-+",
    "| | |     D | |W|     D     |   |",
    "+ + + + + + + + + + + +-+-+ + + +",
    "| | |     | | | DR    |   | |   |",
    "+ + +-+-+-+ + + +-+-+-+ +-+L+-+D+",
    "| | |W      | | |    RD |     |R|",
    "+ + +-+-+-+ + + + + + + + + + + +",
    "| | |    W| | | |W    | |  @  | |",
    "+ + + + + + + + +-+-+-+ +-+D+-+ +",
    "| | DR    | | | |       |W| |   |",
    "+ +-+-+-+-+ + + +-+-+-+ + + + + +",
    "|        b| | | |     D | |>|   |",
    "+ +-+-+-+-+ + + +-+-+-+-+ +-+ + +",
    "| |W|W    | | | |     |         |",
    "+ + + + + + + + + + + + + + + + +",
    "| |R|     D | | D     |  P P P  |",
    "+ +D+-+-+-+-+ +-+-+-+-+ + + + + +",
    "|                        P a P  |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  // ===== アトリビュートエリア（書き方は 1階の ファイル） =====
  // 鍵 a は エレベーター側の 区画に ある。階段側で (6,14) の レバーを おろし、別の 階の エレベーターから 来る
  switches: [
    { x: 6, y: 14, dir: "E", opens: [{ x: 1, y: 13, dir: "N" }],
      text: "レバーを おろした。どこかで 鉄格子の 開く 音が した。" },
  ],
  messages: [
    { x: 15, y: 15, dir: "N", text: "壁に 文字が 刻まれている。\n「この階のいたるところに魔法陣がしかけられている」\n「一歩間違えば塔の入口に戻される」" },
    { x: 5, y: 14, dir: "N", text: "壁に 文字が 刻まれている。\n「くまなく歩けば道はひらける」\n近くに かすかな 風を 感じる" },
    // (0,11) と (1,11) の 間の 壁：両側から 読める
    { x: 1, y: 11, dir: "W", text: "壁に 文字が 刻まれている。\n「鍵を 求める 者は 古い 昇降機を使え」" },
    { x: 0, y: 11, dir: "E", text: "壁に 文字が 刻まれている。\n「鍵を 求める 者は 古い 昇降機を使え」" },
  ],
  warps: [
    // この 階の 中で 飛ぶ（maps.xlsx の 矢印）
    { x: 8, y: 15, to: { x: 3, y: 14 } },
    { x: 12, y: 11, to: { x: 4, y: 11 } },
    { x: 4, y: 5, to: { x: 2, y: 8 } },
    { x: 2, y: 2, to: { x: 8, y: 3 } },
    { x: 8, y: 5, to: { x: 10, y: 1 } },
    // 1階の 入口へ 戻される（maps.xlsx の 赤丸）
    ...[[15, 13], [2, 6], [2, 9], [12, 4], [7, 8], [1, 2], [1, 12]].map(([x, y]) =>
      ({ x, y, to: { map: "b1f", x: 0, y: 0 }, text: "足もとの 床が 光った！\n塔の 入口まで 戻されて しまった……" })),
  ],
  chests: {
    a: { key: true, keyName: "赤茶けた重い鍵", text: "赤茶けた 重い 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "tower", text: "大きな 盾が 立てかけて あった。" },
  },
  encounterRate: 0.03,
  encounters,
  treasureRate: 0.42,
  treasureItem: 0.5,          // 中身が 品に なる 確率（のこりは ゴールド）
  treasureGold: [200, 600],     // ゴールドの ときの 金額
  treasure: [
    { weight: 4,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 0.8, id: "holymace" },        // 宝箱だけ
    { weight: 0.6, id: "morningstar" },     // 宝箱だけ
    { weight: 1,   id: "starstaff" },       // 宝箱だけ
    { weight: 0.8, id: "mithrilsword" },    // 宝箱だけ
    { weight: 0.5, id: "sagestaff" },       // 宝箱だけ
    { weight: 0.5, id: "icesword" },        // 宝箱だけ
    { weight: 0.4, id: "thunderspear" },    // 宝箱だけ
    { weight: 0.4, id: "assassindagger" },  // 宝箱だけ
    { weight: 0.6, id: "elvenbow" },        // 飛び道具（宝箱だけ）
    { weight: 0.6, id: "elvencloak" },      // 宝箱だけ
    { weight: 0.6, id: "breastplate" },     // 宝箱だけ
    { weight: 1,   id: "mithril" },         // 宝箱だけ
    { weight: 0.5, id: "holyrobe" },        // 宝箱だけ
    { weight: 0.4, id: "shadowgarb" },      // 宝箱だけ
    { weight: 0.8, id: "tower" },           // 宝箱だけ
    { weight: 0.5, id: "mithrilshield" },   // 宝箱だけ
    { weight: 0.5, id: "thiefgloves" },     // 装飾品（宝箱だけ）
    { weight: 0.3, id: "dragonscale" },     // 装飾品（宝箱だけ）
    { weight: 0.3, id: "protectring" },     // 装飾品
    { weight: 0.3, id: "hitbangle" },       // 装飾品
    { weight: 0.3, id: "poisoncharm" },     // 装飾品
    { weight: 0.3, id: "windpendant" },     // 装飾品
    { weight: 0.3, id: "wakebell" },        // 装飾品（宝箱だけ）
    { weight: 1,   id: "silvercup" },       // 換金品
    { weight: 0.5, id: "goldcrown" },       // 換金品
    { weight: 0.3, id: "thunderstaff" },    // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "regenmail" },       // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "mirrorshield" },    // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "wardcharm" },       // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "warpscroll" },      // 帰り道（どの 階でも 低い 確率で 出る）
  ],
};
