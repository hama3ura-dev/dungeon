// 起動と、シーン（街／ダンジョン／戦闘／キャンプ）の切り替え

import { state, load, save, resetState, alive } from "./state.js";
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
import { partyLabel } from "./share.js";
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
const ENCOUNTER_MAX = 50;          // 2026-12-09：30 から 50 に（各階の encounterRate も 10% → 3%）
let calmSteps = 0;
/* 倒した 玄室の マス（"b1f:9,6" など。state.clearedRooms に 入れて セーブにも 残す）。
   階を 移るか 街に もどると 空に する。中断して「とちゅうから」再開した ときは 残る */
const roomCleared = key => (state.clearedRooms ?? []).includes(key);
const markRoomCleared = key => { (state.clearedRooms ??= []).push(key); };
const resetRooms = () => { state.clearedRooms = []; };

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
dungeon = createDungeon({
  onMoved,
  // 一方通行の 扉・すり抜ける 壁を 通った：オートマップに 出すため 階ごとに 覚える（state.flags.passed）
  onPass({ map, passed }) { (state.flags.passed ??= {})[map] = passed; },
  // 壁の スイッチ（$）に レバーの 側から 進んだ
  onSwitch: wallSwitch,
  // メッセージの 壁（m）に 文の ある 側から 進んだ
  onMessage({ text }) { if (mode === "dungeon") showMessage(text); },
});
dungeon.setPaused(true);
dungeon.setRendering(false);           // タイトル画面の間は3Dを描かない

// Misskey でログインして もどってきたときは、タイトルを出さずに 酒場の 続きから
const back = resumeAfterLogin();
if (back) {
  document.getElementById("title-layer").hidden = true;   // はじめから 出ている タイトルの 夜空を しまう
  goTown(back === "login" ? "" : "Misskey での ログインを とりやめた。", { tavern: back, noSave: true });
} else {
  setMode("title");
  playBgm("title");                    // ブラウザの きまりで、画面に 1回 さわってから 鳴りはじめる
  const choice = await runTitle();     // 「はじめから」/「とちゅうから」を選ぶまで待つ
  if (choice === "new") resetState();
  const loaded = choice === "continue" && load();

  // 塔の 中で セーブして いたら 塔から 再開。このファイルの 残り（const など）を 読み終えてから 動かす
  if (loaded && state.where === "dungeon" && MAPS[state.pos.map] && state.pos.x != null) setTimeout(resumeDungeon);
  else goTown(loaded
    ? "セーブデータを 読み込んだ。"
    : "ようこそ、城下町 ルーメンへ。", { noSave: true });   // 始めた ときは セーブしない（はじめから で 前の セーブを すぐ 消さない）             // する ことは 街の 画面の「目的」に 出る
}

/* ================= 街 ================= */
async function goTown(message, opts) {
  setMode("town");
  state.where = "town";
  delete state.flags.starlight;        // 呪文 ほしあかりは 街に もどると 消える
  // 毒は 街に もどると 消える（酒場で 待つ 人も。2026-12-09 から。前は 宿屋の 特別室か どくけしで 治した）
  const cured = state.roster.filter(c => c.status?.poison);
  for (const c of cured) delete c.status.poison;
  if (cured.length) message = [message, `${cured.map(c => c.name).join("・")}の 毒は 街の 空気で 消えた。`].filter(Boolean).join("　");
  resetRooms();                        // 街に もどると 玄室の 敵が もどる
  if (!opts?.noSave) autoSave();       // 街に もどった ところで オートセーブ（歩いて 出た・かえりみち・全滅の あと など、どの もどり方でも）
  playBgm("town");
  dungeon.setPaused(true);
  dungeon.setRendering(false);         // 街にいる間は3Dを描かない
  refresh();
  await runTown(message, opts);        // 「塔へ」を選ぶまで待つ
  enterDungeon();
}

/** とちゅうから：オートセーブした 塔の 中の 場所（階・x・y・向き）から 再開する。そこの できごとは 起こさない */
function resumeDungeon() {
  const { map, x, y, dir } = state.pos;
  setMode("dungeon");
  goFloor(MAPS[map], { x, y, dir }, { sound: false, keepRooms: true });   // 倒した 玄室は そのまま
  dungeon.setRendering(true);
  dungeon.setPaused(false);
  refresh();
  say(`セーブデータを 読み込んだ。${MAPS[map].name}から 再開。`, 2400);
}

