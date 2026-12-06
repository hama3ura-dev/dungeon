// BGM の 楽譜（すべて この ゲームの ための オリジナル曲）
//
// 書き方：空白で 区切った 1つ が 1マス。「|」は 小節の 区切り（読みやすくする だけ）
//   C4 / F#3 / Bb2 … 音（数字は オクターブ）。「C4+E4」で 和音
//   -  … 前の 音を のばす　　.  … 休み
//   打楽器（drum: true）：d ゲーム機風の バスドラム（小さな スピーカー 向き）/ k バスドラム / s スネア / h ハイハット / o 長めのハイハット / b 低い どーん
// div：1拍を 何マスに 分けるか（2 = 8分音符、4 = 16分音符）。トラックごとに 長さが ちがっても よい（それぞれ くり返す）
// loopFrom：前奏の 小節数（曲に 書く）。前奏は 最初の 1回だけ 鳴り、そのあとは その 次の 小節から くり返す
//
// 塔の 階が 上がるほど：テンポが おそく、音が 低く こもり（cutoff）、こだま（echo）が 深く なる

const NOTE = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

/** "C4" → MIDI 番号（60） */
export function midi(name) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`BGM: 音の 名前が おかしい「${name}」`);
  return 12 * (Number(m[2]) + 1) + NOTE[m[1]];
}

const rep = (s, n) => Array(n).fill(s).join(" | ");

/** 和音を 分散して 鳴らす。chords：["A3 C4 E4", …]（1小節に 1つ）、pat：「0 1 2 1 …」の 番号（. と - も 使える） */
function arp(chords, pat) {
  return chords.map(c => {
    const notes = c.split(" ");
    return pat.split(" ").map(x => (x === "." || x === "-") ? x : notes[Number(x)]).join(" ");
  }).join(" | ");
}

/** 根音を 8分音符で きざむ（戦闘用）："A2" → A2 A3 A2 A3 … */
function pump(roots, octaveUp = true) {
  return roots.map(r => {
    const hi = r.replace(/(-?\d)$/, d => String(Number(d) + 1));
    return Array.from({ length: 8 }, (_, i) => (octaveUp && i % 2) ? hi : r).join(" ");
  }).join(" | ");
}

