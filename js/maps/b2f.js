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
  startDir: 0,
  wallTint: 0xc8d4ff,          // 青みがかった石
  damageFloor: { dmg: 1, color: 0xb8b8c0, text: "とげの 床だ！ 足に とげが ささる！" },   // P ダメージ床（とげの 床）。dmg：1歩の ダメージ・color：床の 色
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|     L                   D     |",
    "+ +-+ +-+D+-+-+D+D+-+-+D+-+ +-+ +",
    "| |E| |  R  |  R|R  |  R  | |R| |",
    "+ +#+ + + + + + + + + + + + +D+ +",
    "|     |     |   |   |     |    R|",
    "+L+-+-+-+-+-+-+-+-+-+-+-+-+-+-+D+",
    "| |  M|                   |   |S|",
    "+ + + + +-+D+ +H+-+ +D+-+ + + + +",
    "| DR  H |  R| |R  | |R  | |  RD |",
    "+ + + + + + + + + + + + + + + + +",
    "| |   | |c  | |   | |   | |   | |",
    "+ +-+-+ +-+-+ +-+$+ +-+-+ +-+-+ +",
    "| |   | |               | |   | |",
    "+ + + + +-+-+ +L+-+ +-+-+ + + + +",
    "| DR  | |  RD | |>| |  d| |  RD |",
    "+ +-+-+ + + + + +D+ + + + +-+-+ +",
    "| DR  | |   | |  @| DR  | |  RD |",
    "+ + + + +-+-+ +-+-+ +-+-+ + + + +",
    "| |   | |               | |   | |",
    "+ +-+-+ +-+#+ +v+-+ +-+-+ +-+-+ +",
    "| |   | |  R| |R  | |   | |   | |",
    "+ + + + + + + + + + + + + + + + +",
    "| DR  | |a  | |   | |R  | |  RD |",
    "+ + + + +-+-+-+-+v+-+D+-+ + + + +",
    "| |   |                   |   | |",
    "+D+-+-+-+-+-+-+-+-+-+-+-+-+-+-+D+",
    "|     |     |   |   |     |    R|",
    "+ +D+ + + + + + + + + + + + +#+ +",
    "| |R| |  R  |  R|   |  R  | |b| |",
    "+ +-+ +-+D+-+-+D+D+-+-+D+-+ +-+ +",
    "|    RD                   D     |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  // ===== アトリビュートエリア（書き方は 1階の ファイル） =====
  // 壁の スイッチ：(8,10) の 南の 壁の レバー → 格子戸 3つ（(1,13) の 北は エレベーターの 前）
  switches: [
    { x: 8, y: 10, dir: "S", opens: [{ x: 14, y: 1, dir: "N" }, { x: 5, y: 5, dir: "N" }, { x: 1, y: 13, dir: "N" }],
      text: "レバーを おろした。あちこちで 鉄格子の 開く 音が した。" },
  ],
  messages: [
    { x: 2, y: 12, text: "床に 文字が 書かれている。\n「エレベーターの 前の 鉄格子は、\nこの階のレバーで 開く\nいきづまったとおもったら\n壁もくまなく探してみろ」\n\nどこかから、かすかに風を感じる" },
  ],

  // 片方からだけ 通れる 壁が 要るときは ここに 書く：(x, y) の マスの dir（N 北・E 東・S 南・W 西）側の 壁。
  //   oneWay: true で その マスからだけ 通れる（地図は ふつうの 壁 - | の まま）。通ると オートマップに 灰色の 線
  //   例：{ x: 3, y: 7, dir: "S", oneWay: true },
  secretWalls: [
  ],
  chests: {
    a: { key: true, keyName: "青くさびた鍵", text: "青く さびた 鍵を 見つけた！\n上り階段の 部屋の 扉が 開くように なった。" },
    b: { item: "mithril", text: "銀色に 光る よろいが ねむっていた。" },
    c: { item: "wakebell" },
    d: { item: "longsword" },
  },
  encounterRate: 0.03,
  encounters,
  treasureRate: 0.38,
  treasureItem: 0.5,          // 中身が 品に なる 確率（のこりは ゴールド）
  treasureGold: [40, 150],     // ゴールドの ときの 金額
  treasure: [
    { weight: 5,   id: "herb" },
    { weight: 3,   id: "antidote" },
    { weight: 1,   id: "highherb" },
    { weight: 1,   id: "shortsword" },
    { weight: 0.8, id: "rapier" },
    { weight: 0.8, id: "handaxe" },
    { weight: 1,   id: "longsword" },
    { weight: 0.8, id: "knives" },          // 飛び道具
    { weight: 0.6, id: "shortbow" },        // 飛び道具
    { weight: 0.8, id: "magestaff" },       // 宝箱だけ
    { weight: 0.4, id: "runestaff" },       // 宝箱だけ
    { weight: 1,   id: "leather" },
    { weight: 0.6, id: "travelgarb" },
    { weight: 0.8, id: "magerobe" },
    { weight: 1,   id: "chain" },
    { weight: 1,   id: "buckler" },
    { weight: 0.6, id: "kite" },
    { weight: 0.5, id: "windpendant" },     // 装飾品
    { weight: 0.4, id: "wakebell" },        // 装飾品（宝箱だけ）
    { weight: 1,   id: "amber" },           // 換金品
    { weight: 0.6, id: "silvercup" },       // 換金品
    { weight: 0.3, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "warpscroll" },      // 帰り道（どの 階でも 低い 確率で 出る）
  ],
};
