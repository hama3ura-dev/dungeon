// BGM：曲は js/songs.js に 楽譜（文字）で 書いてあり、Web Audio で その場で 音を 作って 鳴らす（音声ファイルは 使わない）
//
//   playBgm("town")   … 曲を 切りかえる（同じ曲なら 何もしない）
//   setBgm(true/false) … 音の オン・オフ（localStorage に 覚える。効果音も いっしょに オン・オフ）
//   playSe("attack")   … 効果音（js/sounds.js）。BGM と 重ねて 鳴る
//
// ブラウザは 画面に さわるまで 音を 出せないので、最初の タップ・キー入力で 鳴りはじめる。

import { SONGS, midi } from "./songs.js";
import { SOUNDS } from "./sounds.js";

const PREF_KEY = "mygame-dungeon-bgm";
const MASTER_VOL = 0.55;
const SE_VOL = 1.0;     // 効果音の 音量（BGM に 対して 大きすぎたら 下げる）

/** 手元の 動作確認（localhost など）では、はじめは 音を 出さない（タイトルの BGM ボタンで オンに すれば 覚える） */
const TESTING = ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname);
let enabled = readPref();
let want = null;        // 今 鳴らしたい 曲の 名前
let ctx = null, master = null, noise = null;
let cur = null;         // 鳴っている 曲 { name, stop() }

function readPref() {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === null ? !TESTING : v !== "off";
  } catch { return !TESTING; }
}

export const bgmEnabled = () => enabled;

/** 動作確認用：今の 状態 */
export const bgmDebug = () => ({ state: ctx?.state ?? "none", playing: cur?.name ?? null, want, ctx, master, seLog: [...seLog] });
const seLog = [];       // 動作確認用：最近 鳴らした 効果音の 名前（20こまで）

/** 音の オン・オフ */
export function setBgm(on) {
  enabled = on;
  try { localStorage.setItem(PREF_KEY, on ? "on" : "off"); } catch { /* 保存できなくても 動く */ }
  if (!on) stopCurrent();
  else unlock();
}

/** 音が オンなのに、まだ 画面に さわって いないので 鳴らせない（ページを 読み込み直した 直後など） */
export const audioLocked = () => enabled && ctx?.state !== "running";

/** 今 鳴らしたい 曲の 名前（止めて いる ときは null） */
export const wantedBgm = () => want;

/** 曲を 切りかえる。name は SONGS の 名前（null で 止める） */
export function playBgm(name) {
  if (want === name) return;
  want = name;
  if (enabled && ctx?.state === "running") startWanted();
}

/* ---------- 効果音（BGM とは 別の 通り道。BGM を 鳴らしたまま 重ねられる） ---------- */
/** 効果音を 鳴らす。name は js/sounds.js の SOUNDS の 名前 */
export function playSe(name) {
  const se = SOUNDS[name];
  seLog.push(name); if (seLog.length > 20) seLog.shift();
  if (!enabled || !se || !makeCtx()) return;
  const go = () => {
    const t0 = ctx.currentTime + 0.01;
    for (const v of se) {
      if (v.seq) v.seq.notes.forEach((n, i) => voice({ ...v, note: n, t: (v.t ?? 0) + i * v.seq.step }, t0));
      else voice(v, t0);
    }
  };
  if (ctx.state === "running") go();
  else ctx.resume().then(go, () => {});
}

const toHz = x => typeof x === "number" ? x : midiToHz(midi(x));

/** 効果音の 部品を 1つ 鳴らす */
function voice(v, t0) {
  const t = t0 + (v.t ?? 0), dur = v.dur ?? 0.1;
  const a = v.a ?? 0.003, r = v.r ?? 0.05, vol = v.vol ?? 0.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.setValueAtTime(vol, t + Math.max(a, dur - r));
  g.gain.linearRampToValueAtTime(0, t + dur + r);
  g.connect(sfxBus);
  const end = t + dur + r + 0.05;

  if (v.wave === "noise") {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    let out = src;
    if (v.filter) {
      const f = ctx.createBiquadFilter();
      f.type = v.filter.type ?? "bandpass";
      f.frequency.setValueAtTime(v.filter.hz, t);
      if (v.filter.to) f.frequency.exponentialRampToValueAtTime(v.filter.to, t + dur);
      src.connect(f);
      out = f;
    }
    out.connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(end);
    return;
  }

  const o = ctx.createOscillator();
  o.type = WAVE[v.wave] ?? "square";
  const hz = toHz(v.note ?? v.hz ?? 440);
  o.frequency.setValueAtTime(hz, t);
  if (v.to != null) o.frequency.exponentialRampToValueAtTime(toHz(v.to), t + dur);
  if (v.vibrato) {
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 7;
    lg.gain.value = v.vibrato;
    lfo.connect(lg).connect(o.detune);
    lfo.start(t); lfo.stop(end);
  }
  o.connect(g);
  o.start(t);
  o.stop(end);
}

/* ---------- 音を 出せるように する（画面に さわったとき） ---------- */
let sfxBus = null;
function makeCtx() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = MASTER_VOL;
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = SE_VOL;
  sfxBus.connect(master);
  noise = makeNoise();
  return true;
}

