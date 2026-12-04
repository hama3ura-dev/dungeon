// ダンジョン内のキャンプ画面と、確認用の小さな窓
// #menu-layer をダンジョン（と戦闘）の上に重ねて表示する

import { state, alive, JOBS } from "./state.js";
import { spellsFor } from "./spells/index.js";
import { expNeeded, RULES } from "./rules.js";
import { ITEMS } from "./items/index.js";
import { openPanel, choose, BACK, renderParty, statusText, avatar, fixAvatars } from "./ui.js";
import { equipMenu, toolMenu, giveMenu, campCtx, charHeaderHtml, itemsHtml } from "./itemmenu.js";
import { isTool, isEquipment, itemName, itemDesc, recalc, MAX_ITEMS } from "./inventory.js";
import { reorderParty } from "./party.js";
import { esc, chance } from "./util.js";
import { bgmEnabled, setBgm } from "./bgm.js";

const layer = document.getElementById("menu-layer");

/** キャラクターの詳しい情報（スマホ縦画面用のカード。キャンプと酒場で使う） */
export function detailTable(chars, { mark } = {}) {
  return `<div class="ccards">${chars.map(c => `
    <div class="ccard ${alive(c) ? "" : "dead"}">
      ${avatar(c, "md")}
      <div class="cc-body">
        <div class="cc-head">
          <b>${mark ? `<span class="mark">${mark(c)}</span>` : ""}${esc(c.name)}</b>
          <span>${JOBS[c.job].name} Lv${c.level}${c.exp >= expNeeded(c.level) ? ` <span class="badge">LvUP</span>` : ""}</span>
        </div>
        <div class="cc-line">HP ${c.hp}/${c.maxHp}${c.maxMp ? `　MP ${c.mp}/${c.maxMp}` : ""}　<span class="muted">${statusText(c)}</span></div>
        <div class="cc-line muted">力${c.str} 知${c.int} 信${c.pie} 体${c.vit} 速${c.agi} 運${c.luk}</div>
        <div class="cc-line muted">攻撃 ${c.weapon.min}-${c.weapon.max}　防御 ${c.def}　EXP ${c.exp}/${expNeeded(c.level)}</div>
      </div>
    </div>`).join("")}</div>`;
}

/** キャンプを開く（閉じるまで待つ）。酒場からも「パーティー」の画面として開く */
export async function openCamp(title = "キャンプ") {
  const p = openPanel(layer, title);
  const draw = () => {
    p.body.innerHTML = detailTable(state.party) + `<p class="gold">所持金 ${state.gold} G</p>`;
    fixAvatars(p.body);
    renderParty();
  };

  while (true) {
    draw();
    const members = state.party.filter(alive);
    const casters = members.filter(c => spellsFor(c, { camp: true }).some(s => s.mp <= c.mp));
    const thieves = members.filter(c => c.job === "thief");
    const unknowns = state.party.flatMap(c => c.items.filter(i => i.known === false).map(it => ({ c, it })));

    const cmd = await choose(p.cmd, "", [
      { label: "じゅもん", value: "spell", disabled: !casters.length },
      { label: "どうぐ",   value: "item",  disabled: !members.some(c => c.items.some(isTool)) },
      { label: "そうび",   value: "equip", disabled: !members.some(c => c.items.some(isEquipment)) },
      { label: "わたす",   value: "give",  disabled: !state.party.some(c => c.items.length) || state.party.length < 2,
        note: "持ち物を 仲間に わたす" },
      { label: "かんてい", value: "appraise", disabled: !thieves.length || !unknowns.length,
        note: !thieves.length ? "盗賊が いない" : unknowns.length ? `未鑑定 ${unknowns.length}個` : "未鑑定品は ない" },
      { label: "ならびかえ", value: "order", disabled: state.party.length < 2, note: "前列・後列を 入れかえる" },
      { label: `BGM：${bgmEnabled() ? "ON" : "OFF"}`, value: "bgm", note: "音楽を 鳴らす・止める" },
      { label: "とじる",   value: BACK, note: "Esc" },
    ]);
    if (cmd === BACK) { p.close(); return; }

    if (cmd === "bgm") setBgm(!bgmEnabled());

    if (cmd === "order") await reorderParty(p, draw);

    if (cmd === "spell") await campSpell(p, casters);

    if (cmd === "appraise") await appraise(p, thieves, unknowns);

    if (cmd === "give") {
      // わたす人は 倒れた 仲間でも よい（倒れた 仲間の 荷物を 受け取れるように）
      const from = await choose(p.cmd, "だれが わたす？", [
        ...state.party.map(c => ({ label: c.name, value: c, char: c, disabled: !c.items.length,
                                   note: `持ち物 ${c.items.length}/${MAX_ITEMS}${alive(c) ? "" : "　たおれている"}` })),
        { label: "もどる", value: BACK },
      ]);
      if (from === BACK) continue;
      const redraw = () => { p.body.innerHTML = charHeaderHtml(from) + itemsHtml(from); fixAvatars(p.body); renderParty(); };
      await giveMenu(p, from, state.party, redraw);
    }

    if (cmd === "item" || cmd === "equip") {
      const holders = members.filter(c => c.items.some(cmd === "item" ? isTool : isEquipment));
      const c = await choose(p.cmd, "だれの？", [
        ...holders.map(c => ({ label: c.name, value: c, char: c })),
        { label: "もどる", value: BACK },
      ]);
      if (c === BACK) continue;
      const redraw = () => { p.body.innerHTML = charHeaderHtml(c) + itemsHtml(c); fixAvatars(p.body); renderParty(); };
      if (cmd === "item") { redraw(); await toolMenu(p, c, state.party, redraw); }
      else await equipMenu(p, c, redraw);
    }
  }
}

