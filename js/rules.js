// 戦闘ルール（計算式）をここに集める。数字を変えればゲームバランスが変わる。
// 3DダンジョンRPGで定番の考え方をもとにした、このゲーム独自の簡易ルール。

import { rand, mod, clamp, chance } from "./util.js";
import { JOBS } from "./state.js";

const FLEE_THIEF = 20;   // 盗賊が いると 逃げやすく なる（%）
const FLEE_RETRY = 15;   // 逃げるのに 失敗する たびに 次が 逃げやすく なる（%）
const ATTACK_EVERY = { fighter: 5, thief: 10, priest: 12 };   // 何レベルごとに 攻撃回数が 1回 増えるか（書いて いない 職業は ずっと 1回）

export const RULES = {
  /** 物理攻撃の命中率（%） */
  hitChance(att, tgt) {
    return clamp(
      60 + att.level * 3 + mod(battleStr(att)) * 3 + (att.hitBonus ?? 0)
        - (tgt.agi - 10) * 2 - tgt.level,
      5, 95);
  },

  /** 物理ダメージ：武器 + 力の補正 − 防御力（最低1） */
  damage(att, tgt) {
    const raw = rand(att.weapon.min, att.weapon.max) + mod(battleStr(att));
    return Math.max(1, raw - totalDef(tgt));
  },

  /** 会心の一撃の確率（%）：運が高いほど、盗賊は特に出やすい。装飾品の 会心+ も 足す */
  critChance(att) {
    return clamp(2 + Math.floor(att.luk / 4) + (att.job === "thief" ? 5 : 0) + (att.critBonus ?? 0), 1, 40);
  },

  /**
   * 1ターンの攻撃回数：レベルが 上がると 増える（飛び道具でも 同じ）
   *   戦士 5レベルごと（Lv5 で 2回）・盗賊 10レベルごと（Lv10 で 2回）・僧侶 12レベルごと（Lv12 で 2回）・魔法使い 1回
   *   2026-12-14 に 戦士を 4ごと → 5ごと にし、盗賊・僧侶も 増える ように した（戦士の 強い 武器も 上げた）
   */
  attacks(att) {
    if (att.isEnemy) return att.attacks ?? 1;
    const every = ATTACK_EVERY[att.job];
    return every ? 1 + Math.floor(att.level / every) : 1;
  },

  /** 行動順：素早さ + 乱数。大きい順に動く */
  initiative(c) {
    return c.agi + rand(0, 9);
  },

  /**
   * 逃走成功率（%）
   *   もと：味方と 敵の 平均素早さの 差で 決まる（10〜90%）
   *   ＋ 盗賊が いる（生きていて 眠っていない）：+FLEE_THIEF
   *   ＋ この 戦闘で 失敗した 回数 × FLEE_RETRY
   *   ＋ 装飾品の にげる+（眠っていない 仲間で 一番 大きい 値。かぜのペンダント など）
   *   さいごに 最大 95%
   */
  fleeChance(party, enemies, fails = 0) {
    const avg = list => list.reduce((s, c) => s + c.agi, 0) / Math.max(1, list.length);
    const base = clamp(50 + Math.round((avg(party) - avg(enemies)) * 4), 10, 90);
    const thief = party.some(c => c.job === "thief" && !c.status?.sleep) ? FLEE_THIEF : 0;
    const gear = Math.max(0, ...party.filter(c => !c.status?.sleep).map(c => c.fleeBonus ?? 0));
    return clamp(base + thief + fails * FLEE_RETRY + gear, 10, 95);
  },

  /** 眠りの呪文がかかる確率（%） */
  sleepChance(caster, tgt) {
    return clamp(70 + mod(caster.int) * 5 - tgt.level * 6 - (tgt.sleepResist ?? 0), 0, 95);
  },

  /** ちんもく（僧侶 Lv6）が 敵に かかる 確率（%）。信仰心が 高いほど、敵の レベルが 低いほど かかりやすい */
  silenceChance(caster, tgt) {
    return clamp(70 + mod(caster.pie) * 5 - tgt.level * 3 - (tgt.silenceResist ?? 0), 0, 95);
  },

  /** 戦闘開始時の不意打ち："party"=味方の先制 / "enemy"=敵の不意打ち / null */
  surprise(party, enemies) {
    const r = Math.random() * 100;
    const luk = party.reduce((s, c) => s + c.luk, 0) / party.length;
    if (r < 6 + luk / 4) return "party";
    if (r > 92) return "enemy";
    return null;
  },

  /** 毒の 呪文が 敵に かかる 確率（%）。毒が 効かない 敵は poisonResist 100 */
  poisonChance(caster, tgt) {
    return clamp(75 + mod(caster.int) * 5 - tgt.level * 3 - (tgt.poisonResist ?? 0), 0, 95);
  },

  /** 毒の ダメージ（ターンの 終わり）：味方は 最大HPの 1/10、敵は 1/8（最低 1）。敵は 毒で 倒れる こともある */
  poisonDamage(c) {
    return Math.max(1, Math.floor(c.maxHp / (c.isEnemy ? 8 : 10)));
  },

  /** よみがえり（僧侶 Lv8）が 成功する 確率（%）：50 ＋ 信仰心 × 2（最大 90） */
  reviveChance(caster) {
    return clamp(50 + caster.pie * 2, 0, 90);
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
  /** わなを はずせる確率（%）：失敗すると わなが 作動する。
   *  trap を 渡すと その わなの 難しさ（trap.disarm：やさしいと ＋、むずかしいと −）が 足され、
   *  known（しらべて 種類が わかって いる）なら trapKnownBonus も 足される。
   *  trap なしは 人と 階だけの 目安（しらべる前に 見せる「とくい・ふつう・にがて」） */
  trapDisarmChance(c, floor, trap = null, known = false) {
    const base = c.job === "thief"
      ? clamp(55 + c.level * 5 + (c.agi - 10) * 3 - floor * 5, 5, 95)
      : clamp(10 + c.level * 2 - floor * 3, 2, 40);
    if (!trap) return base;
    return clamp(base + (trap.disarm ?? 0) + (known ? this.trapKnownBonus : 0), 2, 95);
  },
  /** しらべて わなの 種類が わかって いると、はずす 確率に 足す（%） */
  trapKnownBonus: 20,
  /** わなを はずすのに 失敗しても、運よく わなが 作動しない 確率（%）：はずそうとした 人の 運 × 1.5（最大 30） */
  trapLuckChance(c) {
    return clamp(Math.floor(c.luk * 1.5), 0, 30);
  },

  /** 盗賊が 未鑑定品を 鑑定できる確率（%）。値段の 高い品ほど むずかしい */
  appraiseChance(c, price) {
    return clamp(45 + c.level * 5 + (c.int - 10) * 2 + (c.agi - 10) * 2 - Math.floor(price / 100), 10, 95);
  },
};

/** 戦闘中の 力。c.strRate（%）は 力を 上げる 呪文で 付く（ちからのまじない 150・だいちからのまじない 180）
    切り捨て。上限 18 は 超えて よい。戦闘が 終わると 消える */
export function battleStr(c) {
  return c.strRate ? Math.floor(c.str * c.strRate / 100) : c.str;
}

/* ================= 属性 =================
   攻撃呪文（spells/*.js の element）と 武器（items/index.js の element）に 付く。
   モンスターの weak（弱点）なら ダメージ × weakRate%、resist（効きにくい）なら × resistRate%（最低 1） */
export const ELEMENTS = { fire: "火", ice: "氷", thunder: "雷", holy: "聖" };
export const ELEMENT_RATE = { weak: 150, resist: 50 };

/** その 属性の 攻撃が tgt に どれだけ 効くか（%）。属性なしや ふつうは 100 */
export function elementRate(tgt, element) {
  if (!element) return 100;
  if (tgt.weak?.includes(element)) return ELEMENT_RATE.weak;
  if (tgt.resist?.includes(element)) return ELEMENT_RATE.resist;
  return 100;
}

/** 防御力（ぼうぎょの呪文などの上乗せ込み） */
export function totalDef(c) {
  return (c.def ?? 0) + (c.defBonus ?? 0);
}

/* 次の レベルまでに 必要な 経験値（レベル1→2 から 順に）。1つの 階を ぜんぶ 探索すると（10戦 × 4回 くらい）4レベル 上がる つもりで 段階的に 増やす
     1階（Lv1→5）  ：100 150 200 250       …… 50ずつ 増える
     2階（Lv5→9）  ：350 450 550 650       …… 100ずつ
     3階（Lv9→13） ：800 950 1100 1250     …… 150ずつ
     4階（Lv13→17）：1450 1650 1850 2050   …… 200ずつ
     5階（Lv17→21）：2300 2550 2800 3050   …… 250ずつ
     Lv21→22 から 先：3550 4050 4550 …… 500ずつ（表には 書かず、下の 計算で 増やし続ける）
   これは 戦士の 値。職業ごとに js/jobs.js の expRate（%）を 掛けて、1の位を 切り捨てる
     盗賊 80%（100→80）・戦士 100%・僧侶 110%（150→160）・魔法使い 120%（100→120） */
export const EXP_STEPS = [100, 150, 200, 250, 350, 450, 550, 650, 800, 950, 1100, 1250, 1450, 1650, 1850, 2050, 2300, 2550, 2800, 3050];

/** その職業で レベル level から 次の レベルに 上がるのに 必要な 累計経験値（戦士の レベル1なら 100、2なら 250 …） */
export function expTotal(level, job) {
  const rate = JOBS[job]?.expRate ?? 100;
  let total = 0, step = 0;
  for (let i = 0; i < level; i++) {
    step = EXP_STEPS[i] ?? step + 500;
    total += Math.floor(step * rate / 1000) * 10;     // 倍率を 掛けて 1の位を 切り捨て（整数で 計算して 誤差を 出さない）
  }
  return total;
}

/** キャラクター c が 次の レベルに 上がるのに 必要な 累計経験値 */
export const expNeeded = c => expTotal(c.level, c.job);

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
