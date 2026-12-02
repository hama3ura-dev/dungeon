// 起動と、シーン（街／ダンジョン／戦闘／キャンプ）の切り替え

import { state, load, resetState, alive, hasOrb } from "./state.js";
import { runTitle } from "./title.js";
import { captureReferrer } from "./sns.js";
import { FLOORS, MAPS } from "./maps/index.js";
import { createDungeon } from "./dungeon.js";
import { startBattle } from "./battle.js";
import { openCamp, ask } from "./menu.js";
import { runTown } from "./town.js";
import { giveItem } from "./inventory.js";
import { renderParty, say, BACK } from "./ui.js";
import { rand, pickWeighted } from "./util.js";

const goldEl = document.getElementById("gold");

/* 今どの画面か："title" / "town" / "dungeon" / "battle" / "menu" */
let mode = "title";
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;      // CSS で移動ボタンなどの表示を切り替える
}

function refresh() {
  renderParty();
  goldEl.textContent = `${state.gold} G`;
}

const currentMap = () => MAPS[state.pos.map] ?? FLOORS[0];
const floorIndex = map => FLOORS.indexOf(map);

/* ================= 起動 ================= */
captureReferrer();                     // Misskey などから来たなら、そのサーバーを覚えておく

let dungeon = null;
dungeon = createDungeon({ onMoved });
dungeon.setPaused(true);
dungeon.setRendering(false);           // タイトル画面の間は3Dを描かない

setMode("title");
const choice = await runTitle();       // 「はじめから」/「とちゅうから」を選ぶまで待つ
if (choice === "new") resetState();
const loaded = choice === "continue" && load();

goTown(loaded
  ? "セーブデータを 読み込んだ。"
  : "ようこそ、城下町へ。まずは 酒場で 仲間を 召喚しよう。");

/* ================= 街 ================= */
async function goTown(message) {
  setMode("town");
  dungeon.setPaused(true);
  dungeon.setRendering(false);         // 街にいる間は3Dを描かない
  refresh();
  await runTown(message);              // 「迷宮へ」を選ぶまで待つ
  enterDungeon();
}

/** 街から迷宮に入る（いつも地下1階の階段から） */
function enterDungeon() {
  setMode("dungeon");
  goFloor(FLOORS[0], { at: "S" });
  dungeon.setRendering(true);
  dungeon.setPaused(false);
  refresh();
}

/** 階を移る。at: "S"（上り階段に立つ）/ ">"（下り階段に立つ） */
function goFloor(map, pos) {
  state.pos.map = map.id;
  dungeon.loadMap(map, pos, state.visited[map.id] ?? []);
  dungeon.setGoalVisible(!hasOrb() && !state.flags.cleared);
  const deepest = state.flags.deepest ?? 1;
  state.flags.deepest = Math.max(deepest, floorIndex(map) + 1);
  say(`${map.name}`, 1800);
}

/* ================= ダンジョン ================= */
function pause(m) {
  setMode(m);
  dungeon.setPaused(true);
}
function resume() {
  refresh();
  setMode("dungeon");
  dungeon.setPaused(false);
}

function onMoved({ map: mapId, x, y, dir, moved, visited }) {
  state.pos = { map: mapId, x, y, dir };
  state.visited[mapId] = visited;
  if (!moved || !dungeon || mode !== "dungeon") return;

  // 毒：1歩ごとにHPが1減る（1より下にはならない）
  for (const c of state.party) if (alive(c) && c.status.poison && c.hp > 1) c.hp--;
  refresh();

  const map = currentMap();
  const cell = dungeon.cellAt(x, y);
  if (cell === "S") upStairs(map);
  else if (cell === ">") downStairs(map);
  else if (cell === "G") altar(map);
  else if (Math.random() < map.encounterRate) encounter(map);
}

