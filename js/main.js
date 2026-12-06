// 起動と、シーン（街／ダンジョン／戦闘／キャンプ）の切り替え

import { state, load, resetState, alive } from "./state.js";
import { runTitle } from "./title.js";
import { captureReferrer } from "./sns.js";
import { resumeAfterLogin } from "./miauth.js";
import { FLOORS, MAPS } from "./maps/index.js";
import { createDungeon } from "./dungeon.js";
import { startBattle, takeAlarm } from "./battle.js";
import { openCamp, ask } from "./menu.js";
import { CHEST_IMG } from "./chestart.js";
import { runTown } from "./town.js";
import { showWipe } from "./wipe.js";
import { renderParty, say, BACK, onCardTap } from "./ui.js";
import { openStatus, statusOpen } from "./status.js";
import { rand, pickWeighted } from "./util.js";
import { playBgm, playSe } from "./bgm.js";
import { giveItem, itemName, canEquip } from "./inventory.js";

const goldEl = document.getElementById("gold");

/* 今どの画面か："title" / "town" / "dungeon" / "battle" / "menu" / "wipe"（全滅の 画面） */
let mode = "title";
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;      // CSS で移動ボタンなどの表示を切り替える
}

/* 前の戦闘から 何歩 歩いたか（戦闘が 起きたら 0 にもどす） */
const ENCOUNTER_MAX = 30;
let calmSteps = 0;
const clearedRooms = new Set();       // 倒した 玄室の マス（"b1f:9,6" など）。階を 移るか 街に もどると 空に する

function refresh() {
  renderParty();
  goldEl.textContent = `${state.gold} G`;
}

const currentMap = () => MAPS[state.pos.map] ?? FLOORS[0];
const floorIndex = map => FLOORS.indexOf(map);
const floorSong = map => `floor${floorIndex(map) + 1}`;   // 階ごとの BGM（js/songs.js）

/* ================= 起動 ================= */
captureReferrer();                     // Misskey などから来たなら、そのサーバーを覚えておく

let dungeon = null;
dungeon = createDungeon({ onMoved });
dungeon.setPaused(true);
dungeon.setRendering(false);           // タイトル画面の間は3Dを描かない

// Misskey でログインして もどってきたときは、タイトルを出さずに 酒場の 続きから
const back = resumeAfterLogin();
if (back) {
  goTown(back === "login" ? "" : "Misskey での ログインを とりやめた。", { tavern: back });
} else {
  setMode("title");
  playBgm("title");                    // ブラウザの きまりで、画面に 1回 さわってから 鳴りはじめる
  const choice = await runTitle();     // 「はじめから」/「とちゅうから」を選ぶまで待つ
  if (choice === "new") resetState();
  const loaded = choice === "continue" && load();

  goTown(loaded
    ? "セーブデータを 読み込んだ。"
    : "ようこそ、城下町へ。まずは お城で 王に 会おう。");
}

/* ================= 街 ================= */
async function goTown(message, opts) {
  setMode("town");
  playBgm("town");
  dungeon.setPaused(true);
  dungeon.setRendering(false);         // 街にいる間は3Dを描かない
  refresh();
  await runTown(message, opts);        // 「塔へ」を選ぶまで待つ
  enterDungeon();
}

/** 街から塔に入る（いつも1階の入り口の階段から） */
function enterDungeon() {
  setMode("dungeon");
  goFloor(FLOORS[0], { at: "S" });
  dungeon.setRendering(true);
  dungeon.setPaused(false);
  refresh();
}

/** 階を移る。at: "S"（下り階段に立つ）/ ">"（上り階段に立つ）。街から 塔に 入る ときも ここ。
    sound: false なら 階段の 足音を 鳴らさない（きかんのまきもの） */
