// 職業の定義
//   short   パーティー表示用の1文字
//   main    その職業の得意な能力値（召喚時に +2 される）
//   bonus   召喚時に ほかに 足す 能力値（盗賊は 運 +2、戦士は 体力 +2、僧侶は 体力 +1）。上限は 18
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