export const SONGS = {
  /* ================= タイトル：物悲しく 勇ましい オーケストラ風（ホ短調）。ホルンの 呼びかけ（4小節）→ 主旋律（8小節）。全体 12小節を くり返す ================= */
  title: {
    bpm: 150, cutoff: 7000, echo: { time: 0.2, feedback: 0.25, mix: 0.16 },
    tracks: [
      // 主旋律（ホルン・バイオリンの 役）
      { inst: "square", vol: 0.065, env: { a: 0.02, d: 0.25, s: 0.7 }, vibrato: 12, notes: `
        E4 - - - B4 - - - | E5 - - - D5 - B4 - | C5 - - - D5 - - - | B4 - - - - - . . |
        B4 - - E5 G5 - F#5 E5 | E5 - - - D5 - C5 - | D5 - - G4 B4 - D5 G5 | F#5 - - - - - . . |
        G5 - - F#5 E5 - B4 - | C5 - - E5 A5 - G5 F#5 | F#5 - - - D#5 - E5 F#5 | B4 - - - - - . .` },
      // 弦の 和音（ゆっくり 立ち上がる のこぎり波を 2つ 重ねて やわらかく）
      { inst: "saw", vol: 0.022, detune: 7, env: { a: 0.18, d: 0.5, s: 0.85, r: 0.35 }, gate: 0.97, notes: `
        E3+G3+B3 - - - - - - - | E3+G3+B3 - - - - - - - | C3+E3+G3 - - - D3+F#3+A3 - - - | D#3+F#3+B3 - - - - - - - |
        E3+G3+B3 - - - - - - - | C3+E3+G3 - - - - - - - | D3+G3+B3 - - - - - - - | D3+F#3+A3 - - - - - - - |
        E3+G3+B3 - - - - - - - | C3+E3+A3 - - - - - - - | D#3+F#3+B3 - - - - - - - | D#3+F#3+B3 - - - - - - -` },
      // 低音（コントラバスの 役）
      { inst: "triangle", vol: 0.22, gate: 0.9, notes: `
        E2 - - - - - - - | E2 - - - - - - - | C2 - - - D2 - - - | B1 - - - - - - - |
        E2 - - - E3 - - - | C2 - - - C3 - - - | G2 - - - D3 - - - | D2 - - - A2 - - - |
        E2 - - - E3 - - - | A2 - - - E3 - - - | B1 - - - F#2 - - - | B1 - - - B2 - - -` },
      // ハープの 分散和音（前奏は 休み）
      { inst: "square", vol: 0.014, gate: 0.5, env: { d: 0.08, s: 0.3 }, notes:
        rep(". . . . . . . .", 4) + " | " + arp(
        ["E4 G4 B4", "C4 E4 G4", "D4 G4 B4", "D4 F#4 A4", "E4 G4 B4", "C4 E4 A4", "D#4 F#4 B4", "D#4 F#4 B4"],
        "0 1 2 1 0 1 2 1") },
      // ティンパニと 小太鼓（小さな スピーカー 向きの d）
      { drum: true, vol: 0.35, notes:
        "d . . . . . . . | d . . . . . . . | d . . . d . . . | d . s s s s s s | " +
        rep("d . . . . . d .", 7) + " | d . s s s s s s" },
    ],
  },

  /* ================= 酒場：80年代の アーケード風。主旋律が 前に 出る、にぎやかで 速い 曲（ニ長調）。前奏 2小節 ＋ 8小節。全体 10小節を くり返す ================= */
  tavern: {
    bpm: 150, echo: { time: 0.2, feedback: 0.15, mix: 0.08 },
    tracks: [
      // 主旋律（ほかより 大きめ）
      { inst: "square", vol: 0.085, env: { d: 0.12, s: 0.75 }, vibrato: 8, notes: `
        D5 F#5 A5 D6 - - A5 - | C#6 - B5 - A5 - E5 - |
        F#5 - - D5 A5 - F#5 - | G5 - E5 - C5 - E5 G5 | B5 - A5 - G5 - D5 - | F#5 - - - A5 - - - |
        F#5 - - D5 A5 - F#5 - | G5 - E5 - C6 - B5 C6 | D6 - B5 - C#6 - A5 - | D6 - - - - - . .` },
      // 低音（オクターブを 行き来する）
      { inst: "triangle", vol: 0.15, gate: 0.6, notes:
        pump(["D2", "A1", "D2", "C2", "G1", "D2", "D2", "C2"]) +
        " | G1 G2 G1 G2 A1 A2 A1 A2 | " + pump(["D2"]) },
      // 分散和音（16分音符、小さめ）
      { inst: "square", vol: 0.016, gate: 0.5, env: { d: 0.04, s: 0.3 }, div: 4, notes: arp(
        ["D4 F#4 A4", "C#4 E4 A4",
         "D4 F#4 A4", "C4 E4 G4", "D4 G4 B4", "D4 F#4 A4", "D4 F#4 A4", "C4 E4 G4", "D4 G4 B4", "D4 F#4 A4"],
        "0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1") },
      // 打楽器
      { drum: true, vol: 0.42, div: 4, notes:
        "d . h . d . h . s . h . s . h . | d . . . s . s . s s s s s s s s | " +
        rep("d . h . s . h d . d h . s . h .", 7) + " | d . h . s . h . s s s s s s s s" },
    ],
  },

  /* ================= エンディング：ファンファーレ（4小節）→ テーマ（8小節）。全体 12小節を くり返す（変ロ長調） ================= */
  ending: {
    bpm: 116, echo: { time: 0.26, feedback: 0.18, mix: 0.1 },
    tracks: [
      // メロディ
      { inst: "square", vol: 0.065, env: { d: 0.15, s: 0.65 }, vibrato: 9, notes: `
        F4 . F4 F4 Bb4 - - - | D5 . D5 D5 F5 - - - | G5 - F5 - Eb5 - D5 - | C5 - - - F5 - - - |
        D5 - - Bb4 F5 - - D5 | Eb5 - G5 - Bb5 - - - | A5 - G5 - F5 - D5 - | C5 - - - - - . . |
        D5 - - Bb4 F5 - - D5 | Eb5 - G5 - C6 - - - | Bb5 - A5 - G5 - A5 - | Bb5 - - - - - . .` },
      // ベース
      { inst: "triangle", vol: 0.22, gate: 0.8, notes: `
        Bb2 . Bb2 Bb2 Bb2 - - - | Bb2 . Bb2 Bb2 D3 - - - | Eb2 - - - Eb3 - - - | F2 - - - F2 . F2 . |
        Bb2 . F3 . Bb2 . F3 . | Eb2 . Bb2 . Eb3 . Bb2 . | G2 . D3 . G2 . D3 . | F2 . C3 . F2 . C3 . |
        Bb2 . F3 . Bb2 . F3 . | Eb2 . Bb2 . Eb3 . Bb2 . | F2 . C3 . F2 . C3 . | Bb2 . F3 . Bb2 . F2 .` },
      // 和音：ファンファーレの 部分は そろえて 鳴らす 和音、テーマは 分散和音
      { inst: "square", vol: 0.022, gate: 0.7, env: { d: 0.1, s: 0.5 }, notes: `
        D4+F4 . D4+F4 D4+F4 D4+F4 - - - | F4+Bb4 . F4+Bb4 F4+Bb4 F4+Bb4 - - - | G4+Bb4 - - - G4+Bb4 - - - | A4+C5 - - - A4+Eb5 - - - | ` + arp(
        ["D4 F4 Bb4", "Eb4 G4 Bb4", "D4 G4 Bb4", "C4 F4 A4", "D4 F4 Bb4", "Eb4 G4 C5", "C4 F4 A4", "D4 F4 Bb4"],
        "0 . 1 . 2 . 1 .") },
      // 打楽器（小さな スピーカー 向きの d を 使う）
      { drum: true, vol: 0.4, notes:
        "d . s s d . . . | d . s s d . . . | d . s . d . s . | d . . . s s s s | " +
        rep("d . h . s . h .", 7) + " | d . h . s s s s" },
    ],
  },

  /* ================= 街：厳かで 少し 物悲しい。塔の 影に ある 街（ト短調） ================= */
  town: {
    bpm: 110, cutoff: 8000, echo: { time: 0.27, feedback: 0.25, mix: 0.15 },
    tracks: [
      { inst: "square", vol: 0.06, env: { a: 0.01, d: 0.3, s: 0.55 }, vibrato: 10, notes: `
        G4 - - - Bb4 - A4 G4 | G4 - - - F4 - Eb4 - | Eb4 - - - G4 - C5 - | D5 - - - - - . . |
        D5 - - - Bb4 - C5 D5 | F5 - - - Eb5 - D5 - | C5 - - - Bb4 - A4 - | G4 - - - - - . . |
        G5 - - - F5 - Eb5 - | F5 - - - Eb5 - D5 - | D5 - - - C5 - Bb4 - | Bb4 - - - A4 - G4 - |
        C5 - - - Eb5 - D5 C5 | Bb4 - - - D5 - G5 - | F#5 - - - G5 - A5 - | G5 - - - - - . .` },
      { inst: "triangle", vol: 0.2, gate: 0.9, notes: `
        G2 - - - D3 - - - | Eb2 - - - Bb2 - - - | C3 - - - G2 - - - | D2 - - - A2 - - - |
        G2 - - - D3 - - - | Bb2 - - - F2 - - - | C3 - - - D3 - - - | G2 - - - D2 - - - |
        Eb2 - - - Bb2 - - - | F2 - - - C3 - - - | Bb2 - - - F2 - - - | G2 - - - D3 - - - |
        C3 - - - G2 - - - | D2 - - - G2 - - - | D2 - - - A2 - F#2 - | G2 - - - - - . .` },
      { inst: "square", vol: 0.02, gate: 0.6, env: { a: 0.01, d: 0.2, s: 0.4 }, notes: arp(
        ["G3 Bb3 D4", "G3 Bb3 Eb4", "G3 C4 Eb4", "F#3 A3 D4", "G3 Bb3 D4", "F3 Bb3 D4", "F#3 A3 C4", "G3 Bb3 D4",
         "G3 Bb3 Eb4", "F3 A3 C4", "F3 Bb3 D4", "G3 Bb3 D4", "G3 C4 Eb4", "G3 Bb3 D4", "F#3 A3 D4", "G3 Bb3 D4"],
        "0 . 1 . 2 . 1 .") },
      { drum: true, vol: 0.3, notes: rep("k . . . o . . .", 7) + " | k . . . k . k . | " + rep("k . . . o . . .", 7) + " | k . k . k . . ." },
    ],
  },

  /* ================= 1階：冒険の はじまり。少し 影のある 明るさ（イ短調） ================= */
  floor1: {
    bpm: 104, cutoff: 9000, echo: { time: 0.29, feedback: 0.2, mix: 0.12 },
    tracks: [
      { inst: "square", vol: 0.065, env: { d: 0.2, s: 0.55 }, vibrato: 10, notes: `
        A4 - C5 E5 D5 - C5 B4 | A4 - - - E4 - - . | F4 - A4 C5 B4 - A4 G4 | E4 - - - - - . . |
        A4 - C5 E5 G5 - F5 E5 | D5 - F5 E5 D5 - C5 B4 | C5 - B4 A4 G#4 - B4 - | A4 - - - - - . .` },
      { inst: "triangle", vol: 0.2, gate: 0.85, notes: `
        A2 . E3 . A3 . E3 . | A2 . E3 . A2 . C3 . | F2 . C3 . F3 . C3 . | E2 . B2 . E3 . G#2 . |
        A2 . E3 . C3 . G2 . | D2 . A2 . D3 . F2 . | E2 . B2 . E2 . G#2 . | A2 . E3 . A2 - - .` },
      { inst: "triangle", vol: 0.06, div: 4, gate: 0.6, notes: arp(
        ["A3 C4 E4", "A3 C4 E4", "F3 A3 C4", "E3 G#3 B3", "A3 C4 E4", "D3 F3 A3", "E3 G#3 B3", "A3 C4 E4"],
        "0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1") },
      { drum: true, vol: 0.35, notes: rep("k . h . . . h . | k . h . s . h .", 4) },
    ],
  },

  /* ================= 2階：かげりが 深くなる（ニ短調） ================= */
  floor2: {
    bpm: 92, cutoff: 6000, echo: { time: 0.33, feedback: 0.28, mix: 0.16 },
    tracks: [
      { inst: "square", vol: 0.055, env: { a: 0.02, d: 0.3, s: 0.5 }, vibrato: 12, notes: `
        D5 - - F5 E5 - D5 - | C5 - A4 - - - . . | Bb4 - - D5 C5 - Bb4 - | A4 - - - - - . . |
        D5 - - F5 G5 - A5 - | Bb5 - A5 - G5 - F5 - | E5 - - C#5 D5 - E5 - | D5 - - - - - . .` },
      { inst: "triangle", vol: 0.22, notes: `
        D2 - - . A2 - - . | F2 - - . C3 - - . | Bb1 - - . F2 - - . | A1 - - . E2 - - . |
        D2 - - . A2 - - . | G1 - - . D2 - - . | A1 - - . C#2 - E2 . | D2 - - - - - . .` },
      { inst: "square", vol: 0.02, gate: 0.5, env: { d: 0.05, s: 0.3 }, notes: arp(
        ["D4 F4 A4", "C4 F4 A4", "D4 F4 Bb4", "C#4 E4 A4", "D4 F4 A4", "D4 G4 Bb4", "C#4 E4 A4", "D4 F4 A4"],
        "0 1 2 1 0 1 2 1") },
      { drum: true, vol: 0.3, notes: rep("k . . . h . . . | k . . k s . . .", 4) },
    ],
  },

  /* ================= 3階：重く、ゆっくり（ホ・フリジア） ================= */
  floor3: {
    bpm: 80, cutoff: 3800, echo: { time: 0.42, feedback: 0.38, mix: 0.22 },
    tracks: [
      { inst: "triangle", vol: 0.16, env: { a: 0.04, d: 0.4, s: 0.7 }, vibrato: 14, notes: `
        E4 - - - F4 - - - | E4 - - - - - . . | G4 - - - F4 - E4 - | D4 - - - - - . . |
        E4 - - - B4 - - - | C5 - B4 - A4 - G4 - | F4 - - - G4 - F4 - | E4 - - - - - - .` },
      { inst: "saw", vol: 0.07, env: { a: 0.08, d: 0.5, s: 0.8, r: 0.3 }, notes: `
        E2 - - - - - - - | E2 - - - - - - - | C2 - - - - - - - | D2 - - - - - - - |
        E2 - - - - - - - | A1 - - - - - - - | F1 - - - - - - - | E2 - - - - - - -` },
      { inst: "triangle", vol: 0.07, gate: 0.7, notes: arp(
        ["E3 G3 B3", "E3 G3 B3", "C3 E3 G3", "D3 F3 A3", "E3 G3 B3", "A2 C3 E3", "F2 A2 C3", "E3 G3 B3"],
        "0 . 2 . 1 . 2 .") },
      { drum: true, vol: 0.4, notes: rep("k . . . . . k . | k . . . h . . .", 4) },
    ],
  },

  /* ================= 4階：息苦しい（不協和、時計の きざみ） ================= */
  floor4: {
    bpm: 70, cutoff: 2600, echo: { time: 0.5, feedback: 0.45, mix: 0.26 },
    tracks: [
      { inst: "square", vol: 0.06, env: { a: 0.03, d: 0.5, s: 0.5 }, vibrato: 18, notes: `
        C#4 - - - - - D4 - | C#4 - - - - - . . | G4 - - - F#4 - - - | E4 - - - - - . . |
        C#4 - E4 - G4 - - - | F#4 - - - F4 - - - | E4 - D4 - C#4 - - - | C4 - - - C#4 - - -` },
      { inst: "saw", vol: 0.12, env: { a: 0.15, d: 0.6, s: 0.8, r: 0.4 }, detune: 9, notes: `
        C#2 - - - - - - - | C#2 - - - - - - - | G1 - - - - - - - | C#2 - - - - - - - |
        C#2 - - - - - - - | D2 - - - - - - - | A1 - - - - - - - | G#1 - - - - - - -` },
      { inst: "triangle", vol: 0.08, gate: 0.8, notes: arp(
        ["C#3 E3 G3", "C#3 E3 G3", "G2 Bb2 C#3", "C#3 E3 G3", "C#3 E3 G3", "D3 F3 G#3", "A2 C3 Eb3", "G#2 B2 D3"],
        "0 . . 1 . . 2 .") },
      { drum: true, vol: 0.45, notes: rep("b . h . . . h . | . . h . b . h .", 4) },
    ],
  },

  /* ================= 5階：藍の 部屋の 近く。心臓の 音と 低い うなり ================= */
  floor5: {
    bpm: 60, cutoff: 1700, echo: { time: 0.6, feedback: 0.5, mix: 0.32 },
    tracks: [
      { inst: "saw", vol: 0.09, env: { a: 0.3, d: 1, s: 0.9, r: 0.6 }, detune: 12, notes: `
        C2 - - - - - - - | C2 - - - - - - - | Db2 - - - - - - - | C2 - - - - - - - |
        C2 - - - - - - - | Gb1 - - - - - - - | F1 - - - - - - - | C2 - - - - - - -` },
      { inst: "triangle", vol: 0.14, env: { a: 0.25, d: 0.8, s: 0.8, r: 0.5 }, vibrato: 20, notes: `
        C4 - - - - - - - | Db4 - - - - - - - | B3 - - - - - - - | C4 - - - - - - - |
        Eb4 - - - - - - - | D4 - - - - - - - | Db4 - - - - - - - | C4 - - - - - - -` },
      { inst: "sine", vol: 0.05, env: { a: 0.005, d: 0.6, s: 0.1, r: 0.8 }, notes: `
        G5 . . . . . . . | . . . . . . . . | F#5 . . . . . . . | . . . . . . . . |
        G5 . . . Gb5 . . . | . . . . . . . . | F5 . . . . . . . | . . . . . . . .` },
      { drum: true, vol: 0.6, notes: "b . b . . . . ." },
    ],
  },

  /* ================= 戦闘（ふつうの 戦闘）：速く、せきたてる（イ短調） ================= */
  battle: {
    bpm: 150,
    tracks: [
      { inst: "square", vol: 0.065, env: { d: 0.15, s: 0.6 }, vibrato: 10, notes: `
        A4 - - E5 - - A5 - | G5 - F5 E5 D5 - E5 - | F5 - - C5 - - F5 - | G5 - - D5 - - B4 - |
        A4 - - E5 - - A5 - | C6 - B5 A5 F5 - A5 - | G#5 - - E5 - - B5 - | E5 - G#5 - B5 - E6 -` },
      { inst: "triangle", vol: 0.24, gate: 0.7, notes: pump(["A2", "A2", "F2", "G2", "A2", "F2", "E2", "E2"]) },
      { inst: "square", vol: 0.025, gate: 0.5, env: { d: 0.04, s: 0.3 }, div: 4, notes: arp(
        ["A4 C5 E5", "A4 C5 E5", "F4 A4 C5", "G4 B4 D5", "A4 C5 E5", "F4 A4 C5", "E4 G#4 B4", "E4 G#4 B4"],
        "0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1") },
      // 打楽器は なし（小さな スピーカーで バスドラムが「ポツっ」と 聞こえるため 外した）
    ],
  },

  /* ================= 戦闘2（1〜4階の ボス戦）：勇ましく、走る（ハ短調。16小節）。バスドラムは 小さな スピーカー 向きの d ================= */
  battle2: {
    bpm: 160,
    tracks: [
      { inst: "square", vol: 0.06, env: { d: 0.12, s: 0.65 }, vibrato: 9, notes: `
        C5 - G4 C5 Eb5 - D5 C5 | G5 - - - F5 Eb5 D5 Eb5 | C5 - Ab4 C5 Eb5 - F5 Eb5 | D5 - - - Bb4 - D5 - |
        C5 - G4 C5 Eb5 - G5 - | C6 - - - Bb5 Ab5 G5 Ab5 | F5 - - - Ab5 - C6 - | B5 - - - G5 - D5 - |
        Eb5 - - Eb5 Ab5 - - Ab5 | F5 - - F5 Bb5 - - Bb5 | G5 - Bb5 - D6 - Bb5 G5 | C6 - - - G5 - Eb5 - |
        Ab5 - G5 - F5 - Eb5 - | F5 - Eb5 - D5 - Bb4 - | B4 - D5 - G5 - F5 - | D5 - B4 - G4 - B4 -` },
      { inst: "triangle", vol: 0.24, gate: 0.7, notes: pump(
        ["C2", "C2", "Ab1", "Bb1", "C2", "C2", "F2", "G1", "Ab1", "Bb1", "G1", "C2", "Ab1", "Bb1", "G1", "G1"]) },
      { inst: "square", vol: 0.022, gate: 0.5, env: { d: 0.04, s: 0.3 }, div: 4, notes: arp(
        ["C4 Eb4 G4", "C4 Eb4 G4", "C4 Eb4 Ab4", "D4 F4 Bb4", "C4 Eb4 G4", "C4 Eb4 G4", "C4 F4 Ab4", "B3 D4 G4",
         "C4 Eb4 Ab4", "D4 F4 Bb4", "Bb3 D4 G4", "C4 Eb4 G4", "C4 Eb4 Ab4", "D4 F4 Bb4", "B3 D4 G4", "B3 D4 G4"],
        "0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1") },
      { drum: true, vol: 0.5, div: 4, notes:
        rep("d . h . s . h . d . h d s . h h", 7) + " | d . h . s . h . s . s s s s s s | " +
        rep("d . h . s . h . d . h d s . h h", 7) + " | d . s . d . s . s s s s s s s s" },
    ],
  },

  /* ================= 全滅：しずかで 悲しい 鎮魂の 曲（ニ短調。打楽器なし） ================= */
  requiem: {
    bpm: 66, cutoff: 4500, echo: { time: 0.42, feedback: 0.38, mix: 0.24 },
    tracks: [
      { inst: "triangle", vol: 0.16, env: { a: 0.04, d: 0.6, s: 0.6 }, vibrato: 6, notes: `
        D5 - - - C5 - A4 - | Bb4 - - - A4 - G4 - | F4 - - - G4 - A4 - | A4 - - - - - . . |
        D5 - - - F5 - E5 - | D5 - - - C#5 - - - | D5 - A4 - F4 - E4 - | D4 - - - - - . .` },
      { inst: "triangle", vol: 0.18, gate: 0.95, notes: `
        D3 - - - - - - - | G2 - - - - - - - | Bb2 - - - - - - - | A2 - - - - - - - |
        D3 - - - - - - - | A2 - - - - - - - | Bb2 - - - A2 - - - | D3 - - - - - - .` },
      { inst: "square", vol: 0.018, gate: 0.7, env: { a: 0.02, d: 0.3, s: 0.4 }, notes: arp(
        ["D4 F4 A4", "G3 Bb3 D4", "Bb3 D4 F4", "A3 C#4 E4", "D4 F4 A4", "A3 C#4 E4", "G3 Bb3 D4", "D4 F4 A4"],
        "0 . 1 . 2 . 1 .") },
    ],
  },

  /* ================= ボス戦（最上階の 藍）：重く、激しく（ホ・フリジア） ================= */
  boss: {
    bpm: 160, cutoff: 7000, echo: { time: 0.19, feedback: 0.2, mix: 0.1 },
    tracks: [
      { inst: "saw", vol: 0.05, env: { d: 0.2, s: 0.7 }, detune: 8, vibrato: 12, notes: `
        E5 - - - B4 - E5 - | F5 - - E5 - - D5 - | E5 - G5 - F5 - E5 - | D#5 - - - B4 - - - |
        E5 - - - G5 - B5 - | C6 - B5 - A5 - G5 - | F5 - E5 - D#5 - F#5 - | E5 - - - - - . .` },
      { inst: "saw", vol: 0.07, gate: 0.6, div: 4, notes: [
        "E2 E2 E3 E2 E2 E3 E2 F2", "E2 E2 E3 E2 E2 E3 E2 F2",
        "F2 F2 F3 F2 F2 F3 F2 E2", "E2 E2 E3 E2 B1 B1 B2 B1",
        "C2 C2 C3 C2 C2 C3 C2 D2", "A1 A1 A2 A1 A1 A2 A1 B1",
        "F1 F1 F2 F1 B1 B1 B2 B1", "E2 E2 E3 E2 E2 E3 F2 F#2",
      ].map(b => b + " " + b).join(" | ") },
      { drum: true, vol: 0.6, div: 4, notes: rep("k . h k s . h . k . h k s . h .", 3) + " | k . h k s . h . k . s . s s s s" },
    ],
  },
};
