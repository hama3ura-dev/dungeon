// BGM の 楽譜（すべて この ゲームの ための オリジナル曲）
//
// 書き方：空白で 区切った 1つ が 1マス。「|」は 小節の 区切り（読みやすくする だけ）
//   C4 / F#3 / Bb2 … 音（数字は オクターブ）。「C4+E4」で 和音
//   -  … 前の 音を のばす　　.  … 休み
//   打楽器（drum: true）：k バスドラム / s スネア / h ハイハット / o 長めのハイハット / b 低い どーん
// div：1拍を 何マスに 分けるか（2 = 8分音符、4 = 16分音符）。トラックごとに 長さが ちがっても よい（それぞれ くり返す）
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
  /* ================= 街：明るく のんびり（ハ長調） ================= */
  town: {
    bpm: 112,
    tracks: [
      { inst: "square", vol: 0.07, env: { d: 0.2, s: 0.5 }, vibrato: 8, notes: `
        C5 - E5 G5 A5 - G5 E5 | F5 - E5 D5 C5 - - . | D5 - E5 F5 G5 - A5 G5 | E5 - - - D5 - - . |
        C5 - E5 G5 A5 - C6 A5 | G5 - E5 C5 D5 - E5 F5 | E5 - D5 C5 A4 - B4 D5 | C5 - - - - - . .` },
      { inst: "triangle", vol: 0.2, gate: 0.8, notes: `
        C3 . G3 . C4 . G3 . | F2 . C3 . F3 . A3 . | D3 . A3 . G2 . D3 . | C3 . G3 . G2 . B2 . |
        C3 . G3 . A2 . E3 . | G2 . D3 . C3 . G3 . | A2 . E3 . G2 . D3 . | C3 . G3 . C3 - - .` },
      { inst: "square", vol: 0.025, gate: 0.5, env: { d: 0.05, s: 0.3 }, notes: arp(
        ["E4 G4 C5", "F4 A4 C5", "F4 A4 D5", "E4 G4 C5", "E4 G4 C5", "D4 G4 B4", "E4 A4 C5", "E4 G4 C5"],
        ". 0 1 2 . 0 1 2") },
      { drum: true, vol: 0.5, notes: rep("k . h . s . h h", 7) + " | k . h . s . s s" },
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

  /* ================= 戦闘：速く、せきたてる（イ短調） ================= */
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
      { drum: true, vol: 0.55, div: 4, notes: rep("k . h . s . h . k k h . s . h h", 7) + " | k . s . s . s . s s s s s s s s" },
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

  /* ================= ボス戦：重く、激しく（ホ・フリジア） ================= */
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
