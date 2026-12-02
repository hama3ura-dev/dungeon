// ダンジョン内のキャンプ画面と、確認用の小さな窓
// #menu-layer をダンジョン（と戦闘）の上に重ねて表示する

import { state, alive, JOBS } from "./state.js";
import { spellsFor } from "./spells/index.js";
import { expNeeded } from "./rules.js";
import { openPanel, choose, BACK, renderParty, statusText, avatar, fixAvatars } from "./ui.js";
import { equipMenu, toolMenu, campCtx, charHeaderHtml, itemsHtml } from "./itemmenu.js";
import { isTool, isEquipment } from "./inventory.js";
import { reorderParty } from "./party.js";
import { esc } from "./util.js";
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

    const cmd = await choose(p.cmd, "", [
      { label: "じゅもん", value: "spell", disabled: !casters.length },
      { label: "どうぐ",   value: "item",  disabled: !members.some(c => c.items.some(isTool)) },
      { label: "そうび",   value: "equip", disabled: !members.some(c => c.items.some(isEquipment)) },
      { label: "ならびかえ", value: "order", disabled: state.party.length < 2, note: "前列・後列を 入れかえる" },
      { label: `BGM：${bgmEnabled() ? "ON" : "OFF"}`, value: "bgm", note: "音楽を 鳴らす・止める" },
      { label: "とじる",   value: BACK, note: "Esc" },
    ]);
    if (cmd === BACK) { p.close(); return; }

    if (cmd === "bgm") setBgm(!bgmEnabled());

    if (cmd === "order") await reorderParty(p, draw);

    if (cmd === "spell") await campSpell(p, casters);

    if (cmd === "item" || cmd === "equip") {
      const holders = members.filter(c => c.items.some(cmd === "item" ? isTool : isEquipment));
      const c = await choose(p.cmd, "だれの？", [
        ...holders.map(c => ({ label: c.name, value: c })),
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
    ...casters.map(c => ({ label: c.name, value: c, note: `MP ${c.mp}/${c.maxMp}` })),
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
        label: t.name, value: t, note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}` })),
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

/** 文章と選択肢だけの小さな窓。選ばれた value を返す */
export async function ask(title, text, options) {
  const p = openPanel(layer, title);
  p.body.innerHTML = `<p>${esc(text).replace(/\n/g, "<br>")}</p>`;
  const r = await choose(p.cmd, "", options);
  p.close();
  return r;
}