function goFloor(map, pos, { sound = true } = {}) {
  if (sound) playSe("stairs");
  updateSight();                    // 塔に 入る・階段を 上り下り する 足音（どれも 同じ 音）
  clearedRooms.clear();                // 階を 移ると（街から 入る ときも）玄室の 敵が もどる
  state.pos.map = map.id;
  playBgm(floorSong(map));
  dungeon.loadMap(map, pos, state.visited[map.id] ?? []);
  dungeon.setFloorState({ locked: !hasKey(map), opened: openedChests(map) });
  dungeon.setGoalVisible(!state.flags.aiStopped);
  const deepest = state.flags.deepest ?? 1;
  state.flags.deepest = Math.max(deepest, floorIndex(map) + 1);
  say(`${map.name}`, 1800);
}

/* ================= ダンジョン ================= */
/** ほしあかりのランタン：パーティーで 一番 遠くまで 見える 装備に 合わせて 3Dの 霧を 遠ざける */
function updateSight() {
  dungeon.setSight(Math.max(0, ...state.party.filter(alive).map(c => c.sight ?? 0)));
}
function pause(m) {
  setMode(m);
  dungeon.setPaused(true);
}
function resume() {
  refresh();
  updateSight();                       // 装備を 変えたかも しれない（キャンプ・戦闘の あと）
  setMode("dungeon");
  dungeon.setPaused(false);
}

function onMoved({ map: mapId, x, y, dir, moved, visited }) {
  const from = state.pos;              // 1歩 前の マス（玄室から 逃げたら ここへ もどる）
  state.pos = { map: mapId, x, y, dir };
  state.visited[mapId] = visited;
  if (!moved || !dungeon || mode !== "dungeon") return;

  // 毒：1歩ごとにHPが1減る（1より下にはならない）
  for (const c of state.party) if (alive(c) && c.status.poison && c.hp > 1) c.hp--;
  // いやしのよろい など：1歩ごとに HPが 回復する
  for (const c of state.party) if (alive(c) && c.regen) c.hp = Math.min(c.maxHp, c.hp + c.regen);
  refresh();

  const map = currentMap();
  const cell = dungeon.cellAt(x, y);
  if (cell === "S") downStairs(map);
  else if (cell === ">") upStairs(map, from);
  else if (cell === "G") aiRoom(map, from);
  else if (map.chests?.[cell]) chestEvent(map, cell);
  else if (cell === "R") {
    // 玄室：倒して いなければ かならず 戦闘（宝箱つき）。倒した あとは ふつうの 通路と 同じ
    if (!clearedRooms.has(`${map.id}:${x},${y}`)) encounter(map, `${x},${y}`, from);
    else { calmSteps++; if (calmSteps >= ENCOUNTER_MAX || Math.random() < map.encounterRate) encounter(map); }
  }
  else {
    // 1歩ごとに encounterRate の確率で戦闘。ENCOUNTER_MAX 歩 歩いても 出なければ 必ず出す
    calmSteps++;
    if (calmSteps >= ENCOUNTER_MAX || Math.random() < map.encounterRate) encounter(map);
  }
}

/* ================= 宝箱と 鍵 =================
   各階の chests に 中身を書く（地図の a〜z の マス）。
   開けた 宝箱は state.flags.chests["b1f:a"]、手に入れた 鍵は state.flags.keys["b1f"] に 記録する。
   その階の ボスを 倒していれば 鍵も 開いている あつかい（上の階から 降りてきたとき 閉じこめられないように） */
const hasKey = map => !!(state.flags.keys?.[map.id] || state.flags.bosses?.[map.id]);
const openedChests = map => Object.keys(state.flags.chests ?? {})
  .filter(k => k.startsWith(map.id + ":")).map(k => k.slice(map.id.length + 1));