function unlock() {
  if (!enabled || !makeCtx()) return;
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
  let wet = null;
  if (song.echo) {
    const d = ctx.createDelay(2), fb = ctx.createGain();
    wet = ctx.createGain();
    d.delayTime.value = song.echo.time;
    fb.gain.value = song.echo.feedback;
    wet.gain.value = song.echo.mix;
    lp.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(master);
    nodes.push(d, fb, wet);
  }

  const tracks = parseTracks(song);
  const tick16 = 60 / song.bpm / 4;
  let tick = 0, next = t0 + 0.08;

  const timer = setInterval(() => {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;   // 止まっていた分は 取りもどさない
    while (next < ctx.currentTime + 0.2) {
      playTick(tracks, tick, next, tick16, bus);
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
      if (wet) {                                         // こだまの 残りも 消す（次の 曲と まざらないように）
        wet.gain.cancelScheduledValues(t);
        wet.gain.setValueAtTime(wet.gain.value, t);
        wet.gain.linearRampToValueAtTime(0, t + 0.35);
      }
      setTimeout(() => nodes.forEach(n => n.disconnect()), 600);
    },
  };
}

function parseTracks(song) {
  return song.tracks.map(t => {
    const steps = t.notes.trim().split(/\s+/).filter(x => x !== "|");
    // loopFrom：前奏の 小節数。前奏は 1回だけ 鳴らし、そのあとは loopFrom 小節目から くり返す
    const loop = Math.min((song.loopFrom ?? 0) * 4 * (t.div ?? 2), steps.length - 1);
    return {
      ...t,
      steps,
      every: 4 / (t.div ?? 2),        // div：1拍を 何こに 分けるか（2 = 8分音符、4 = 16分音符）
      pos: k => k < steps.length ? k : loop + (k - loop) % (steps.length - loop),
    };
  });
}

/** 16分音符 1つ分の 音を 予約する */
function playTick(tracks, tick, time, tick16, bus) {
  for (const tr of tracks) {
    if (tick % tr.every) continue;
    const len = tr.steps.length;
    const k = tick / tr.every;
    const tok = tr.steps[tr.pos(k)];
    if (tok === "." || tok === "-") continue;
    let n = 1;                                               // うしろの「-」の数だけ のばす
    while (n < len && tr.steps[tr.pos(k + n)] === "-") n++;
    const dur = n * tr.every * tick16;
    if (tr.drum) drum(tok, time, tr.vol ?? 1, bus);
    else for (const note of tok.split("+")) tone(tr, midiToHz(midi(note)), time, dur, bus);   // 「C4+E4」で 和音
  }
}

/**
 * 動作確認用：曲を 音を 出さずに 録音して 波形（AudioBuffer）を 返す。
 * only：鳴らす トラックの 番号の 配列（省略で 全部）。ポツっ などの 雑音の 出どころ 探しに 使う
 */
export async function renderSong(name, sec = 8, only = null) {
  const song = SONGS[name];
  const sr = 44100;
  const off = new OfflineAudioContext(1, Math.ceil(sr * sec), sr);
  const keep = { ctx, master, noise };
  ctx = off;
  master = off.createGain();
  master.gain.value = MASTER_VOL;
  master.connect(off.destination);
  noise = makeNoise();
  try {
    const bus = off.createGain();
    const lp = off.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = song.cutoff ?? 12000;
    bus.connect(lp).connect(master);
    if (song.echo) {
      const d = off.createDelay(2), fb = off.createGain(), wet = off.createGain();
      d.delayTime.value = song.echo.time; fb.gain.value = song.echo.feedback; wet.gain.value = song.echo.mix;
      lp.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(master);
    }
    const tracks = parseTracks(song).filter((_, i) => !only || only.includes(i));
    const tick16 = 60 / song.bpm / 4;
    for (let tick = 0, t = 0.05; t < sec; tick++, t += tick16) playTick(tracks, tick, t, tick16, bus);
  } finally {
    ({ ctx, master, noise } = keep);
  }
  return off.startRendering();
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
  const off = end + (r / 3) * 14 + 0.02;                // 十分に 消えてから 止める（早く 止めると「ポツ」と 鳴る）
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
      lfo.start(t); lfo.stop(off);
    }
    o.connect(detunes.length > 1 ? scaled(g, 0.6) : g);
    o.start(t);
    o.stop(off);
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

/** 打楽器：d ゲーム機風の バスドラム / k バスドラム / s スネア / h ハイハット / o 長めのハイハット / b 低い どーん（心臓の音） */
function drum(kind, t, vol, out) {
  if (kind === "d") {                                   // 昔の ゲーム機 風の バスドラム「ドッ」（小さな スピーカーでも 聞こえる 高さ）
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.07);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.8 * vol, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    g.gain.linearRampToValueAtTime(0, t + 0.14);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 0.16);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    src.buffer = noise;
    f.type = "lowpass"; f.frequency.value = 1200;
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.3 * vol, t + 0.002);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    ng.gain.linearRampToValueAtTime(0, t + 0.04);
    src.connect(f).connect(ng).connect(out);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.05);
    return;
  }
  if (kind === "k" || kind === "b") {
    const long = kind === "b";
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(long ? 80 : 150, t);
    o.frequency.exponentialRampToValueAtTime(long ? 32 : 45, t + (long ? 0.35 : 0.12));
    const fall = t + (long ? 0.9 : 0.3);
    g.gain.setValueAtTime(0.9 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, fall);
    g.gain.linearRampToValueAtTime(0, fall + 0.01);     // 完全に 0 に してから 止める（止めた 瞬間の「ポツ」を 防ぐ）
    o.connect(g).connect(out);
    o.start(t); o.stop(fall + 0.03);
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
  g.gain.linearRampToValueAtTime(0, t + len + 0.01);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.03);
  if (kind === "s") {                                   // スネアの 胴の音
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = 190;
    og.gain.setValueAtTime(0.3 * vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    og.gain.linearRampToValueAtTime(0, t + 0.09);
    o.connect(og).connect(out);
    o.start(t); o.stop(t + 0.11);
  }
}
