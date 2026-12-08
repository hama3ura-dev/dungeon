// ゲーム全体で共有するデータ
// どのファイルからも import { state } from "./state.js" で同じものを読み書きする
//
//   state.roster    酒場に登録したキャラクター（最大10人）
//   state.partyIds  パーティーに入っている人の id（最大4人。並び順の先頭2人が前列）
//   state.party     ↑の id から引いたキャラクターの配列（読み取り専用）
//   state.gold      所持金（パーティー共通）
//   state.storage   酒場の 倉庫に あずけた アイテム（{ id, known } の 配列）
//   state.bank      酒場の 倉庫に あずけた お金（全滅しても 減らない。使うときは 酒場で ひきだす）
//   state.visited   オートマップで歩いたマス（階ごと）
//   state.where     今 いる 所："town"（街）/ "dungeon"（塔の 中。場所は state.pos の 階・x・y・向き）
//                   キャンプを とじた とき・中断した ときの オートセーブで 塔の 中に いれば、とちゅうから で 塔から 再開
//   state.clearedRooms 今の 階で 倒した 玄室の マス（"b1f:9,6" など）。階を 移る・街に もどると 空（js/main.js）
//   state.flags     進行状況（bosses: 倒した各階のボス / aiStopped: 藍を止めた / cleared: ゲームクリア
//                   reported: 王に 報告した こと / won: ボスを 倒した ときの 仲間）

import { recalc } from "./inventory.js";
export { JOBS } from "./jobs.js";

export const MAX_ROSTER = 10;
export const MAX_PARTY = 4;

/* 地図の 版。js/maps/ の layout を 作り直したら 1つ 上げる
   → 前の 版の セーブを 読んだとき、オートマップ（歩いたマス）を 消す（古い 地図の 記録が 合わないため）
   2：全階を 20×20 に（2026-12-04）
   3：全階を 16×16 に（2026-12-06）
   4：全階を 上下 反転（y は 下が 0）、壁の 部品（スイッチ・メッセージ・ワープ・岩）を 追加（2026-12-07）
   5：1階を 作り直し（maps.xlsx から）、ボスの マス @（2026-12-07）
   6：2〜5階を 作り直し（maps.xlsx から）（2026-12-08） */
const MAP_VERSION = 6;

function freshState() {
  return {
    roster: [],
    partyIds: [],
    storage: [],          // 酒場の 倉庫に あずけた アイテム（パーティー共通。js/storage.js）
    gold: 0,              // はじめは 0G。お城で 王に 報告すると ほうびが もらえる
    bank: 0,              // 酒場の 倉庫に あずけた お金（全滅しても 減らない。js/storage.js）
    where: "town",        // 今 いる 所（"town" / "dungeon"）。とちゅうから 再開する 場所
    pos: { map: "b1f", x: null, y: null, dir: 0 },   // 塔の 中の 場所（階・x・y・向き 0北 1東 2南 3西。y は 下が 0）
    clearedRooms: [],     // 今の 階で 倒した 玄室（中断して 再開しても 敵は もどらない）
    visited: {},          // 階ごとの歩いたマス { b1f: ["0,0", ...], b2f: [...] }
    mapVersion: MAP_VERSION,  // 地図の 版（地図を 作り直したら MAP_VERSION を 上げる）
    flags: {},            // bosses { b1f: true, ... } / aiStopped / cleared / deepest（到達した一番高い階）
  };
}

export const state = freshState();

// state.party は partyIds から毎回作る（セーブデータには含めない）
Object.defineProperty(state, "party", {
  get() { return this.partyIds.map(id => this.roster.find(c => c.id === id)).filter(Boolean); },
  enumerable: false,
});

export function resetState() {
  Object.assign(state, freshState());
}

/* ---------- 便利な関数 ---------- */
export const alive = c => c.hp > 0;

/** 前列 = 生きているメンバーの先頭2人 */
export const frontRow = party => party.filter(alive).slice(0, 2);

/**
 * 倒れた 仲間を パーティーの うしろへ 回す（生きている 人は 今の 順番の まま 前へ つめる）。
 * 前列が 倒れたら、後列の 先の 人から 順に 前列へ 出る。カードの 並びも そう なる。
 * 生き返っても 元の 場所には もどらない（うしろの まま）
 */
export function sendFallenBack() {
  const p = state.party;
  const order = [...p.filter(alive), ...p.filter(c => !alive(c))].map(c => c.id);
  state.partyIds = [...order, ...state.partyIds.filter(id => !order.includes(id))];
}

/** だれかが「星のオーブ」を持っているか */
export const hasOrb = () => state.roster.some(c => c.items.some(i => i.id === "orb"));

/* ---------- セーブ / ロード（ブラウザの localStorage） ---------- */
const SAVE_KEY = "mygame-dungeon-save-v2";

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}
export function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}
/** セーブデータを 消す（タイトルで「はじめから」を 選び、確認で「はい」を 押した とき） */
export function deleteSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* 使えない ときは 何も しない */ }
}
export function load() {
  try {
    return restore(JSON.parse(localStorage.getItem(SAVE_KEY)));
  } catch { return false; }
}

/** JSON から読んだデータで state を置きかえる（セーブの読み込みと、Misskey ログインから もどったとき） */
export function restore(data) {
  if (!data) return false;
  resetState();
  Object.assign(state, data);
  // 古いセーブ（地図が1階分だけの配列）を階ごとの形に直す
  if (Array.isArray(state.visited)) state.visited = { b1f: state.visited };
  state.visited ??= {};
  state.flags ??= {};
  state.where ??= "town";               // 前の 版の セーブは 街から
  // 地図を 作り直した ときは、地図に むすびついた 記録（歩いた マス・通った 辺・開いた 格子戸・おろした スイッチ）を 消す
  if (data.mapVersion !== MAP_VERSION) {
    state.visited = {};
    for (const k of ["passed", "gates", "switches"]) delete state.flags[k];
    state.where = "town";                 // 地図が かわったので、塔の 中の 場所も 使えない
    state.mapVersion = MAP_VERSION;
  }
  state.roster.forEach(recalc);
  return true;
}
