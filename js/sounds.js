// 効果音の 設計図（BGM と 同じ チップチューンの 音色。音声ファイルは 使わない）
//
// 鳴らし方：import { playSe } from "./bgm.js";  playSe("attack");
//   BGM と 別の 通り道で 鳴るので、BGM を 鳴らしたまま 重ねて 鳴らせる（曲の 切りかえでも 止まらない）
//
// 1つの 効果音 = 音の 部品（voice）の ならび。部品の 書き方：
//   wave  … square（ピコピコ）/ triangle（やわらかい）/ saw（ギザギザ）/ sine（まるい）/ noise（ザッ）
//   t     … 鳴りはじめる 時間（秒。効果音の はじめから）
//   dur   … 長さ（秒）
//   note  … 音の 高さ（"C5" など）。または hz で 周波数を 直接
//   to    … 終わりの 高さ（"C3" や hz の 数）。書くと 長さの 間に すべる（ピューン）
//   vol   … 音量（0〜1。BGM の トラックと 同じくらいの 目安）
//   a / r … 立ち上がり / 消えるまでの 時間（秒）
//   filter… noise 用：{ type: "bandpass" | "lowpass" | "highpass", hz, to }（to を 書くと すべる）
//   vibrato … ゆれ（セント）
//   seq   … 同じ 部品を 音だけ 変えて 続けて 鳴らす：{ notes: ["C5", "E5"], step: 0.06 }（step 秒 ずつ ずらす）

/** ふるえる 音の 高さの ならび：n こ、from Hz から to Hz へ 上がりながら、1つおきに 高く（5度 上）する */
function warble(n, from, to) {
  return Array.from({ length: n }, (_, i) => {
    const hz = from * (to / from) ** (i / (n - 1));
    return Math.round(i % 2 ? hz * 1.5 : hz);
  });
}

/** 金床を 金づちで 打つ「カーン」1回：t 秒から、k は 音量の 倍率、ring は 響きの 長さの 倍率（小さいと 短い「カ」）。
    金属の ひびき（整数倍で ない 高い 音を いくつか 重ね、高い 音ほど 早く 消える）＋ 打った 瞬間の「カッ」 */
function anvil(t, k, ring = 1) {
  return [
    { wave: "noise", t, dur: 0.02, vol: 0.5 * k, a: 0.001, r: 0.03, filter: { type: "highpass", hz: 2500 } },
    { wave: "sine", t, dur: 0.02, hz: 1180, vol: 0.16 * k, a: 0.002, r: 1.2 * ring },
    { wave: "sine", t, dur: 0.02, hz: 2970, vol: 0.09 * k, a: 0.002, r: 0.85 * ring },
    { wave: "sine", t, dur: 0.02, hz: 4710, vol: 0.06 * k, a: 0.002, r: 0.5 * ring },
    { wave: "sine", t, dur: 0.02, hz: 6830, vol: 0.035 * k, a: 0.002, r: 0.3 * ring },
    { wave: "sine", t, dur: 0.02, hz: 1192, vol: 0.06 * k, a: 0.002, r: 1.2 * ring },      // 少し ずらした 音を 重ねて うなり（ワーン）を 出す
    { wave: "triangle", t, dur: 0.03, hz: 300, to: 160, vol: 0.12 * k, a: 0.001, r: 0.05 },   // 打った 重み
  ];
}