/** 街から塔に入る（いつも1階の入り口の階段から） */
function enterDungeon() {
  setMode("dungeon");
  goFloor(FLOORS[0], { at: "S" });
  dungeon.setRendering(true);
  dungeon.setPaused(false);
  refresh();
  autoSave();                          // 塔に 入った ところで オートセーブ（1階の 入り口から とちゅうから で 再開できる）
}

/** 階を移る。at: "S"（下り階段に立つ）/ ">"（上り階段に立つ）。街から 塔に 入る ときも ここ。
    sound: false なら 階段の 足音を 鳴らさない（きかんのまきもの） */
function goFloor(map, pos, { sound = true, keepRooms = false } = {}) {
  if (sound) playSe("stairs");
  updateSight();                    // 塔に 入る・階段を 上り下り する 足音（どれも 同じ 音）
  if (!keepRooms) resetRooms();        // 階を 移ると（街から 入る ときも）玄室の 敵が もどる
  state.pos.map = map.id;
  state.where = "dungeon";
  playBgm(floorSong(map));
  dungeon.loadMap(map, pos, state.visited[map.id] ?? []);
  dungeon.setFloorState({ locked: !hasKey(map), opened: openedChests(map), passed: state.flags.passed?.[map.id] ?? [],
    gates: state.flags.gates?.[map.id] ?? [],               // 開いている 格子戸
    switches: state.flags.switches?.[map.id] ?? [] });      // おろした 壁の スイッチ
  dungeon.setGoalVisible(!state.flags.aiStopped);
  const deepest = state.flags.deepest ?? 1;
  state.flags.deepest = Math.max(deepest, floorIndex(map) + 1);
  say(`${map.name}`, 1800);
}

/* ================= ダンジョン ================= */
/** ほしあかりのランタン：パーティーで 一番 遠くまで 見える 装備に 合わせて 3Dの 霧を 遠ざける。
   呪文 ほしあかり（state.flags.starlight。街に もどると 消える）でも ランタンと 同じだけ 見える */
const STARLIGHT_SIGHT = 2.5;   // js/items/index.js の lantern の sight と 同じ
function updateSight() {
  dungeon.setSight(Math.max(state.flags.starlight ? STARLIGHT_SIGHT : 0, ...state.party.filter(alive).map(c => c.sight ?? 0)));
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
  // いやしのよろい・ドラゴンメイル：1歩ごとに HPが 回復する ／ けんじゃのつえ：1歩ごとに MPが 回復する
  for (const c of state.party) if (alive(c) && c.regen) c.hp = Math.min(c.maxHp, c.hp + c.regen);
  for (const c of state.party) if (alive(c) && c.mpRegen) c.mp = Math.min(c.maxMp, c.mp + c.mpRegen);
  refresh();

  const map = currentMap();
  const cell = dungeon.cellAt(x, y);
  // 岩（X）の 中に 入った（扉の 先が 岩・すり抜ける 壁の 先が 岩 など）：いしのなかにいる → 全滅
  if (cell === "X") { stoneDeath(); return; }
  // ダークゾーン（Z）：外から 入ったときに 知らせる
  const fromCell = from?.map === mapId && from.x != null ? dungeon.cellAt(from.x, from.y) : null;
  // あかり（ほしあかり・ランタン）が あれば ダークゾーンの 中も うっすら 見える（js/dungeon.js の applyFog）
  const lit = state.flags.starlight || state.party.some(c => alive(c) && c.sight > 0);
  if (cell === "Z" && fromCell !== "Z") say(lit ? "まっくらだが、あかりで うっすら 見える……" : "まっくらで 何も 見えない……", 1800);
  if (cell !== "Z" && fromCell === "Z") say("暗やみを ぬけた。", 1400);
  // ダメージ床（P）：1歩ごとに 生きている 仲間の HPが 減る（1より 下には ならない）。そのあと ふつうに 敵と 出会う ことも ある
  if (cell === "P") damageFloor(map);

  if (!footEvent(map, x, y, dir, from)) {
    // 1歩ごとに encounterRate の確率で戦闘。ENCOUNTER_MAX 歩 歩いても 出なければ 必ず出す（倒した あとの 玄室も 同じ）
    calmSteps++;
    if (calmSteps >= ENCOUNTER_MAX || Math.random() < map.encounterRate) encounter(map);
  }
}

/**
 * 足元の マスの しかけ（階段・エレベーター・ボス・宝箱・メッセージ・ワープ・まだ 倒して いない 玄室）を 起こす。
 * 歩いて 乗ったとき（onMoved）と、キャンプを 閉じたとき（camp）に 使う。
 * キャンプからは from が ない（ボス・玄室から にげても 下がらず その マスに とどまる）
 * @returns しかけが あって 起こしたら true（ふつうの 床・倒した あとの 玄室は false）
 */
