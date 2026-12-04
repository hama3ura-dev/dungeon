// 魔法使いの呪文（攻撃・妨害）
import { rand, mod } from "../util.js";
import { RULES } from "../rules.js";

export default [
  {
    id: "firebolt",
    name: "ほのおのや",
    school: "mage", level: 1, mp: 2,
    target: "enemyOne",
    desc: "敵1体に炎のダメージ",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, rand(4, 9) + Math.max(0, mod(caster.int)));
    },
  },
  {
    id: "sleepmist",
    name: "ねむりのきり",
    school: "mage", level: 1, mp: 3,
    target: "enemyGroup",
    desc: "敵1グループを眠らせる",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.inflict(t, "sleep", RULES.sleepChance(caster, t));
    },
  },
  {
    id: "icestorm",
    name: "こおりのあらし",
    school: "mage", level: 3, mp: 6,
    target: "enemyGroup",
    desc: "敵1グループ全体に冷気のダメージ",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.damage(t, rand(5, 12) + Math.max(0, mod(caster.int)));
    },
  },
];
