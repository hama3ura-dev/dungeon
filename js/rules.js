// 戦闘ルール（計算式）をここに集める。数字を変えればゲームバランスが変わる。
// 3DダンジョンRPGで定番の考え方をもとにした、このゲーム独自の簡易ルール。

import { rand, mod, clamp, chance } from "./util.js";
import { JOBS } from "./state.js";

export const RULES = {
  /** 物理攻撃の命中率（%） */
  hitChance(att, tgt) {
    return clamp(
      60 + att.level * 3 + mod(att.str) * 3 + (att.hitBonus ?? 0)
        - (tgt.agi - 10) * 2 - tgt.level,
      5, 95);
  },

  /** 物理ダメージ：武器 + 力の補正 − 防御力（最低1） */
  damage(att, tgt) {
    const raw = rand(att.weapon.min, att.weapon.max) + mod(att.str);
    return Math.max(1, raw - totalDef(tgt));
  },

  /** 会心の一撃の確率（%）：運が高いほど、盗賊は特に出やすい */
  critChance(att) {
    return clamp(2 + Math.floor(att.luk / 4) + (att.job === "thief" ? 5 : 0), 1, 30);
  },

  /** 1ターンの攻撃回数：戦士はレベル4ごとに1回増える */
  attacks(att) {
    if (att.isEnemy) return att.attacks ?? 1;
    return att.job === "fighter" ? 1 + Math.floor(att.level / 4) : 1;
  },

  /** 行動順：素早さ + 乱数。大きい順に動く */
  initiative(c) {
    return c.agi + rand(0, 9);
  },

  /** 逃走成功率（%）：味方と敵の平均素早さの差で決まる */
  fleeChance(party, enemies) {
    const avg = list => list.reduce((s, c) => s + c.agi, 0) / Math.max(1, list.length);
    return clamp(50 + Math.round((avg(party) - avg(enemies)) * 4), 10, 90);
  },

  /** 眠りの呪文がかかる確率（%） */
  sleepChance(caster, tgt) {
    return clamp(70 + mod(caster.int) * 5 - tgt.level * 6 - (tgt.sleepResist ?? 0), 0, 95);
  },

  /** 戦闘開始時の不意打ち："party"=味方の先制 / "enemy"=敵の不意打ち / null */
  surprise(party, enemies) {
    const r = Math.random() * 100;
    const luk = party.reduce((s, c) => s + c.luk, 0) / party.length;
    if (r < 6 + luk / 4) return "party";
    if (r > 92) return "enemy";
    return null;
  },

  /** 毎ターン終わりに眠りから覚める確率（%） */
  wakeChance: 35,

  /* ---------- 宝箱の わな（floor は 階の 数 1〜5） ---------- */
  /** 宝箱に わなが かかっている確率（%）：上の階ほど 高い */
  trapChance(floor) {
    return clamp(30 + floor * 8, 0, 90);
  },
  /** わなを しらべて 正しく わかる確率（%）：盗賊は 得意 */
  trapInspectChance(c, floor) {
    return c.job === "thief"
      ? clamp(65 + c.level * 4 + (c.agi - 10) * 3 - floor * 3, 10, 95)
      : clamp(20 + c.level * 2 - floor * 3, 5, 50);
  },
  /** わなを はずせる確率（%）：失敗すると わなが 作動する */
  trapDisarmChance(c, floor) {
    return c.job === "thief"
      ? clamp(55 + c.level * 5 + (c.agi - 10) * 3 - floor * 5, 5, 95)
      : clamp(10 + c.level * 2 - floor * 3, 2, 40);
  },

  /** 盗賊が 未鑑定品を 鑑定できる確率（%）。値段の 高い品ほど むずかしい */
  appraiseChance(c, price) {
    return clamp(45 + c.level * 5 + (c.int - 10) * 2 + (c.agi - 10) * 2 - Math.floor(price / 100), 10, 95);
  },
};

/** 防御力（ぼうぎょの呪文などの上乗せ込み） */
export function totalDef(c) {
  return (c.def ?? 0) + (c.defBonus ?? 0);
}

/** 次のレベルに必要な累計経験値 */
export const expNeeded = level => 50 * level * (level + 1);

/** レベルアップ処理。上がった値を返す */
export function levelUp(c) {
  const job = JOBS[c.job];
  c.level++;
  const hp = Math.max(1, rand(1, job.hpDie) + mod(c.vit));
  c.maxHp += hp;
  c.hp += hp;
  let mp = 0;
  if (job.mpDie) {
    const castStat = job.school === "mage" ? c.int : c.pie;
    mp = rand(1, job.mpDie) + Math.max(0, mod(castStat));
    c.maxMp += mp;
    c.mp += mp;
  }
  // 能力値がランダムに1つ上がることがある
  let stat = null;
  if (chance(60)) {
    stat = ["str", "int", "pie", "vit", "agi", "luk"][rand(0, 5)];
    c[stat]++;
  }
  return { hp, mp, stat };
}

export const STAT_NAME = { str: "力", int: "知恵", pie: "信仰心", vit: "体力", agi: "素早さ", luk: "運" };
