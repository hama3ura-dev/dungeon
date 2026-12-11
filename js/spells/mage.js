// 魔法使いの呪文（攻撃・妨害・味方の 力を 上げる・かえりみち）
//   desc  … ステータス画面の じゅもん一覧に 出す 説明（長くて よい）
//   short … 戦闘・キャンプの 呪文ボタンに 出す 短い 説明（スマホで 1行に 入る 長さ。無ければ desc）
import { rand, mod } from "../util.js";
import { RULES } from "../rules.js";
import { spellRate } from "../inventory.js";

/** 攻撃呪文の ダメージ：呪文の 幅 ＋ 知恵の ボーナス、それに 杖の 倍率（js/items/index.js の spellRate）を かけて 切り捨て */
const power = (caster, base) => Math.floor((base + Math.max(0, mod(caster.int))) * spellRate(caster));

export default [
  {
    id: "firebolt",
    name: "ほのおのや",
    school: "mage", level: 1, mp: 2, element: "fire",
    target: "enemyOne",
    desc: "敵1体に炎のダメージ",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(4, 9)), this.element);
    },
  },
  {
    id: "sleepmist",
    name: "ねむりのきり",
    school: "mage", level: 1, mp: 3,
    target: "enemyGroup",
    desc: "敵1グループを眠らせる",
    short: "敵1グループを眠りに",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.inflict(t, "sleep", RULES.sleepChance(caster, t));
    },
  },
  {
    id: "starlight",
    name: "ほしあかり",
    school: "mage", level: 2, mp: 3,
    target: "allyAll", camp: true, battle: false, campOnly: true,
    desc: "星の あかりで 3Dの 景色が 先まで 見える（ほしあかりのランタンと 同じ。街に もどるまで 続く。キャンプで 使う）",
    short: "景色が先まで見える",
    async effect(ctx) {
      await ctx.starlight();
    },
  },
  {
    id: "icestorm",
    name: "こおりのあらし",
    school: "mage", level: 3, mp: 6, element: "ice",
    target: "enemyGroup",
    desc: "敵1グループ全体に冷気のダメージ",
    short: "敵1グループに冷気",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(5, 12)), this.element);
    },
  },
  {
    id: "might",
    name: "ちからのまじない",
    school: "mage", level: 4, mp: 3,
    target: "ally",
    desc: "戦闘中、味方1人の 力を 1.5倍に する（力の 強い 人ほど よく 効く。重ねがけ できない）",
    short: "味方1人の力を1.5倍",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.buffStr(t, 150);
    },
  },
  {
    id: "thunder",
    name: "いなずま",
    school: "mage", level: 5, mp: 5, element: "thunder",
    target: "enemyOne",
    desc: "敵1体に 雷を 落とす（雷）",
    short: "敵1体に雷",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(14, 22)), this.element);
    },
  },
  {
    id: "poisonmist",
    name: "どくのきり",
    school: "mage", level: 6, mp: 5,
    target: "enemyGroup",
    desc: "敵1グループを 毒に する（ターンの 終わりに 最大HPの 1/8 へる。毒で 倒れる ことも ある）",
    short: "敵1グループを毒に",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.inflict(t, "poison", RULES.poisonChance(caster, t));
    },
  },
  {
    id: "flamevortex",
    name: "ほのおのうず",
    school: "mage", level: 7, mp: 9, element: "fire",
    target: "enemyGroup",
    desc: "敵1グループを 炎の うずで つつむ（火）",
    short: "敵1グループに炎",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(14, 24)), this.element);
    },
  },
  {
    id: "return",
    name: "かえりみち",
    school: "mage", level: 8, mp: 10,
    target: "allyAll", camp: true, battle: false, campOnly: true,
    desc: "迷宮から 街へ 一瞬で もどる（キャンプで 使う）",
    short: "街へ一瞬でもどる",
    async effect(ctx, caster, targets) {
      await ctx.returnTown();
    },
  },
  {
    id: "deepsleep",
    name: "ふかいねむり",
    school: "mage", level: 9, mp: 8,
    target: "enemyAll",
    desc: "敵全体を 深い 眠りに さそう",
    short: "敵全体を眠らせる",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.inflict(t, "sleep", RULES.sleepChance(caster, t));
    },
  },
  {
    id: "blast",
    name: "ばくえん",
    school: "mage", level: 10, mp: 12, element: "fire",
    target: "enemyAll",
    desc: "敵全体を 爆発の 炎で 焼きつくす（火）",
    short: "敵全体に炎",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(12, 22)), this.element);
    },
  },
  {
    id: "icelance",
    name: "こおりのやり",
    school: "mage", level: 11, mp: 9, element: "ice",
    target: "enemyOne",
    desc: "敵1体を 大きな 氷の やりで つらぬく（氷）",
    short: "敵1体に氷のやり",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(30, 45)), this.element);
    },
  },
  {
    id: "greatmight",
    name: "だいちからのまじない",
    school: "mage", level: 12, mp: 8,
    target: "ally",
    desc: "戦闘中、味方1人の 力を 1.8倍に する（重ねがけ できない。1.5倍より 強いので 上書き できる）",
    short: "味方1人の力を1.8倍",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.buffStr(t, 180);
    },
  },
  {
    id: "thunderstorm",
    name: "いかずちのあらし",
    school: "mage", level: 13, mp: 15, element: "thunder",
    target: "enemyGroup",
    desc: "敵1グループに 雷の 雨を ふらせる（雷）",
    short: "敵1グループに雷雨",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(28, 42)), this.element);
    },
  },
  {
    id: "starfall",
    name: "ほしふらし",
    school: "mage", level: 15, mp: 22,
    target: "enemyAll",
    desc: "空から 星を ふらせ、敵全体を うつ（属性なし。どの 敵にも ふつうに 効く）",
    short: "敵全体に星を降らす",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, power(caster, rand(30, 48)));
    },
  },
];