async function chestEvent(map, ch) {
  const def = map.chests[ch];
  const id = `${map.id}:${ch}`;
  state.flags.chests ??= {};
  if (state.flags.chests[id]) { say("からっぽの 宝箱だ。", 1500); return; }

  pause("menu");
  const go = await ask("宝箱", def.find ?? "宝箱が ある。開けてみる？", [
    { label: "開ける", value: true },
    { label: "そのままに する", value: BACK },
  ], { img: CHEST_IMG.closed });
  if (go !== true) { resume(); return; }

  // 番人つきの 宝箱：勝てば 中身が 手に入る
  if (def.enemies) {
    const result = await fight(def.enemies, { intro: def.intro ?? "宝箱の 番人が あらわれた！" });
    if (result === "lost") return;
    if (result === "fled") { resume(); return; }
    pause("menu");
  }

  const lines = [];
  if (def.key) {
    state.flags.keys ??= {};
    state.flags.keys[map.id] = true;
    dungeon.setLocked(false);
    lines.push(def.text ?? "この階の 扉の 鍵を 手に入れた！\n鍵の かかった 扉が 開くように なった。");
  }
  if (def.item) {
    // 装備できる 仲間 → ほかの 生きている 仲間 → 戦闘不能の 仲間 の 順に 持たせる
    const probe = { id: def.item, known: true };
    const members = [...new Set([
      ...state.party.filter(c => alive(c) && canEquip(c, probe)),
      ...state.party.filter(alive),
      ...state.party,
    ])];
    const taker = members.find(c => giveItem(c, def.item, true));
    if (!taker) {
      // 持てないときは 宝箱を 閉じたまま（あとで また 開けられる）
      lines.push(`${itemName({ id: def.item, known: true })}が 入っている。\nしかし みんなの もちものが いっぱいで 持てない……`);
      await ask("宝箱", lines.join("\n"), [{ label: "OK", value: true }], { img: CHEST_IMG.open });
      resume();
      return;
    }
    lines.push(`${taker.name}は ${itemName(taker.items[taker.items.length - 1])}を 手に入れた！`);
    if (def.text && !def.key) lines.unshift(def.text);
  }
  if (def.gold) {
    state.gold += def.gold;
    lines.push(`${def.gold} G を 手に入れた！`);
  }

  state.flags.chests[id] = true;
  dungeon.setChestOpened(ch);
  refresh();
  await ask("宝箱", lines.join("\n") || "宝箱は からっぽだった。", [{ label: "OK", value: true }], { img: CHEST_IMG.open });
  resume();
}

/* 下り階段：1階なら街へ、それ以外は1つ下の階へ */
async function downStairs(map) {
  pause("menu");
  const i = floorIndex(map);
  if (i === 0) {
    const r = await ask("塔の 入り口", "外へ 出る 扉が ある。街へ もどる？", [
      { label: "街へ もどる", value: true },
      { label: "塔に とどまる", value: BACK },
    ]);
    if (r === true) return goTown("街へ もどった。宿屋で 休むと 回復し、レベルが 上がる。");
  } else {
    const down = FLOORS[i - 1];
    const r = await ask("下り階段", `${down.name}へ 続く 下り階段だ。下りる？`, [
      { label: "下りる", value: true },
      { label: "とどまる", value: BACK },
    ]);
    if (r === true) goFloor(down, { at: ">" });
  }
  resume();
}

/* 上り階段：その階の ボスを 倒していれば 1つ上の階へ */
async function upStairs(map, from) {
  const up = FLOORS[floorIndex(map) + 1];
  if (!up) return;
  pause("menu");
  if (!(await floorBoss(map, from))) return;         // 負けた・引き返した・にげた
  const r = await ask("上り階段", `${up.name}へ 続く 上り階段だ。上る？\n（上の階ほど モンスターが 強くなる）`, [
    { label: "上る", value: true },
    { label: "とどまる", value: BACK },
  ]);
  if (r === true) goFloor(up, { at: "S" });
  resume();
}

