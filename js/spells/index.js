// 呪文の一覧。系統ごとにファイルを分けている。
//
// 項目の意味
//   school  "mage"（魔法使い）/ "priest"（僧侶）
//   level   覚えるレベル
//   mp      消費MP
//   target  "enemyOne" 敵1体 / "enemyGroup" 敵1グループ / "enemyAll" 敵全体
//           "ally" 味方1人 / "allyAll" 味方全員
//   element （攻撃呪文）属性 "fire" 火 / "ice" 氷 / "thunder" 雷 / "holy" 聖。effect で ctx.damage(t, n, this.element) と 渡す
//           モンスターの 弱点なら 1.5倍、効きにくい 属性なら 0.5倍（js/rules.js の ELEMENT_RATE）
//   camp    true ならキャンプ（戦闘以外）でも使える
//   battle  false なら戦闘では使えない（省略で使える）
//   effect  async (ctx, caster, targets) => { ... }
//           ctx には damage / heal / inflict / cure / buffDef / buffStr（力を %で 上げる。150＝1.5倍）/ log がある

import mage from "./mage.js";
import priest from "./priest.js";
import { JOBS } from "../state.js";

export const SPELLS = [...mage, ...priest];

/** そのキャラクターが今使える呪文 */
export function spellsFor(c, { camp = false } = {}) {
  const school = JOBS[c.job].school;
  return SPELLS.filter(s =>
    s.school === school &&
    c.level >= s.level &&
    (camp ? s.camp : s.battle !== false));
}