/* 上り階段：地下1階なら街へ、それ以外は1つ上の階へ */
async function upStairs(map) {
  pause("menu");
  const i = floorIndex(map);
  if (i === 0) {
    const r = await ask("上り階段", "地上へ 続く 階段が ある。街へ もどる？", [
      { label: "街へ もどる", value: true },
      { label: "迷宮に とどまる", value: BACK },
    ]);
    if (r === true) return goTown("街へ もどった。宿屋で 休むと 回復し、レベルが 上がる。");
  } else {
    const up = FLOORS[i - 1];
    const r = await ask("上り階段", `${up.name}へ 続く 上り階段だ。上る？`, [
      { label: "上る", value: true },
      { label: "とどまる", value: BACK },
    ]);
    if (r === true) goFloor(up, { at: ">" });
  }
  resume();
}

/* 下り階段：1つ下の階へ */
async function downStairs(map) {
  const down = FLOORS[floorIndex(map) + 1];
  if (!down) return;
  pause("menu");
  const r = await ask("下り階段", `${down.name}へ 続く 下り階段だ。下りる？\n（下の階ほど モンスターが 強くなる）`, [
    { label: "下りる", value: true },
    { label: "とどまる", value: BACK },
  ]);
  if (r === true) goFloor(down, { at: "S" });
  resume();
}

/* 戦闘（全滅したら街へ） */
async function fight(enemies, opts) {
  pause("battle");
  const result = await startBattle(enemies, opts);   // 戦闘が終わるまでここで待つ
  refresh();
  if (result === "lost") await wipe();
  return result;
}

async function encounter(map) {
  const pattern = pickWeighted(map.encounters);
  const enemies = pattern.enemies
    .map(e => ({ id: e.id, count: rand(e.count[0], e.count[1]) }))
    .filter(e => e.count > 0);
  const result = await fight(enemies, { treasure: { rate: map.treasureRate, table: map.treasure } });
  if (result !== "lost") resume();
}

/* 祭壇：番人を倒して星のオーブを手に入れる */
async function altar(map) {
  if (state.flags.cleared || hasOrb()) { say("祭壇は からっぽだ。", 1800); return; }

  if (!state.flags.bossDefeated) {
    pause("menu");
    const go = await ask("祭壇", "奥の 祭壇で 星のオーブが 光っている。\nその前に 黒い鎧の 騎士が 立ちはだかっている……", [
      { label: "たたかう", value: true },
      { label: "引き返す", value: BACK },
    ]);
    if (go !== true) { resume(); return; }
    const result = await fight(map.boss.enemies, { intro: "やみのきしが 剣を かまえた！", noFlee: true });
    if (result === "lost") return;
    state.flags.bossDefeated = true;
  }

  pause("menu");
  const holder = state.party.find(alive);
  giveItem(holder, "orb");
  dungeon.setGoalVisible(false);
  await ask("星のオーブ", `${holder.name}は 星のオーブを 手に入れた！\nお城へ 持ち帰ろう。`, [{ label: "OK", value: true }]);
  resume();
}

/* 全滅：所持金が半分になり、街へ運ばれる */
async function wipe() {
  setMode("menu");
  const lost = Math.floor(state.gold / 2);
  state.gold -= lost;
  for (const c of state.party) c.status = {};
  await ask("全滅", `パーティーは 全滅した……\n通りがかりの 冒険者に 助けられ、街へ 運ばれた。\n所持金が ${lost} G 減った。寺院で 仲間を いきかえらせよう。`, [
    { label: "……", value: true },
  ]);
  await goTown("寺院で 仲間を いきかえらせることが できる。");
}

/* ================= キャンプ ================= */
async function camp() {
  if (mode !== "dungeon") return;
  pause("menu");
  await openCamp();
  resume();
}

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
  if (e.key === "c" || e.key === "C") { e.preventDefault(); camp(); return; }
  if (e.key === "m" || e.key === "M") { dungeon.toggleMap(); return; }
  const a = KEYMAP[e.key];
  if (!a) return;
  e.preventDefault();
  dungeon.act(a);
});
document.getElementById("camp-btn").addEventListener("click", camp);
document.getElementById("map-btn").addEventListener("click", () => dungeon.toggleMap());
