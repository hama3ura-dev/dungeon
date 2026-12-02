// 持ち物・装備の画面部品（武器屋とキャンプの両方で使う）

import { JOBS } from "./jobs.js";
import { alive } from "./state.js";
import { ITEMS } from "./items/index.js";
import { itemName, itemDesc, canEquip, toggleEquip, isEquipment, isTool, removeItem, MAX_ITEMS } from "./inventory.js";
import { choose, BACK, avatar } from "./ui.js";
import { esc } from "./util.js";

/** キャラクターの見出し（アイコン・名前・攻撃・防御） */
export function charHeaderHtml(c) {
  return `<div class="char-head">${avatar(c, "md")}
    <div><b>${esc(c.name)}</b>　${JOBS[c.job].name} Lv${c.level}<br>
    <span class="muted">攻撃 ${esc(c.weapon.name)} ${c.weapon.min}-${c.weapon.max}　防御 ${c.def}</span></div></div>`;
}

/** 持ち物の一覧（E = 装備中） */
export function itemsHtml(c) {
  if (!c.items.length) return `<p class="muted">持ち物は ない。</p>`;
  const rows = c.items.map(it => `<tr>
      <td class="eq">${it.eq ? "E" : ""}</td>
      <td>${esc(itemName(it))}</td>
      <td class="muted">${esc(itemDesc(it))}</td></tr>`).join("");
  return `<div class="scroll"><table class="detail items">
    <thead><tr><th></th><th>持ち物（${c.items.length}/${MAX_ITEMS}）</th><th>性能</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

/** 装備の付け外し */
export async function equipMenu(p, c, redraw) {
  while (true) {
    redraw();
    const list = c.items.filter(isEquipment);
    const it = await choose(p.cmd, `${c.name}の そうび`, [
      ...list.map(it => ({
        label: `${it.eq ? "E " : ""}${itemName(it)}`,
        value: it,
        disabled: !canEquip(c, it),
        note: canEquip(c, it) ? itemDesc(it) : "この職業は装備できない",
      })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    toggleEquip(c, it);
    p.log.textContent = it.eq ? `${c.name}は ${itemName(it)}を そうびした。` : `${c.name}は ${itemName(it)}を はずした。`;
  }
}

/** 道具を使う（キャンプ用） */
export async function toolMenu(p, c, targets, redraw) {
  const tools = c.items.filter(isTool);
  const it = await choose(p.cmd, `${c.name}の どうぐ`, [
    ...tools.map(it => ({ label: itemName(it), value: it, note: ITEMS[it.id].desc })),
    { label: "もどる", value: BACK },
  ]);
  if (it === BACK) return;
  const t = await choose(p.cmd, "だれに つかう？", [
    ...targets.filter(alive).map(t => ({
      label: t.name, value: t, note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}` })),
    { label: "もどる", value: BACK },
  ]);
  if (t === BACK) return;
  const name = itemName(it);
  removeItem(c, it);
  const lines = [];
  await ITEMS[it.id].use(campCtx(lines), c, t);
  p.log.textContent = `${c.name}は ${name}を つかった。 ${lines.join(" ")}`;
  redraw();
}

/** キャンプで呪文や道具を使うときの道具（戦闘用 battleCtx と同じ名前の関数をそろえる） */
export function campCtx(lines) {
  return {
    log: async text => { lines.push(text); },
    damage: async () => {},
    async heal(t, n) {
      if (!alive(t)) { lines.push(`${t.name}には効き目がない。`); return; }
      const before = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + n);
      lines.push(`${t.name}のHPが${t.hp - before}回復した。`);
    },
    inflict: async () => {},
    async cure(t, status) {
      if (t.status[status]) { delete t.status[status]; lines.push(`${t.name}の毒が消えた。`); }
      else lines.push(`${t.name}には効き目がなかった。`);
    },
    buffDef: async () => {},
  };
}
