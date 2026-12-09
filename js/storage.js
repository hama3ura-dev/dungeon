// 酒場の「もちものを 整理する」：パーティーの 持ち物の ならべかえ・わたす・倉庫・未鑑定を 集める
//
// 倉庫（state.storage）は 酒場でだけ 出し入れできる。パーティー共通で、STORAGE_MAX 個まで。
// 塔の 中（キャンプ）からは 使えない。
// お金も あずけられる（state.bank）。あずけた お金は 全滅しても 減らないが、買い物には 使えない（ひきだしてから）

import { state } from "./state.js";
import { ITEMS } from "./items/index.js";
import {
  itemName, itemDesc, canEquip, canWearNow, shieldToDrop, toggleEquip, isEquipment, removeItem, sortItems, MAX_ITEMS,
} from "./inventory.js";
import { choose, BACK, yesNo, renderParty } from "./ui.js";
import { giveMenu } from "./itemmenu.js";
import { esc } from "./util.js";

export const STORAGE_MAX = 30;

/** パーティーの 持ち物と 倉庫の 一覧 */
function overviewHtml() {
  const row = it => `<li>${it.eq ? `<span class="eq">E</span>` : `<span class="eq"></span>`}${esc(itemName(it))}</li>`;
  const members = state.party.map(c => `
    <div class="org-box">
      <div class="org-head"><b>${esc(c.name)}</b><span class="muted">${c.items.length}/${MAX_ITEMS}</span></div>
      <ul class="org-items">${c.items.map(row).join("") || `<li class="muted">なし</li>`}</ul>
    </div>`).join("");
  const store = state.storage.length
    ? `<ul class="org-items org-store">${state.storage.map(row).join("")}</ul>`
    : `<p class="muted">倉庫は からっぽ。</p>`;
  return `<div class="org-grid">${members}</div>
    <div class="org-box"><div class="org-head"><b>倉庫</b><span class="muted">${state.storage.length}/${STORAGE_MAX}</span></div>${store}
      <p class="gold org-money">所持金 ${state.gold} G　あずけ金 ${state.bank ?? 0} G</p></div>`;
}

export async function organizeMenu(p) {
  state.storage ??= [];
  const draw = () => { p.body.innerHTML = overviewHtml(); renderParty(); };

  while (true) {
    draw();
    const party = state.party;
    const haveItems = party.some(c => c.items.length);
    const cmd = await choose(p.cmd, "もちものを 整理する", [
      { label: "ならべかえる", value: "sort", disabled: !haveItems,
        note: "装備中 → 装備していない → 道具 の 順（武器・鎧・盾・装飾品・兜・靴）" },
      { label: "わたす", value: "give", disabled: !haveItems || party.length < 2, note: "パーティーの 仲間に わたす" },
      { label: "倉庫に あずける", value: "put", disabled: !haveItems || state.storage.length >= STORAGE_MAX,
        note: state.storage.length >= STORAGE_MAX ? "倉庫が いっぱい" : `倉庫 ${state.storage.length}/${STORAGE_MAX}` },
      { label: "倉庫から ひきだす", value: "take", disabled: !state.storage.length },
      { label: "お金を あずける", value: "deposit", disabled: state.gold <= 0, note: "全滅しても 減らない" },
      { label: "お金を ひきだす", value: "withdraw", disabled: !(state.bank > 0), note: `あずけ金 ${state.bank ?? 0} G` },
      { label: "未鑑定を 集める", value: "gather", disabled: party.length < 2 || !party.some(c => c.items.some(isUnknown)),
        note: `1人に まとめる（武器屋で 売る・鑑定する 前に）　未鑑定 ${party.reduce((n, c) => n + c.items.filter(isUnknown).length, 0)}個` },
      { label: "もどる", value: BACK },
    ]);
    if (cmd === BACK) return;

    if (cmd === "sort") {
      party.forEach(sortItems);
      p.log.textContent = "マスター「よし、みんなの 荷物を きれいに ならべておいたぜ」";
    }

    if (cmd === "give") {
      const from = await pickMember(p, "だれが わたす？", c => c.items.length > 0);
      if (from === BACK) continue;
      await giveMenu(p, from, party, draw);
    }

    if (cmd === "put") await putMenu(p, draw);
    if (cmd === "take") await takeMenu(p, draw);
    if (cmd === "gather") await gatherUnknown(p);
    if (cmd === "deposit") await moneyMenu(p, draw, true);
    if (cmd === "withdraw") await moneyMenu(p, draw, false);
  }
}

const isUnknown = it => it.known === false;

/** お金を あずける（put = true）／ひきだす（false）。金額は ボタンで 選ぶ。もどる まで 何度でも */
async function moneyMenu(p, draw, put) {
  state.bank ??= 0;
  while (true) {
    draw();
    const have = put ? state.gold : state.bank;            // 動かせる お金
    if (have <= 0) return;
    const amounts = [100, 500, 1000, 5000, 10000].filter(n => n < have);
    const g = await choose(p.cmd, `いくら ${put ? "あずける" : "ひきだす"}？（所持金 ${state.gold} G　あずけ金 ${state.bank} G）`, [
      ...amounts.map(n => ({ label: `${n} G`, value: n })),
      { label: `全部（${have} G）`, value: have },
      { label: "もどる", value: BACK },
    ]);
    if (g === BACK) return;
    state.gold += put ? -g : g;
    state.bank += put ? g : -g;
    p.log.textContent = put
      ? `マスター「${g} G、たしかに あずかったぜ。あずけ金は ${state.bank} G だ」`
      : `マスター「${g} G だな。あずけ金の 残りは ${state.bank} G だ」`;
  }
}