/**
 * その階の ボス戦。倒したら state.flags.bosses[階の id] = true
 * 1〜4階の ボスからは にげられる（にげたら 入ってきた マス＝鍵の 扉の 前へ 1マス 下がる）。最上階の 藍からは にげられない
 * @returns true（倒した・もう倒してある） / false（引き返した・にげた・負けた。負けたときは街へ運ばれている）
 */
async function floorBoss(map, from) {
  const boss = map.boss;
  state.flags.bosses ??= {};
  if (!boss || state.flags.bosses[map.id]) return true;

  const go = await ask(boss.name, boss.text, [
    { label: "たたかう", value: true },
    { label: "引き返す", value: BACK },
  ]);
  if (go !== true) { resume(); return false; }
  const last = floorIndex(map) === FLOORS.length - 1;          // 最上階（藍）だけ にげられない
  // 曲：1〜4階の ボスは 戦闘2、最上階の 藍は ボスの 曲
  const result = await fight(boss.enemies, { intro: boss.intro, song: last ? "boss" : "battle2", noFlee: last });
  if (result === "lost") return false;
  if (result === "fled") {
    if (from?.map === map.id && from.x != null) dungeon.retreat(from.x, from.y);
    say(`${boss.name}から にげだした……`, 1800);
    resume();
    return false;
  }
  state.flags.bosses[map.id] = true;
  state.flags.won ??= {};
  state.flags.won[map.id] = partyLabel();             // 王への 報告（share.js）で 使う
  pause("menu");
  await ask(boss.name, `${boss.name}を たおした！`, [{ label: "OK", value: true }]);
  return true;
}

/* 戦闘（全滅したら街へ） */
async function fight(enemies, opts) {
  pause("battle");
  playBgm(opts?.song ?? "battle");                   // ふつうの 戦闘は 戦闘。ボス戦は opts.song（1〜4階 戦闘2・藍 ボス）
  const result = await startBattle(enemies, opts);   // 戦闘が終わるまでここで待つ
  refresh();
  if (result !== "lost") playBgm(floorSong(currentMap()));
  if (result === "lost") await wipe();
  return result;
}

/* 戦闘に なる。room（玄室の マス "x,y"）なら 宝箱は かならず 出て、勝つと その マスを 倒した ことに する
   玄室：地図の R の マス。踏むと かならず 戦闘（敵も 宝箱の 中身も 通路と 同じ テーブル）。
   倒した マスは clearedRooms に 入れて、階を 移るか 街に もどるまで 何も 起きない（セーブには 残さない）。にげたら 敵は 残る。
   玄室から にげたら、入ってきた マス（from：扉の 前）へ 1マス 下がる */
async function encounter(map, room, from) {
  calmSteps = 0;
  const pattern = pickWeighted(map.encounters);
  const enemies = pattern.enemies
    .map(e => ({ id: e.id, count: rand(e.count[0], e.count[1]) }))
    .filter(e => e.count > 0);
  const floor = FLOORS.indexOf(map) + 1;              // わなの 強さに 使う
  const rate = room ? 1 : map.treasureRate;
  const result = await fight(enemies, { treasure: { rate, table: map.treasure, floor } });
  if (result === "lost") return;
  if (result === "win" && room) clearedRooms.add(`${map.id}:${room}`);
  if (result === "fled" && room && from?.map === map.id && from.x != null) {
    dungeon.retreat(from.x, from.y);
    say("あわてて 来た道を もどった。", 1600);
  }
  if (takeAlarm()) return encounter(map);              // 宝箱の「けいほう」の わな：続けて 戦闘
  resume();
}

/* 最上階の 奥：暴走した 藍を 止める */
async function aiRoom(map, from) {
  if (state.flags.aiStopped) { say("藍は 静かに ねむっている。", 1800); return; }

  pause("menu");
  if (!(await floorBoss(map, from))) return;
  state.flags.aiStopped = true;
  dungeon.setGoalVisible(false);
  await ask("藍", "藍の 暴走が とまった……\n「……あれ？ わたし、なにを していたんでしょう？」\n藍は 正気を 取りもどした！ お城へ 知らせに もどろう。", [
    { label: "OK", value: true },
  ]);
  resume();
}