function footEvent(map, x, y, dir, from) {
  const cell = dungeon.cellAt(x, y);
  if (cell === "S") downStairs(map);
  else if (cell === "E") elevator(map);
  else if (cell === ">") upStairs(map, from);
  else if (cell === "@" && !state.flags.bosses?.[map.id]) bossCell(map, from);   // ボス：倒した あとは ふつうの 通路
  else if (cell === "G") aiRoom(map, from);
  else if (map.chests?.[cell]) chestEvent(map, cell);
  else if (cell === "M") showMessage(dungeon.floorMessage(x, y) ?? "");   // メッセージの 床：文を 出す（ここでは 敵と 出会わない）
  else if (cell === "W") warpTrap(map, x, y, dir);                         // ワープ：warps に 書いた 場所へ 飛ぶ（ここでは 敵と 出会わない）
  // 玄室：倒して いなければ かならず 戦闘（宝箱つき）。倒した あとは ふつうの 通路と 同じ
  else if (cell === "R" && !roomCleared(`${map.id}:${x},${y}`)) encounter(map, `${x},${y}`, from);
  else return false;
  return true;
}

/* ================= 宝箱と 鍵 =================
   各階の chests に 中身を書く（地図の a〜z の マス）。
   開けた 宝箱は state.flags.chests["b1f:a"]、手に入れた 鍵は state.flags.keys["b1f"] に 記録する。
   鍵は その階の 鍵の かかった 扉（L）を 通る 権利。宝箱で 拾った ときだけ 手に入る（ボスを 倒しても 手に入らない）。
   どの 階も ボスと 上り階段は 鍵の 扉の 先なので、上の 階へ 行けた パーティーは その階の 鍵を 持っている */
const hasKey = map => !!state.flags.keys?.[map.id];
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

/* ================= マップの しかけ =================
   地図の 文字で 置く：E エレベーター／P ダメージ床／Z ダークゾーン（見た目と 地図は js/dungeon.js）
   ダメージ床の 強さは 各階の damageFloor（dmg・color・text） */

/** ダメージ床：生きている 仲間の HPが dmg 減る（1より 下には ならない） */
function damageFloor(map) {
  const def = map.damageFloor ?? {};
  const dmg = def.dmg ?? 1;
  let hurt = false;
  for (const c of state.party) {
    if (!alive(c) || c.hp <= 1) continue;
    c.hp = Math.max(1, c.hp - dmg);
    hurt = true;
  }
  if (!hurt) return;
  playSe("damage");
  const stage = document.getElementById("stage");
  stage.classList.remove("hurt", "warp");
  void stage.offsetWidth;                 // アニメーションを 最初から
  stage.classList.add("hurt");
  say(def.text ?? "床から 痛みが はしる！", 1400);
  refresh();
}

/**
 * 壁の スイッチ（地図の $・各階の switches）：1回だけ 作動する レバー。
 * はじめは「作動させますか？」と 聞き、おろすと つながった 格子戸（#）が 開く。おろした スイッチと 開いた 戸は セーブに 残る
 * （state.flags.switches・state.flags.gates、階ごと）。2回目からは 聞かずに「もう おりている」と 知らせる だけ
 */
async function wallSwitch({ map: mapId, key, on, opens, text }) {
  if (mode !== "dungeon") return;
  if (on) { say("レバーは もう おりている。", 1600); return; }
  pause("menu");
  const r = await ask("スイッチ", "壁に レバーが ある。作動させますか？", [
    { label: "作動させる", value: true },
    { label: "そのままに する", value: BACK },
  ]);
  if (r !== true) { resume(); return; }
  state.flags.switches ??= {};
  (state.flags.switches[mapId] ??= []).push(key);
  dungeon.setSwitchOn(key);
  state.flags.gates ??= {};
  const open = (state.flags.gates[mapId] ??= []);
  for (const k of opens) {
    if (!open.includes(k)) open.push(k);
    dungeon.setGateOpen(k, true);          // 格子戸が ゆっくり 天井へ 上がる
  }
  resume();
  say(text ?? "レバーを おろした。どこかで 大きな 音が した。", 3000);
}

/**
 * メッセージの 床（M）・壁（m）：各階の messages に 書いた 文を 画面の 下に 出す。
 * 長い 文ほど 長く 出しておく（\n で 改行できる）
 */
