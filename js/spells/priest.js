// 僧侶の呪文（回復・補助・聖の 攻撃・ちんもく・よみがえり・きかん）
//   desc・short の 使い分けは js/spells/mage.js の 先頭を 見る
import { rand, mod } from "../util.js";
import { RULES } from "../rules.js";

export default [
  {
    id: "heal",
    name: "いやし",
    school: "priest", level: 1, mp: 2,
    target: "ally", camp: true,
    desc: "味方1人のHPを回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, rand(5, 10) + Math.max(0, mod(caster.pie)));
    },
  },
  {
    id: "shield",
    name: "まもりのひかり",
    school: "priest", level: 1, mp: 2,
    target: "allyAll",
    desc: "戦闘中、味方全員の防御+2",
    short: "味方全員の防御+2",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.buffDef(t, 2);
    },
  },
  {
    id: "antidote",
    name: "どくけし",
    school: "priest", level: 2, mp: 2,
    target: "ally", camp: true,
    desc: "味方1人の毒を消す",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.cure(t, "poison");
    },
  },
  {
    id: "holybolt",
    name: "ひかりのつぶて",
    school: "priest", level: 3, mp: 3, element: "holy",
    target: "enemyOne",
    desc: "敵1体に 聖なる 光の つぶを ぶつける（聖）",
    short: "敵1体に聖なる光",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, rand(5, 10) + Math.max(0, mod(caster.pie)), this.element);
    },
  },
  {
    id: "healwind",
    name: "いやしのかぜ",
    school: "priest", level: 4, mp: 6,
    target: "allyAll", camp: true,
    desc: "味方全員のHPを回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, rand(4, 8) + Math.max(0, mod(caster.pie)));
    },
  },
  {
    id: "wake",
    name: "めざめ",
    school: "priest", level: 5, mp: 2,
    target: "ally",
    desc: "眠っている 味方1人を 起こす",
    short: "眠った仲間を起こす",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.cure(t, "sleep");
    },
  },
  {
    id: "greatheal",
    name: "だいいやし",
    school: "priest", level: 6, mp: 5,
    target: "ally", camp: true,
    desc: "味方1人の HPを 大きく 回復",
    short: "味方1人のHPを大回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, rand(20, 30) + Math.max(0, mod(caster.pie)));
    },
  },
  {
    id: "silence",
    name: "ちんもく",
    school: "priest", level: 6, mp: 4,
    target: "enemyGroup",
    desc: "敵1グループの 呪文を 封じる（戦闘が 終わるまで。ブレスなどの 特技は 封じられない）",
    short: "敵1グループに沈黙",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.inflict(t, "silence", RULES.silenceChance(caster, t));
    },
  },
  {
    id: "wall",
    name: "まもりのかべ",
    school: "priest", level: 7, mp: 6,
    target: "allyAll",
    desc: "戦闘中、味方全員の 防御+4",
    short: "味方全員の防御+4",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.buffDef(t, 4);
    },
  },
  {
    id: "revive",
    name: "よみがえり",
    school: "priest", level: 8, mp: 12,
    target: "ally", camp: true, battle: false, targetDead: true,
    desc: "戦闘不能の 仲間を HP1で 生きかえらせる（失敗する ことも ある。キャンプで 使う）",
    short: "仲間を生きかえらす",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.revive(t, RULES.reviveChance(caster));
    },
  },
  {
    id: "holylight",
    name: "せいなるひかり",
    school: "priest", level: 9, mp: 8, element: "holy",
    target: "enemyGroup",
    desc: "敵1グループを 聖なる 光で つつむ（聖）",
    short: "敵1グループに聖光",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, rand(12, 20) + Math.max(0, mod(caster.pie)), this.element);
    },
  },
  {
    id: "healrain",
    name: "いやしのあめ",
    school: "priest", level: 10, mp: 10,
    target: "allyAll", camp: true,
    desc: "味方全員の HPを 大きく 回復",
    short: "味方全員を大回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, rand(15, 25) + Math.max(0, mod(caster.pie)));
    },
  },
  {
    id: "antidotewind",
    name: "どくけしのかぜ",
    school: "priest", level: 11, mp: 5,
    target: "allyAll", camp: true,
    desc: "味方全員の 毒を 消す",
    short: "味方全員の毒を消す",
    async effect(ctx, caster, targets) {
      const poisoned = targets.filter(t => t.status.poison);
      if (!poisoned.length) { await ctx.log("だれも どくに かかっていない。"); return; }
      for (const t of poisoned) await ctx.cure(t, "poison");
    },
  },
  {
    id: "warp",
    name: "きかん",
    school: "priest", level: 11, mp: 8,
    target: "allyAll", camp: true, battle: false, campOnly: true,
    desc: "塔の 1階の 入り口へ 一瞬で もどる（きかんのまきものと 同じ。キャンプで 使う）",
    short: "塔の入り口へもどる",
    async effect(ctx) {
      await ctx.warpEntrance();
    },
  },
  {
    id: "fullheal",
    name: "かんぜんかいふく",
    school: "priest", level: 12, mp: 10,
    target: "ally", camp: true,
    desc: "味方1人の HPを すべて 回復",
    short: "味方1人を全回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, t.maxHp);
    },
  },
  {
    id: "judgment",
    name: "せいなるさばき",
    school: "priest", level: 14, mp: 16, element: "holy",
    target: "enemyAll",
    desc: "敵全体に 天の さばきを くだす（聖）",
    short: "敵全体に聖なる裁き",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, rand(22, 36) + Math.max(0, mod(caster.pie)), this.element);
    },
  },
  {
    id: "prayer",
    name: "めがみのいのり",
    school: "priest", level: 16, mp: 25,
    target: "allyAll", camp: true,
    desc: "味方全員の HPを すべて 回復し、毒も 消す",
    short: "全員全回復・毒消し",
    async effect(ctx, caster, targets) {
      for (const t of targets) {
        await ctx.heal(t, t.maxHp);
        if (t.status.poison) await ctx.cure(t, "poison");
      }
    },
  },
];
