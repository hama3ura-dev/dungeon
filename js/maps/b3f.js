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
    "+ +#+ +D+-+D+-+-+D+L+-+ + +L+-+D+",
    "| |E| |   |R|   |R|R j| | |M @  |",
    "+ +-+ + + + + + +-+-+-+ + +-+-+-+",
    "|R    | | |i| |         | # D   |",
    "+ +-+-+ + +-+ +-+-+-+-+ +-+ +-+ +",
    "| |h|   |   |   |       < | DR| |",
    "+ + + +D+-+ +-+ + +D+D+D+ +D+ + +",
    "| | | |   | D   | |c|R|R|R|R|g| |",
    "+ + +D+-+ +-+-+-+v+-+-+-+D+-+-+ +",
    "| |R|   | | |f M P P P      |   |",
    "+ +D+-+ + + +-+-+-+-+-+-+-+ + +-+",
    "|     | |   D   |           |   |",
    "+-+ + + +-+ + + +^+ +-+-+-+ +-+ +",
    "|R| | |   | | | >S|     |   |R| |",
    "+D+ +-+-+ + +D+-+v+ +-+ +-+-+D+ +",
    "|     Db|   |R|   | DR| |     | |",
    "+-+-+-+-+-+D+ + + +-+-+ +D+-+-+ +",
    "|d|       | |e| |       |   | D |",
    "+ +D+D+ +-+ +-+ +-+-+ + +-+ + +-+",
    "|R|R|R|   | |   |   | |   | |   |",
    "+D+-+-+-+ + + +-+ +-+ +-+ + +-+ +",
    "|       | | D |     | D |   |R| |",
    "+D+-+ + + + +D+-+-+ +-+ + +-+D+ +",
    "|R|   |   | |   |R| DR|       | |",
    "+-+ + + + + +-+ +D+ +-+-+-+-+ + +",
    "|   | | | D DR| | |         | | |",
    "+$+ +-+ + +-+-+ + +D+-+-+-+ + + +",
    "|R| |   | | DR| | |   D |RD     |",
    "+D+ + +-+-+ +-+ + +-+-+ +-+-+-+ +",
    "|   |       |RD   |a M Z Z Z Z  |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  // ===== アトリビュートエリア（書き方は 1階の ファイル） =====
  // 壁の スイッチ：(0,2) の 南の 壁の レバー → 格子戸 2つ（(1,14) の 北は エレベーターの 前）
  switches: [
    { x: 0, y: 2, dir: "S", opens: [{ x: 12, y: 13, dir: "E" }, { x: 1, y: 14, dir: "N" }],
      text: "レバーを おろした。遠くで 鉄格子の 開く 音が した。" },
  ],
  messages: [
    { x: 7, y: 10, text: "床に 文字が 書かれている。\n「ぎんのさかずき は 売れば 高値で 買い取って くれる」" },
    { x: 10, y: 0, text: "床に 文字が 書かれている。\n「上の 階に 行くには フロアの 鍵と レバー操作が 必要だ」" },
    { x: 13, y: 14, text: "メイド服姿の 村上さんが じっと 見つめている……", afterBoss: "メイド服姿の 村上さんが 倒れている……" },
  ],
  // 宝箱：d〜j は どれも ぎんのさかずき（同じ 文字に すると 1つ 開けた だけで 全部 空に なるので 分けてある）
  chests: {
    a: { key: true, keyName: "苔のついた鍵", text: "苔の ついた 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "holymace", text: "清らかな 光を はなつ メイスが 入っていた。" },
    c: { item: "warpscroll" },
    d: { item: "silvercup" },
    e: { item: "silvercup" },
    f: { item: "silvercup" },
    g: { item: "silvercup" },
    h: { item: "silvercup" },
    i: { item: "silvercup" },
    j: { item: "silvercup" },
  },
  encounterRate: 0.03,
  encounters,
  treasureRate: 0.4,
  treasureItem: 0.5,          // 中身が 品に なる 確率（のこりは ゴールド）
  treasureGold: [100, 300],     // ゴールドの ときの 金額
  treasure: [
    { weight: 3,   id: "herb" },
    { weight: 3,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 0.6, id: "longsword" },
    { weight: 1,   id: "warhammer" },
    { weight: 0.8, id: "crossbow" },        // 飛び道具
    { weight: 0.6, id: "runestaff" },       // 宝箱だけ
    { weight: 0.8, id: "battleaxe" },       // 宝箱だけ
    { weight: 0.6, id: "bastardsword" },    // 宝箱だけ
    { weight: 0.6, id: "morningstar" },     // 宝箱だけ
    { weight: 0.5, id: "holymace" },        // 宝箱だけ
    { weight: 0.4, id: "assassindagger" },  // 宝箱だけ
    { weight: 0.4, id: "longbow" },         // 飛び道具（宝箱だけ）
    { weight: 0.8, id: "chain" },
    { weight: 1,   id: "scalemail" },
    { weight: 0.6, id: "elvencloak" },      // 宝箱だけ
    { weight: 0.4, id: "holyrobe" },        // 宝箱だけ
    { weight: 0.4, id: "breastplate" },     // 宝箱だけ
    { weight: 1,   id: "kite" },
    { weight: 0.5, id: "wakebell" },        // 装飾品（宝箱だけ）
    { weight: 0.4, id: "thiefgloves" },     // 装飾品（宝箱だけ）
    { weight: 1,   id: "silvercup" },       // 換金品
    { weight: 0.4, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "wardcharm" },       // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "warpscroll" },      // 帰り道（どの 階でも 低い 確率で 出る）
  ],
};