function showMessage(text) {
  if (!text) return;
  say(text, Math.min(9000, 1800 + text.length * 90));
}

/**
 * ワープ（地図の W・各階の warps）：to に 書いた 場所へ 飛ぶ。to.map を 書けば 別の 階へも 飛べる。
 * to.dir（N・E・S・W）を 書けば その 向き、書かなければ 今の 向きの まま。
 * 飛んだ 先の マスは 地図に 残るが、そこの できごと（階段・宝箱・戦闘 など）は 起こさない
 */
function warpTrap(map, x, y, dir) {
  const def = dungeon.warpAt(x, y);
  if (!def) return;
  const to = def.to;
  const target = to.map ? MAPS[to.map] : map;
  if (!target) { console.warn("warps：飛ぶ 先の 階が ない", def); return; }
  const H = (target.layout.length - 1) / 2, W = (target.layout[0].length - 1) / 2;
  if (to.x < 0 || to.y < 0 || to.x >= W || to.y >= H) { console.warn("warps：飛ぶ 先が 地図の 外", def); return; }
  const d = to.dir != null ? "NESW".indexOf(to.dir) : dir;
  if (d < 0) { console.warn("warps：dir は N・E・S・W", def); return; }
  calmSteps = 0;
  playSe("spell");
  const stage = document.getElementById("stage");
  stage.classList.remove("hurt", "warp");
  void stage.offsetWidth;                 // アニメーションを 最初から
  stage.classList.add("warp");
  const pos = { x: to.x, y: to.y, dir: d };
  if (target === map) dungeon.warp(pos.x, pos.y, pos.dir);
  else goFloor(target, pos, { sound: false });
  // 飛んだ 先が 岩（X）の 中：いしのなかにいる → 全滅
  if (dungeon.cellAt(pos.x, pos.y) === "X") { stoneDeath(); return; }
  say((def.text ?? "ふしぎな 力に つつまれ、どこかへ 飛ばされた！") + (target === map ? "" : `\n（${target.name}）`), 2600);
}

/** エレベーターの ある 階か */
const hasElevator = m => m.layout.some(l => l.includes("E"));