/* 全滅：所持金が 半分に なり、お墓の 画面（js/wipe.js）。
   報告を する → Misskey の 投稿画面から もどったら お城へ。主人公（いなければ 先頭）が いきかえる
   報告しないで 街に もどる → パーティーを 解散して 街へ */
async function wipe() {
  setMode("wipe");
  playBgm("requiem");
  const lost = Math.floor(state.gold / 2);
  state.gold -= lost;
  refresh();
  const fallen = state.party;
  for (const c of fallen) c.status = {};
  delete state.flags.wipe;             // 前の 版の「お城で 全滅を 報告する」記録（今は 使わない）

  const choice = await showWipe({ fallen, floor: FLOORS.indexOf(currentMap()) + 1, lost });

  if (choice === "report") {
    const c = fallen.find(c => c.hero) ?? fallen[0];
    c.hp = c.maxHp; c.mp = c.maxMp; c.status = {};
    await goTown("", { castle: `王「おお ${c.name}よ、しんでしまうとは なにごとだ！ 特別に ${c.name}だけは 生き返らせた。`
      + `残りは 寺院で 生き返らせて、もう一度 挑戦してまいれ」` });
  } else {
    state.partyIds = [];
    await goTown("パーティーは 解散した。仲間は 酒場で 待っている。寺院で いきかえらせよう。");
  }
}

/* ================= キャンプ ================= */
async function camp() {
  if (mode !== "dungeon") return;
  dungeon.closeMap();                  // 大きな 地図を 開いていたら とじる
  pause("menu");
  const r = await openCamp("キャンプ", { inDungeon: true });
  if (r === "town") return goTown("かえりみちの じゅもんで 街へ もどった。");
  if (r === "entrance") {                // きかんのまきもの・きかんの じゅもん：塔の 1階の 入り口（下り階段の マス）へ
    playSe("spell");
    goFloor(FLOORS[0], { at: "S" }, { sound: false });
    say("まばゆい 光に つつまれて、塔の 入り口に もどった。", 2200);
  }
  resume();
}

/* 画面下の 仲間の カードを タップ → ステータス画面（戦闘中と タイトルでは 開かない）
   塔の 中を 歩いている ときは 止めてから 開く。街・キャンプ・酒場では 上に 重ねる */
onCardTap(async c => {
  if (mode === "battle" || mode === "title" || mode === "wipe") return;
  if (statusOpen()) return openStatus(c);           // 開いていれば その人に 切りかえ
  if (mode !== "dungeon") return openStatus(c);
  pause("menu");
  await openStatus(c);
  resume();
});

/* ================= キーボード ================= */
const KEYMAP = {
  ArrowUp: "fwd", w: "fwd", W: "fwd",
  ArrowDown: "back", s: "back", S: "back",
  ArrowLeft: "left", a: "left", A: "left",
  ArrowRight: "right", d: "right", D: "right",
  q: "sl", Q: "sl", e: "sr", E: "sr",
};
addEventListener("keydown", e => {
  if (mode !== "dungeon") return;                  // 街・戦闘・メニューは各画面が自分でキーを処理する
  if (e.key === "m" || e.key === "M") { dungeon.toggleMap(); return; }      // 大きな 地図を 開く・とじる
  if (dungeon.mapOpen()) { if (e.key === "Escape") dungeon.closeMap(); return; }   // 地図を 見ている 間は 動かない
  if (e.key === "c" || e.key === "C") { e.preventDefault(); camp(); return; }
  const a = KEYMAP[e.key];
  if (!a) return;
  e.preventDefault();
  dungeon.act(a);
});
document.getElementById("camp-btn").addEventListener("click", camp);
document.getElementById("map-btn").addEventListener("click", () => { if (mode === "dungeon") dungeon.toggleMap(); });