/** 未鑑定を 集める：ほかの 仲間の 未鑑定品を、選んだ 1人に 移す（持ち物の 空きの ぶんだけ） */
async function gatherUnknown(p) {
  const party = state.party;
  const others = c => party.filter(x => x !== c).reduce((n, x) => n + x.items.filter(isUnknown).length, 0);
  const to = await pickMember(p, "だれに 集める？", c => others(c) > 0 && c.items.length < MAX_ITEMS,
    c => c.items.length >= MAX_ITEMS ? "持ち物が いっぱい" : `持ち物 ${c.items.length}/${MAX_ITEMS}　集まる 未鑑定 ${others(c)}個`);
  if (to === BACK) return;
  let moved = 0, left = 0;
  for (const from of party) {
    if (from === to) continue;
    for (const it of from.items.filter(isUnknown)) {
      if (to.items.length >= MAX_ITEMS) { left++; continue; }
      if (it.eq) toggleEquip(from, it);   // 装備中なら はずしてから
      removeItem(from, it);
      it.eq = false;
      to.items.push(it);
      moved++;
    }
  }
  p.log.textContent = `${to.name}に 未鑑定品を ${moved}個 集めた。` + (left ? `（持ち物が いっぱいで ${left}個は 残った）` : "");
}

function pickMember(p, title, ok, note = c => `持ち物 ${c.items.length}/${MAX_ITEMS}`) {
  return choose(p.cmd, title, [
    ...state.party.map(c => ({ label: c.name, value: c, char: c, disabled: !ok(c), note: note(c) })),
    { label: "もどる", value: BACK },
  ], { glow: false });   // カードは 光らせない（カーソルを 当てた ときだけ オレンジ）
}

/** 倉庫に あずける（装備中の 物は「はずして あずける？」と 聞く）。who を 渡すと その人の 持ち物（ステータス画面） */
export async function putMenu(p, draw, who = null) {
  state.storage ??= [];
  const c = who ?? await pickMember(p, "だれの 持ち物を あずける？", c => c.items.length > 0);
  if (c === BACK) return;
  while (true) {
    draw();
    if (!c.items.length) { p.log.textContent = `${c.name}の 持ち物は もう ない。`; return; }
    if (state.storage.length >= STORAGE_MAX) { p.log.textContent = "倉庫が いっぱいに なった。"; return; }
    const it = await choose(p.cmd, `${c.name}の 何を あずける？（倉庫 ${state.storage.length}/${STORAGE_MAX}）`, [
      ...c.items.map(i => ({ label: `${i.eq ? "E " : ""}${itemName(i)}`, value: i, note: i.eq ? "装備中" : itemDesc(i) })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    const name = itemName(it);
    if (it.eq && !(await yesNo(p.cmd, `${name}は 装備中だ。はずして あずける？`))) continue;
    if (it.eq) toggleEquip(c, it);
    removeItem(c, it);
    state.storage.push(it);
    p.log.textContent = `${c.name}は ${name}を 倉庫に あずけた。`;
  }
}

/** 倉庫から ひきだす（受け取った人が 装備できれば「すぐに 装備する？」と 聞く）。who を 渡すと その人が 受け取る */
export async function takeMenu(p, draw, who = null) {
  state.storage ??= [];
  while (true) {
    draw();
    if (!state.storage.length) { p.log.textContent = "倉庫は からっぽに なった。"; return; }
    const it = await choose(p.cmd, `倉庫から 何を ひきだす？（${state.storage.length}/${STORAGE_MAX}）`, [
      ...state.storage.map(i => ({ label: itemName(i), value: i, note: itemDesc(i) })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    const name = itemName(it);
    const isKey = ITEMS[it.id].type === "key";
    if (who && !isKey && who.items.length >= MAX_ITEMS) { p.log.textContent = `${who.name}の 持ち物が いっぱいだ。`; return; }
    const c = who ?? await pickMember(p, `${name}を だれが 持つ？`,
      c => isKey || c.items.length < MAX_ITEMS,
      c => (!isKey && c.items.length >= MAX_ITEMS) ? "持ち物が いっぱい"
        : `持ち物 ${c.items.length}/${MAX_ITEMS}${isEquipment(it) ? (canEquip(c, it) ? "　装備できる" : "　装備できない") : ""}`);
    if (c === BACK) continue;
    state.storage.splice(state.storage.indexOf(it), 1);
    it.eq = false;
    c.items.push(it);
    p.log.textContent = `${c.name}は ${name}を ひきだした。`;
    if (isEquipment(it) && it.known !== false && canWearNow(c, it)) {
      draw();
      const drop = shieldToDrop(c, it);
      if (await yesNo(p.cmd, `${c.name}は すぐに ${name}を 装備する？${drop ? `（両手もちなので ${itemName(drop)}は はずす）` : ""}`)) {
        toggleEquip(c, it);
        p.log.textContent = `${c.name}は ${name}を ひきだして そうびした。`;
      }
    }
  }
}