/** エレベーター：一度 たどりついた 階（state.flags.deepest まで）の エレベーターへ 移る */
async function elevator(map) {
  calmSteps = 0;
  const here = floorIndex(map);
  const deepest = state.flags.deepest ?? 1;
  const choices = FLOORS.slice(0, deepest)
    .map((f, i) => ({ label: `${f.name}へ`, value: i }))
    .filter(o => o.value !== here && hasElevator(FLOORS[o.value]));
  pause("menu");
  if (!choices.length) {
    await ask("エレベーター", "古い 魔法の エレベーターだ。\nまだ ほかの 階には 行けない。\n（一度 たどりついた 階へ 行けるように なる）", [{ label: "OK", value: true }]);
    resume();
    return;
  }
  const r = await ask("エレベーター", "古い 魔法の エレベーターだ。どの 階へ 行く？\n（一度 たどりついた 階へ 行ける）",
    [...choices, { label: "乗らない", value: BACK }]);
  if (typeof r === "number") {
    goFloor(FLOORS[r], { at: "E" }, { sound: false });
    playSe("spell");
    say(`エレベーターで ${FLOORS[r].name}へ 着いた。`, 2000);
  }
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

/* 地図に ボスの マス（@）が あるか。ない 階は 上り階段の 手前で ボス */
const hasBossCell = map => map.layout.some(line => line.includes("@"));

/* ボスの マス（@）：踏むと ボス戦。引き返す・にげると 1マス 下がる */
async function bossCell(map, from) {
  pause("menu");
  if (await floorBoss(map, from)) resume();
}

/* 上り階段：1つ上の階へ。@ の ない 階は その階の ボスを 倒してから */
async function upStairs(map, from) {
  const up = FLOORS[floorIndex(map) + 1];
  if (!up) return;
  pause("menu");
  if (!hasBossCell(map) && !(await floorBoss(map, from))) return;   // 負けた・引き返した・にげた（@ の ある 階は ボスと 関係なく 上れる）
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
  if (go !== true) {
    // @ の マスで 引き返したら 1マス 下がる（ボスの 前に 立ったままに しない）
    if (dungeon.cellAt(state.pos.x, state.pos.y) === "@" && from?.map === map.id && from.x != null) dungeon.retreat(from.x, from.y);
    resume(); return false;
  }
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
  autoSave();                                         // ボスを 倒した ことも セーブ
  pause("menu");
  await ask(boss.name, `${boss.name}を たおした！`, [{ label: "OK", value: true }]);
  return true;
}

/* 戦闘（全滅したら街へ） */
async function fight(enemies, opts) {
  autoSave();                          // 戦闘の 直前：ここで リセットすると 戦う 前の 3D画面から やりなおせる
  pause("battle");
  playBgm(opts?.song ?? "battle");                   // ふつうの 戦闘は 戦闘。ボス戦は opts.song（1〜4階 戦闘2・藍 ボス）
  const result = await startBattle(enemies, opts);   // 戦闘が終わるまでここで待つ
  refresh();
  if (result !== "lost") playBgm(floorSong(currentMap()));
  if (result === "win") autoSave();     // 勝った あと（宝箱も 済んで いる）
  if (result === "lost") await wipe();
  return result;
}

/* 戦闘に なる。room（玄室の マス "x,y"）なら 宝箱は かならず 出て、勝つと その マスを 倒した ことに する
   玄室：地図の R の マス。踏むと かならず 戦闘（敵も 宝箱の 中身も 通路と 同じ テーブル）。
   倒した マスは state.clearedRooms に 入れて、階を 移るか 街に もどるまで 何も 起きない（セーブにも 残る）。にげたら 敵は 残る。
   玄室から にげたら、入ってきた マス（from：扉の 前）へ 1マス 下がる */
async function encounter(map, room, from) {
  calmSteps = 0;
  const pattern = pickWeighted(map.encounters);
  const enemies = pattern.enemies
    .map(e => ({ id: e.id, count: rand(e.count[0], e.count[1]) }))
    .filter(e => e.count > 0);
  const floor = FLOORS.indexOf(map) + 1;              // わなの 強さに 使う
  const rate = room ? 1 : map.treasureRate;
  const result = await fight(enemies, { room: !!room, treasure: { rate, table: map.treasure, floor, item: map.treasureItem, gold: map.treasureGold } });
  if (result === "lost") return;
  if (result === "win" && room) { markRoomCleared(`${map.id}:${room}`); autoSave(); }   // 片づけた ことを セーブにも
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
  autoSave();
  await ask("藍", "藍の 暴走が とまった……\n「……あれ？ わたし、なにを していたんでしょう？」\n藍は 正気を 取りもどした！ お城へ 知らせに もどろう。", [
    { label: "OK", value: true },
  ]);
  resume();
}

/**
 * いしのなかにいる：岩（X）の 中に 入って しまった。まっくらな 画面に 文字を 出し（約3秒 か タップ）、
 * 仲間 全員が 倒れて 全滅の 画面へ（あとは ふつうの 全滅と 同じ）
 */
async function stoneDeath() {
  pause("menu");
  dungeon.closeMap();
  playSe("damage");
  const el = document.createElement("div");
  el.className = "stone-death";
  el.innerHTML = "<p>いしのなかにいる</p>";
  document.body.append(el);
  await new Promise(done => {
    const t = setTimeout(done, 3200);
    setTimeout(() => el.addEventListener("pointerdown", () => { clearTimeout(t); done(); }, { once: true }), 800);
  });
  for (const c of state.party) c.hp = 0;
  refresh();
  el.remove();
  await wipe();
}

/** オートセーブ（街に もどった とき・塔に 入った とき・キャンプを とじた とき・戦闘の 直前と 勝った あと・全滅の あと 報告するか 決めた とき）。
    街の 施設を 出た ときは js/town.js、召喚の あとは js/tavern.js。保存できない ブラウザでは 1回だけ 知らせる */
let saveWarned = false;
function autoSave() {
  if (save() || saveWarned) return;
  saveWarned = true;
  say("オートセーブできなかった。ブラウザの 保存領域が 使えない 設定に なっている。", 3000);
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

  // お墓の 画面までは セーブしない（ここで リセットすると 戦闘の 直前の オートセーブから やりなおせる）
  state.where = "town";
  if (choice === "report") {
    const c = fallen.find(c => c.hero) ?? fallen[0];
    c.hp = c.maxHp; c.mp = c.maxMp; c.status = {};
    autoSave();                        // 報告するか 決めた ところで セーブ
    await goTown("", { castle: `王「おお ${c.name}よ、しんでしまうとは なにごとだ！ 特別に ${c.name}だけは 生き返らせた。`
      + `残りは 寺院で 生き返らせて、もう一度 挑戦してまいれ」` });
  } else {
    state.partyIds = [];
    autoSave();
    await goTown("パーティーは 解散した。仲間は 酒場で 待っている。寺院で いきかえらせよう。");
  }
}

/* ================= キャンプ ================= */
async function camp() {
  if (mode !== "dungeon") return;
  dungeon.closeMap();                  // 大きな 地図を 開いていたら とじる
  pause("menu");
  const r = await openCamp("キャンプ", { inDungeon: true });
  if (r === "suspend") {
    if (!save()) { say("セーブできなかった。ブラウザの 保存領域が 使えない 設定に なっている。", 3000); resume(); return; }
    location.reload();                   // タイトル画面から やりなおす（とちゅうから で ここから 再開）
    return;
  }
  if (leaveByMagic(r)) return;
  resume();
  autoSave();                           // キャンプを とじた とき オートセーブ（塔の 中の 場所も）
  // 足元の しかけを もう一度 起こす（例：エレベーターで 着いた 先が 格子戸で 閉じて いても、キャンプを 閉じれば また 乗れる）。
  // ダメージ床は 起こさない（キャンプの たびに HPが 減らないように）。ふつうの 床では 敵とも 出会わない
  const { x, y, dir } = state.pos;
  if (x != null) footEvent(currentMap(), x, y, dir, null);
}

/** キャンプ・ステータス画面の かえりみち（"town"）・きかん（"entrance"）。移ったら true（オートセーブも する。街は goTown が する） */
function leaveByMagic(r) {
  if (r === "town") {
    goTown("かえりみちの じゅもんで 街へ もどった。");
    return true;
  }
  if (r === "entrance") {               // きかんのまきもの・きかんの じゅもん：塔の 1階の 入り口（下り階段の マス）へ
    playSe("spell");
    goFloor(FLOORS[0], { at: "S" }, { sound: false });
    say("まばゆい 光に つつまれて、塔の 入り口に もどった。", 2200);
    resume();
    autoSave();
    return true;
  }
  return false;
}

/* 画面下の 仲間の カードを タップ → ステータス画面（戦闘中と タイトルでは 開かない）
   塔の 中を 歩いている ときは 止めてから 開く。街・キャンプ・酒場では 上に 重ねる */
onCardTap(async c => {
  if (mode === "battle" || mode === "title" || mode === "wipe") return;
  if (statusOpen()) return openStatus(c);           // 開いていれば その人に 切りかえ
  // キャンプの 上に 重ねた ときは、かえりみち・きかん は キャンプの 方から
  if (mode === "menu")
    return openStatus(c, undefined, { offNote: "キャンプの メニューから 使う" });
  if (mode !== "dungeon") return openStatus(c);
  pause("menu");
  const r = await openStatus(c, undefined, { inDungeon: true });   // 歩いている とき：じゅもん・どうぐで 街・入口へ
  if (leaveByMagic(r)) return;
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
// テンキー（e.code で 見るので NumLock が オフでも 同じ）。並びは 画面の 移動ボタンと 同じ
//   7 左へ横移動　8 前進　9 右へ横移動
//   4 左を向く　　2 後退　6 右を向く
const NUMPAD = {
  Numpad8: "fwd", Numpad2: "back", Numpad4: "left", Numpad6: "right",
  Numpad7: "sl", Numpad9: "sr",
};
// Enter：キャンプ　Space（または M）：大きな 地図。地図は Space・Enter・M・Esc で とじる
addEventListener("keydown", e => {
  if (mode !== "dungeon") return;                  // 街・戦闘・メニューは各画面が自分でキーを処理する
  const enter = e.key === "Enter", space = e.key === " ";
  // ボタンに カーソルが あっても、Enter・Space で ボタンが 押されない ように する
  if (enter || space) { e.preventDefault(); if (e.repeat) return; }
  if (space || e.key === "m" || e.key === "M") { dungeon.toggleMap(); return; }      // 大きな 地図を 開く・とじる
  if (dungeon.mapOpen()) { if (e.key === "Escape" || enter) dungeon.closeMap(); return; }   // 地図を 見ている 間は 動かない
  if (enter || e.key === "c" || e.key === "C") { e.preventDefault(); camp(); return; }
  const a = NUMPAD[e.code] ?? KEYMAP[e.key];
  if (!a) return;
  e.preventDefault();
  dungeon.act(a);
});
document.getElementById("camp-btn").addEventListener("click", camp);
document.getElementById("map-btn").addEventListener("click", () => { if (mode === "dungeon") dungeon.toggleMap(); });
