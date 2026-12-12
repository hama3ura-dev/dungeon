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
  startDir: 0,
  wallTint: 0xd4b8ff,          // 紫の結晶が混じった壁
  damageFloor: { dmg: 4, color: 0xc070ff, text: "あやしい 魔力の 床が 体を 焼く！" },   // P ダメージ床（魔力の 床）。dmg：1歩の ダメージ・color：床の 色
  layout: [
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
    "|aD  M         RD              R|",
    "+-+-+D+-+-+-+-+-+-+-+-+-+-+-+-+D+",
    "| #E|R| DR| DR| DR| DR| DR| DR| |",
    "+ +-+ + +-+ +-+ +-+ +-+ +-+ + + +",
    "| |P P|                     |c| |",
    "+ + + + +-+-+-+-+-+-+-+$+-+ +-+ +",
    "| |P P| |R             R|R| DR| |",
    "+ + + + + +-+-+-+-+-+-+-+ + + + +",
    "| |P P| | |R   R   R   R| | | | |",
    "+ + + + + + +-+-+D+-+-+ + + +-+ +",
    "| |P P| | | |P P R P P| | | DR| |",
    "+ + + + + + + +-+-+-+ + + + + + +",
    "| |P P| | | |P|  G  |P| | | | |R|",
    "+ +H+-+ + + + + + + + + + + +-+D+",
    "| |P P| | |R|P|     |P|R|R| DR| |",
    "+ + + + + + + + + + + + + + + + +",
    "| |P P| | | |P|  R  |P| | | | | |",
    "+ + + + + + + +-+L+-+ + + + +-+ +",
    "| |P P| | | |P|P M P P| | | DR| |",
    "+ + + + + + +-+-+-+-+-+ + + + + +",
    "| |P P| D |R     R     R| | | | |",
    "+ + + + + +-+#+-+-+-+-+-+ + +-+ +",
    "| |P b| |R               R| DR| |",
    "+ +-+-+ +-+-+-+-+-+-+-+-+-+ + + +",
    "| |                        S| |R|",
    "+ +D+-+D+-+D+-+D+-+D+-+D+-+m+-+D+",
    "| |R  |R  |   |R  |R  |R  | DR  |",
    "+ +-+-+-+-+^+-+-+-+-+-+-+-+ + + +",
    "| |  R|  R|  R|  R|  R|  R| |   |",
    "+ +-+D+-+D+-+D+-+D+-+D+-+D+ +-+-+",
    "|                               |",
    "+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+",
  ],
  // ===== アトリビュートエリア（書き方は 1階の ファイル） =====
  // 壁の スイッチ：(11,12) の 北の 壁の レバー → 格子戸 2つ（(0,14) の 東は エレベーターの 前）
  switches: [
    { x: 11, y: 12, dir: "N", opens: [{ x: 6, y: 4, dir: "N" }, { x: 0, y: 14, dir: "E" }],
      text: "レバーを おろした。サーバーの 轟音に まじって 鉄格子の 開く 音が した。" },
  ],
  messages: [
    { x: 13, y: 3, dir: "S", text: "５階は サーバールームに なっていた。\n轟音と ともに 各部屋の サーバーが 熱を 出している。" },
    { x: 2, y: 15, text: "「廃棄サーバールーム」\n「灼熱のためこの部屋と奥の部屋は立ち入り禁止」" },
    { x: 8, y: 6, text: "「この先、藍の部屋。立ち入り禁止」" },          // 藍の 部屋の 鍵の 扉の 前
  ],
  chests: {
    a: { key: true, keyName: "むらさきの結晶の鍵", text: "むらさきの 結晶で できた 鍵を 見つけた！\n藍の 部屋の 扉が 開くように なった。" },
    b: { item: "dragonmail", text: "竜の うろこで できた よろいが 入っていた。" },
    c: { item: "tower" },
  },
  encounterRate: 0.03,
  encounters,
  treasureRate: 0.45,
  treasureItem: 0.5,          // 中身が 品に なる 確率（のこりは ゴールド）
  treasureGold: [400, 1000],     // ゴールドの ときの 金額
  treasure: [
    { weight: 4,   id: "highherb" },
    { weight: 2,   id: "antidote" },
    { weight: 0.8, id: "mithrilsword" },    // 宝箱だけ
    { weight: 0.6, id: "starstaff" },       // 宝箱だけ
    { weight: 0.5, id: "sagestaff" },       // 宝箱だけ
    { weight: 0.5, id: "icesword" },        // 宝箱だけ
    { weight: 0.5, id: "thunderspear" },    // 宝箱だけ
    { weight: 0.7, id: "flamesword" },      // 宝箱だけ
    { weight: 0.4, id: "lightsword" },      // 宝箱だけ
    { weight: 0.4, id: "greataxe" },        // 宝箱だけ
    { weight: 0.6, id: "elvenbow" },        // 飛び道具（宝箱だけ）
    { weight: 0.4, id: "phoenixbow" },      // 飛び道具（宝箱だけ）
    { weight: 0.6, id: "mithril" },         // 宝箱だけ
    { weight: 1,   id: "platemail" },       // 宝箱だけ
    { weight: 0.4, id: "dragonmail" },      // 宝箱だけ
    { weight: 0.6, id: "tower" },           // 宝箱だけ
    { weight: 0.6, id: "mithrilshield" },   // 宝箱だけ
    { weight: 0.4, id: "dragonshield" },    // 宝箱だけ
    { weight: 0.5, id: "dragonscale" },     // 装飾品（宝箱だけ）
    { weight: 0.3, id: "protectring" },     // 装飾品
    { weight: 0.3, id: "hitbangle" },       // 装飾品
    { weight: 0.3, id: "poisoncharm" },     // 装飾品
    { weight: 0.3, id: "windpendant" },     // 装飾品
    { weight: 0.3, id: "wakebell" },        // 装飾品（宝箱だけ）
    { weight: 0.3, id: "thiefgloves" },     // 装飾品（宝箱だけ）
    { weight: 0.3, id: "lantern" },         // 特別な 力（宝箱だけ）
    { weight: 1,   id: "goldcrown" },       // 換金品
    { weight: 0.4, id: "thunderstaff" },    // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "regenmail" },       // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "mirrorshield" },    // 特別な 力（宝箱だけ）
    { weight: 0.4, id: "wardcharm" },       // 特別な 力（宝箱だけ）
    { weight: 0.3, id: "warpscroll" },      // 帰り道（どの 階でも 低い 確率で 出る）
  ],
};
