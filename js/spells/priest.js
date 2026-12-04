// 僧侶の呪文（回復・補助）
import { rand, mod } from "../util.js";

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
    id: "healwind",
    name: "いやしのかぜ",
    school: "priest", level: 4, mp: 6,
    target: "allyAll", camp: true,
    desc: "味方全員のHPを回復",
    async effect(ctx, caster, targets) {
      for (const t of targets) await ctx.heal(t, rand(4, 8) + Math.max(0, mod(caster.pie)));
    },
  },
];
