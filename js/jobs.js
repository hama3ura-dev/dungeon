// 職業の定義
//   short   パーティー表示用の1文字
//   main    その職業の得意な能力値（召喚時に +2 される）
//   baseHp  レベル1の最大HPの基本値（体力の補正が加わる）
//   hpDie   レベルアップで増えるHPのサイコロ
//   school  使える呪文の系統（null なら呪文なし）
//   baseMp  レベル1の最大MPの基本値
//   mpDie   レベルアップで増えるMPのサイコロ

export const JOBS = {
  fighter: { name: "戦士",     short: "戦", main: "str", baseHp: 16, hpDie: 10, school: null,     baseMp: 0, mpDie: 0 },
  thief:   { name: "盗賊",     short: "盗", main: "agi", baseHp: 11, hpDie: 6,  school: null,     baseMp: 0, mpDie: 0 },
  priest:  { name: "僧侶",     short: "僧", main: "pie", baseHp: 12, hpDie: 8,  school: "priest", baseMp: 6, mpDie: 3 },
  mage:    { name: "魔法使い", short: "魔", main: "int", baseHp: 8,  hpDie: 4,  school: "mage",   baseMp: 7, mpDie: 4 },
};

// ハッシュから職業を選ぶときの順番（この順番を変えると、全員の職業が変わる）
export const JOB_ORDER = ["fighter", "thief", "priest", "mage"];
