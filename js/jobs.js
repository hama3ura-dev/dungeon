import { mod } from "./util.js";

// 職業の定義
//   short   パーティー表示用の1文字
//   main    その職業の得意な能力値（召喚時に +2 される）
//   bonus   召喚時に ほかに 足す 能力値（盗賊は 運 +2、戦士は 体力 +2、僧侶は 体力 +1）。上限は ない（18 を 超えて よい）
//   baseHp  レベル1の最大HPの基本値（体力の補正が加わる）
//   hpDie   レベルアップで増えるHPのサイコロ
//   school  使える呪文の系統（null なら呪文なし）
//   baseMp  レベル1の最大MPの基本値
//   mpDie   レベルアップで増えるMPのサイコロ
//   expRate 次の レベルまでの 経験値の 倍率（%。100 で 表の とおり。盗賊 80・戦士 100・僧侶 110・魔法使い 120。js/rules.js の EXP_STEPS）

export const JOBS = {
  fighter: { name: "戦士",     short: "戦", main: "str", bonus: { vit: 2 }, baseHp: 16, hpDie: 10, school: null,     baseMp: 0, mpDie: 0, expRate: 100 },
  thief:   { name: "盗賊",     short: "盗", main: "agi", bonus: { luk: 2 }, baseHp: 11, hpDie: 6,  school: null,     baseMp: 0, mpDie: 0, expRate: 80 },
  priest:  { name: "僧侶",     short: "僧", main: "pie", bonus: { vit: 1 }, baseHp: 12, hpDie: 8,  school: "priest", baseMp: 6, mpDie: 3, expRate: 110 },
  mage:    { name: "魔法使い", short: "魔", main: "int", baseHp: 8,  hpDie: 4,  school: "mage",   baseMp: 7, mpDie: 4, expRate: 120 },
};

// 一番 高い 能力が 並んだ ときに 職業を 選ぶ 順番（js/sns.js の jobFromStats。この順番を変えると、並んだ 人の 職業が 変わる）
export const JOB_ORDER = ["fighter", "thief", "priest", "mage"];

/** その 職業の ボーナス（得意な 能力 +2 と bonus を 合わせた もの）。例：戦士 { str: 2, vit: 2 } */
export function jobBonus(jobId) {
  const job = JOBS[jobId];
  const b = { [job.main]: 2 };
  for (const [k, v] of Object.entries(job.bonus ?? {})) b[k] = (b[k] ?? 0) + v;
  return b;
}

/**
 * 転職した ときの 最大MP：その 職業で レベル1から 今の レベルまで 上げてきた ときの 目安。
 * レベル1の MP（baseMp ＋ 能力の 補正）に、レベルが 1つ 上がる ごとに（サイコロの まん中 ＋ 補正）を 足す。
 * 補正は 魔法使いは 知恵、僧侶は 信仰（10 から 2 ごとに +1。マイナスには しない）。呪文の ない 職業は 0
 * 呪文の ない 職業の 人に MPを しまって おく ことは しない（転職の たびに 計算し直すので いらない）
 */
export function jobMaxMp(c, jobId) {
  const job = JOBS[jobId];
  if (!job.school) return 0;
  const m = Math.max(0, mod(job.school === "mage" ? c.int : c.pie));
  return job.baseMp + m + (c.level - 1) * (Math.floor((job.mpDie + 1) / 2) + m);
}
