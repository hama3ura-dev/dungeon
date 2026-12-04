// BGM：曲は js/songs.js に 楽譜（文字）で 書いてあり、Web Audio で その場で 音を 作って 鳴らす（音声ファイルは 使わない）
//
//   playBgm("town")   … 曲を 切りかえる（同じ曲なら 何もしない）
//   setBgm(true/false) … 音の オン・オフ（localStorage に 覚える）
//
// ブラウザは 画面に さわるまで 音を 出せないので、最初の タップ・キー入力で 鳴りはじめる。

import { SONGS, midi } from "./songs.js";

const PREF_KEY = "mygame-dungeon-bgm";
const MASTER_VOL = 0.55;

let enabled = readPref();
let want = null;        // 今 鳴らしたい 曲の 名前
let ctx = null, master = null, noise = null;
let cur = null;         // 鳴っている 曲 { name, stop() }

function readPref() {
  try { return localStorage.getItem(PREF_KEY) !== "off"; } catch { return true; }
}

export const bgmEnabled = () => enabled;

/** 動作確認用：今の 状態 */
export const bgmDebug = () => ({ state: ctx?.state ?? "none", playing: cur?.name ?? null, want, ctx, master });

/** 音の オン・オフ */
export function setBgm(on) {
  enabled = on;
  try { localStorage.setItem(PREF_KEY, on ? "on" : "off"); } catch { /* 保存できなくても 動く */ }
  if (!on) stopCurrent();
  else unlock();
}

/** 曲を 切りかえる。name は SONGS の 名前（null で 止める） */
export function playBgm(name) {
  if (want === name) return;
  want = name;
  if (enabled && ctx?.state === "running") startWanted();
}

/* ---------- 音を 出せるように する（画面に さわったとき） ---------- */
function unlock() {
  if (!enabled) return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = MASTER_VOL;
    master.connect(ctx.destination);
    noise = makeNoise();
  }
  if (ctx.state === "running") startWanted();
  else ctx.resume().then(startWanted, () => {});
}
for (const ev of ["pointerdown", "keydown", "touchend"]) addEventListener(ev, unlock, { capture: true, passive: true });

// 別の タブや アプリに 移ったら 止めて、もどったら 続きから
document.addEventListener("visibilitychange", () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else if (enabled) ctx.resume().then(startWanted, () => {});
});

function startWanted() {
  if (!enabled || !ctx || ctx.state !== "running") return;
  if (cur?.name === want) return;
  stopCurrent();
  if (want && SONGS[want]) cur = startSong(want);
}

function stopCurrent() {
  cur?.stop();
  cur = null;
}

/* ---------- 曲を 鳴らす（16分音符 ごとに 少し 先まで 予約していく） ---------- */
function startSong(name) {
  const song = SONGS[name];
  const t0 = ctx.currentTime;

  // 曲ごとの 音の通り道：bus → こもらせる（lowpass）→ master、こだま（delay）も まぜる
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0, t0);
  bus.gain.linearRampToValueAtTime(1, t0 + 0.6);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = song.cutoff ?? 12000;
  bus.connect(lp).connect(master);
  const nodes = [bus, lp];
  if (song.echo) {
    const d = ctx.createDelay(2), fb = ctx.createGain(), wet = ctx.createGain();
    d.delayTime.value = song.echo.time;
    fb.gain.value = song.echo.feedback;
    wet.gain.value = song.echo.mix;
    lp.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(master);
    nodes.push(d, fb, wet);
  }

  const tracks = song.tracks.map(t => ({
    ...t,
    steps: t.notes.trim().split(/\s+/).filter(x => x !== "|"),
    every: 4 / (t.div ?? 2),          // div：1拍を 何こに 分けるか（2 = 8分音符、4 = 16分音符）
  }));
  const tick16 = 60 / song.bpm / 4;
  let tick = 0, next = t0 + 0.08;

  const timer = setInterval(() => {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;   // 止まっていた分は 取りもどさない
    while (next < ctx.currentTime + 0.2) {
      for (const tr of tracks) {
        if (tick % tr.every) continue;
        const len = tr.steps.length;
        const i = (tick / tr.every) % len;
        const tok = tr.steps[i];
        if (tok === "." || tok === "-") continue;
        let n = 1;                                               // うしろの「-」の数だけ のばす
        while (n < len && tr.steps[(i + n) % len] === "-") n++;
        const dur = n * tr.every * tick16;
        if (tr.drum) drum(tok, next, tr.vol ?? 1, bus);
        else for (const note of tok.split("+")) tone(tr, midiToHz(midi(note)), next, dur, bus);   // 「C4+E4」で 和音
      }
      tick++;
      next += tick16;
    }
  }, 30);

  return {
    name,
    stop() {
      clearInterval(timer);
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + 0.35);
      setTimeout(() => nodes.forEach(n => n.disconnect()), 3000);
    },
  };
}

const midiToHz = m => 440 * 2 ** ((m - 69) / 12);

/* ---------- 楽器 ---------- */
const WAVE = { square: "square", triangle: "triangle", saw: "sawtooth", sine: "sine" };

function tone(tr, hz, t, dur, out) {
  const { a = 0.005, d = 0.1, s = 0.7, r = 0.06 } = tr.env ?? {};
  const v = tr.vol ?? 0.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.setTargetAtTime(v * s, t + a, d / 3);
  const end = t + Math.max(dur * (tr.gate ?? 0.92), a + 0.01);
  g.gain.setTargetAtTime(0, end, r / 3);
  g.connect(out);

  const detunes = tr.detune ? [-tr.detune, tr.detune] : [0];
  for (const cents of detunes) {
    const o = ctx.createOscillator();
    o.type = WAVE[tr.inst] ?? "square";
    o.frequency.value = hz;
    o.detune.value = cents;
    if (tr.vibrato) {                                   // ゆれ（長い音だけ）
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(tr.vibrato, t + 0.35);
      lfo.connect(lg).connect(o.detune);
      lfo.start(t); lfo.stop(end + r + 0.1);
    }
    o.connect(detunes.length > 1 ? scaled(g, 0.6) : g);
    o.start(t);
    o.stop(end + r + 0.1);
  }
}

function scaled(dest, k) {
  const g = ctx.createGain();
  g.gain.value = k;
  g.connect(dest);
  return g;
}

function makeNoise() {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  return buf;
}

/** 打楽器：k バスドラム / s スネア / h ハイハット / o 長めのハイハット / b 低い どーん（心臓の音） */
function drum(kind, t, vol, out) {
  if (kind === "k" || kind === "b") {
    const long = kind === "b";
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(long ? 80 : 150, t);
    o.frequency.exponentialRampToValueAtTime(long ? 32 : 45, t + (long ? 0.35 : 0.12));
    g.gain.setValueAtTime(0.9 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (long ? 0.9 : 0.3));
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 1);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter(), g = ctx.createGain();
  const len = kind === "s" ? 0.14 : kind === "o" ? 0.22 : 0.04;
  if (kind === "s") { f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.7; }
  else { f.type = "highpass"; f.frequency.value = 7000; }
  g.gain.setValueAtTime((kind === "s" ? 0.45 : 0.16) * vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.02);
  if (kind === "s") {                                   // スネアの 胴の音
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = 190;
    og.gain.setValueAtTime(0.3 * vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(og).connect(out);
    o.start(t); o.stop(t + 0.1);
  }
}