export const SOUNDS = {
  /* 攻撃：剣を 振る「シュッ」＋ 当たった「ガッ」 */
  attack: [
    { wave: "noise", t: 0, dur: 0.12, vol: 0.5, filter: { type: "bandpass", hz: 4000, to: 900 } },
    { wave: "square", t: 0.06, dur: 0.07, hz: 700, to: 140, vol: 0.12 },
    { wave: "noise", t: 0.06, dur: 0.08, vol: 0.4, filter: { type: "lowpass", hz: 1800 } },
  ],

  /* ダメージ：味方が 攻撃を 受けた「ドスッ」と 低く 落ちる 音 */
  damage: [
    { wave: "square", t: 0, dur: 0.22, hz: 330, to: 55, vol: 0.14 },
    { wave: "noise", t: 0, dur: 0.18, vol: 0.55, filter: { type: "lowpass", hz: 1200, to: 200 } },
    { wave: "square", t: 0.1, dur: 0.16, hz: 200, to: 45, vol: 0.08 },
  ],

  /* 呪文：「ぴろぴろぴろ…」と 細かく ふるえながら 上がっていく 昔の ゲームらしい 音（約 0.85 秒） */
  spell: [
    // 高い 音と 低い 音を すばやく 交互に（ふるえ）。全体は だんだん 高く
    { wave: "square", dur: 0.028, vol: 0.075, r: 0.01, seq: { notes: warble(28, 520, 1500), step: 0.026 } },
    // 下で 支える 音（ゆっくり 上がる）
    { wave: "triangle", t: 0, dur: 0.72, hz: 260, to: 780, vol: 0.13, r: 0.1 },
    // 最後に「キラン」
    { wave: "square", t: 0.73, dur: 0.05, note: "E6", vol: 0.05, r: 0.08 },
    { wave: "square", t: 0.77, dur: 0.05, note: "B6", vol: 0.04, r: 0.12 },
  ],

  /* 回復：やさしく 上がる 音（三角波 中心） */
  heal: [
    { wave: "triangle", dur: 0.22, vol: 0.18, r: 0.2, seq: { notes: ["C5", "E5", "G5", "C6"], step: 0.08 } },
    { wave: "square", dur: 0.12, vol: 0.025, seq: { notes: ["G5", "C6", "E6", "G6"], step: 0.08 }, t: 0.04 },
    { wave: "sine", t: 0.32, dur: 0.5, note: "E6", vol: 0.06, vibrato: 12, r: 0.3 },
  ],

  /* 戦闘勝利：短い ファンファーレ（勝ったときに 戦闘の 曲を 止めて 鳴らす） */
  victory: [
    { wave: "square", dur: 0.1, vol: 0.07, seq: { notes: ["G4", "G4", "G4"], step: 0.11 } },
    { wave: "square", t: 0.33, dur: 0.75, note: "C5", vol: 0.07, vibrato: 10, r: 0.2 },
    { wave: "square", t: 0.33, dur: 0.75, note: "E5", vol: 0.045, r: 0.2 },
    { wave: "square", t: 0.33, dur: 0.75, note: "G5", vol: 0.04, r: 0.2 },
    { wave: "triangle", dur: 0.1, vol: 0.2, seq: { notes: ["C3", "C3", "C3"], step: 0.11 } },
    { wave: "triangle", t: 0.33, dur: 0.75, note: "C3", vol: 0.22, r: 0.2 },
    { wave: "noise", t: 0.33, dur: 0.15, vol: 0.25, filter: { type: "highpass", hz: 7000 } },
  ],

  /* レベルアップ：宿屋で 1人でも レベルが 上がった ときの ファンファーレ（ヘ長調・約 2秒。この ゲームの オリジナル）。
     かけあがる 分散和音 → 3つ 上って 高い ラを のばす → キラキラ。町の 曲を 止めて 鳴らす（js/town.js） */
  levelup: [
    // かけあがる 分散和音
    { wave: "square", dur: 0.07, vol: 0.06, r: 0.03, seq: { notes: ["F4", "A4", "C5", "F5"], step: 0.08 } },
    // 3つ 上って（ミ・ファ・ソ）、高い ラを のばす
    { wave: "square", dur: 0.11, vol: 0.065, r: 0.02, seq: { notes: ["E5", "F5", "G5"], step: 0.14 }, t: 0.36 },
    { wave: "square", t: 0.8, dur: 0.95, note: "A5", vol: 0.07, vibrato: 14, r: 0.3 },
    // 和音（ド・ファ）と 低音
    { wave: "square", t: 0.8, dur: 0.95, note: "F5", vol: 0.04, r: 0.3 },
    { wave: "square", t: 0.8, dur: 0.95, note: "C5", vol: 0.035, r: 0.3 },
    { wave: "triangle", t: 0, dur: 0.3, note: "F2", vol: 0.22, r: 0.05 },
    { wave: "triangle", t: 0.36, dur: 0.4, note: "C3", vol: 0.2, r: 0.05 },
    { wave: "triangle", t: 0.8, dur: 0.95, note: "F2", vol: 0.24, r: 0.3 },
    // シャーン と キラキラ
    { wave: "noise", t: 0.8, dur: 0.3, vol: 0.18, r: 0.25, filter: { type: "highpass", hz: 7000 } },
    { wave: "sine", t: 1.05, dur: 0.09, vol: 0.035, r: 0.08, seq: { notes: ["C7", "A6", "F6", "C7", "A6", "F6"], step: 0.08 } },
  ],

  /* 逃げた：「ザッ ザッ ザッ」と 走り去る 足音（だんだん 小さく、こもって いく） */
  flee: [
    { wave: "noise", t: 0,    dur: 0.07, vol: 0.6,  a: 0.004, r: 0.06, filter: { type: "bandpass", hz: 1600, to: 600 } },
    { wave: "noise", t: 0.17, dur: 0.07, vol: 0.45, a: 0.004, r: 0.06, filter: { type: "bandpass", hz: 1400, to: 500 } },
    { wave: "noise", t: 0.34, dur: 0.07, vol: 0.3,  a: 0.004, r: 0.06, filter: { type: "bandpass", hz: 1200, to: 450 } },
  ],

  /* 敵が 逃げた：「ザザッ」と 2歩（flee の 足音を 少し 高く・つめて。音量は flee と 同じ）。モンスターが 1体 にげる たびに 鳴る */
  enemyflee: [
    { wave: "noise", t: 0,    dur: 0.09, vol: 0.6,  a: 0.004, r: 0.07, filter: { type: "bandpass", hz: 2400, to: 900 } },
    { wave: "noise", t: 0.11, dur: 0.09, vol: 0.45, a: 0.004, r: 0.07, filter: { type: "bandpass", hz: 2100, to: 750 } },
  ],

  /* 扉：け破る「バ・タン！」。けりの 衝撃 → 扉が 壁に ぶつかる 重い 音 */
  door: [
    // バ：けった 瞬間の 衝撃
    { wave: "noise", t: 0, dur: 0.05, vol: 0.7, a: 0.002, r: 0.04, filter: { type: "bandpass", hz: 2200, to: 900 } },
    { wave: "triangle", t: 0, dur: 0.08, hz: 220, to: 90, vol: 0.35, a: 0.002, r: 0.05 },
    // タン！：扉が 壁に たたきつけられる 重い 音
    { wave: "triangle", t: 0.13, dur: 0.22, hz: 160, to: 45, vol: 0.5, a: 0.002, r: 0.12 },
    { wave: "noise", t: 0.13, dur: 0.2, vol: 0.75, a: 0.002, r: 0.15, filter: { type: "lowpass", hz: 1600, to: 250 } },
    { wave: "square", t: 0.13, dur: 0.05, hz: 120, to: 60, vol: 0.12, a: 0.002, r: 0.04 },
  ],

  /* 階段・塔に 入る：石の 段を「ザッ ザッ ザッ」と 踏む 低い 足音（逃げる 足音より 低く、3歩を ゆっくり。約 1 秒）。上りも 下りも 同じ */
  stairs: [
    { wave: "triangle", dur: 0.05, vol: 0.3, a: 0.002, r: 0.04, seq: { notes: [300, 260, 280], step: 0.26 }, to: 120 },
    { wave: "noise", dur: 0.08, vol: 0.95, a: 0.004, r: 0.06, seq: { notes: [0, 0, 0], step: 0.26 }, filter: { type: "bandpass", hz: 900, to: 350 } },
    // 石の 階段の ひびき（さいごに 少しだけ）
    { wave: "sine", t: 0.62, dur: 0.25, note: "A3", vol: 0.05, r: 0.2 },
  ],

  /* ブレス：「ごふぉぉー」。名前が「いき」で 終わる モンスターの 特技（ひのいき・ほのおのいき・どくのいき・しのいき）で 鳴る
     ご：のどの 奥の 低い うなり → ふぉぉー：ふき出す 炎の 風（こもった 音から だんだん 開いて、長く のびて 消える） */
  breath: [
    // ご
    { wave: "saw", t: 0, dur: 0.22, hz: 110, to: 70, vol: 0.18, a: 0.01, r: 0.08 },
    { wave: "noise", t: 0, dur: 0.18, vol: 0.45, a: 0.01, r: 0.08, filter: { type: "lowpass", hz: 500, to: 250 } },
    // ふぉぉー
    { wave: "noise", t: 0.12, dur: 1.0, vol: 0.7, a: 0.12, r: 0.45, filter: { type: "lowpass", hz: 400, to: 2600 } },
    { wave: "noise", t: 0.18, dur: 0.95, vol: 0.35, a: 0.15, r: 0.4, filter: { type: "bandpass", hz: 700, to: 1400 } },
    { wave: "triangle", t: 0.12, dur: 1.0, hz: 75, to: 48, vol: 0.3, a: 0.08, r: 0.45 },
  ],

  /* 鍛える：金床を 打つ「カーン・カカーン」（武器屋で ＋1 に した とき）。ひびきは 約1.2秒 のこる
     カーン → 間 → カ（小さく 短い）→ カーン（すぐ あとに 強く） */
  forge: [...anvil(0, 1), ...anvil(0.5, 0.65, 0.25), ...anvil(0.64, 1)],
};