async function campSpell(p, casters) {
  const c = await choose(p.cmd, "だれが となえる？", [
    ...casters.map(c => ({ label: c.name, value: c, char: c, note: `MP ${c.mp}/${c.maxMp}` })),
    { label: "もどる", value: BACK },
  ]);
  if (c === BACK) return;

  const s = await choose(p.cmd, `${c.name}の じゅもん`, [
    ...spellsFor(c, { camp: true }).map(s => ({
      label: s.name, value: s, disabled: s.mp > c.mp, note: `MP${s.mp}　${s.desc}` })),
    { label: "もどる", value: BACK },
  ]);
  if (s === BACK) return;

  let targets;
  if (s.target === "ally") {
    const t = await choose(p.cmd, "だれに となえる？", [
      ...state.party.filter(alive).map(t => ({
        label: t.name, value: t, char: t, note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}` })),
      { label: "もどる", value: BACK },
    ]);
    if (t === BACK) return;
    targets = [t];
  } else {
    targets = state.party.filter(alive);
  }

  c.mp -= s.mp;
  const lines = [];
  await s.effect(campCtx(lines), c, targets);
  p.log.textContent = `${c.name}は ${s.name}を となえた。 ${lines.join(" ")}`;
}

/**
 * 盗賊の 鑑定（無料・確率）。失敗した品は、その盗賊の レベルが 上がるまで もう一度 ためせない。
 * 失敗の 記録は アイテムの fail: { 盗賊の id: 失敗したときの レベル } に 残す
 */
async function appraise(p, thieves, unknowns) {
  const c = thieves.length === 1 ? thieves[0] : await choose(p.cmd, "だれが 鑑定する？", [
    ...thieves.map(c => ({ label: c.name, value: c, char: c, note: `Lv${c.level}` })),
    { label: "もどる", value: BACK },
  ]);
  if (c === BACK) return;

  const key = c.id ?? c.name;
  const blocked = it => it.fail?.[key] >= c.level;
  const pickItem = await choose(p.cmd, `${c.name}が 鑑定する（無料）`, [
    ...unknowns.map(u => {
      const rate = RULES.appraiseChance(c, ITEMS[u.it.id].price);
      return { label: `${itemName(u.it)}（${u.c.name}）`, value: u, disabled: blocked(u.it),
               note: blocked(u.it) ? "レベルが 上がるまで わからない" : rate >= 70 ? "わかりそう" : rate >= 40 ? "むずかしそう" : "かなり むずかしい" };
    }),
    { label: "もどる", value: BACK },
  ]);
  if (pickItem === BACK) return;

  const { c: owner, it } = pickItem;
  if (chance(RULES.appraiseChance(c, ITEMS[it.id].price))) {
    it.known = true;
    delete it.fail;
    recalc(owner);
    p.log.textContent = `${c.name}は じっくり しらべた。……これは『${itemName(it)}』だ！ ${itemDesc(it)}`;
  } else {
    it.fail = { ...it.fail, [key]: c.level };
    p.log.textContent = `${c.name}は じっくり しらべた。……しかし 正体は わからなかった。（武器屋なら 確実に 鑑定できる）`;
  }
}

/** 文章と選択肢だけの小さな窓。選ばれた value を返す */
export async function ask(title, text, options) {
  const p = openPanel(layer, title);
  p.body.innerHTML = `<p>${esc(text).replace(/\n/g, "<br>")}</p>`;
  const r = await choose(p.cmd, "", options);
  p.close();
  return r;
}
