// 持ち物・装備の画面部品（武器屋・キャンプ・ステータス画面で 使う）

import { JOBS } from "./jobs.js";
import { alive } from "./state.js";
import { ITEMS } from "./items/index.js";
import { itemName, itemDesc, canEquip, toggleEquip, isEquipment, isTool, removeItem, recalc, MAX_ITEMS } from "./inventory.js";
import { RULES } from "./rules.js";
import { choose, BACK, avatar, yesNo } from "./ui.js";
import { esc, chance } from "./util.js";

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

/**
 * 持ち物を 仲間に わたす（キャンプ用）。from が わたす人、members が わたせる 相手の 候補。
 * 装備中の 物は「はずして わたす？」と 聞いてから わたす。鑑定の 状態（known）は そのまま
 */
export async function giveMenu(p, from, members, redraw) {
  while (true) {
    redraw();
    if (!from.items.length) { p.log.textContent = `${from.name}の 持ち物は もう ない。`; return; }
    const it = await choose(p.cmd, `${from.name}は どれを わたす？`, [
      ...from.items.map(i => ({ label: `${i.eq ? "E " : ""}${itemName(i)}`, value: i,
                                note: i.eq ? "装備中" : itemDesc(i) })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    const name = itemName(it);

    if (it.eq && !(await yesNo(p.cmd, `${name}は 装備中だ。はずして わたす？`))) continue;

    const isKey = ITEMS[it.id].type === "key";
    const to = await choose(p.cmd, `${name}を だれに わたす？`, [
      ...members.filter(c => c !== from).map(c => {
        const full = c.items.length >= MAX_ITEMS && !isKey;
        const eqNote = isEquipment(it) ? (canEquip(c, it) ? "　装備できる" : "　装備できない") : "";
        return { label: c.name, value: c, char: c, disabled: full,
                 note: full ? "持ち物が いっぱい" : `持ち物 ${c.items.length}/${MAX_ITEMS}${eqNote}` };
      }),
      { label: "もどる", value: BACK },
    ]);
    if (to === BACK) continue;

    if (it.eq) toggleEquip(from, it);          // はずす
    removeItem(from, it);
    to.items.push(it);
    p.log.textContent = `${from.name}は ${name}を ${to.name}に わたした。`;

    if (isEquipment(it) && it.known !== false && canEquip(to, it)) {
      redraw();
      if (await yesNo(p.cmd, `${to.name}は すぐに ${name}を 装備する？`)) {
        toggleEquip(to, it);
        p.log.textContent = `${from.name}は ${name}を ${to.name}に わたした。${to.name}は ${name}を そうびした。`;
      }
    }
  }
}

/**
 * 道具を使う（キャンプ・ステータス画面用）。
 * opts.inDungeon：塔の 中の キャンプなら true（きかんのまきもの など campOnly の 道具が 使える）。
 * きかんのまきもので 入り口へ もどるときは "entrance" を 返す
 */
export async function toolMenu(p, c, targets, redraw, opts = {}) {
  const tools = c.items.filter(isTool);
  const it = await choose(p.cmd, `${c.name}の どうぐ`, [
    ...tools.map(it => {
      const off = ITEMS[it.id].campOnly && !opts.inDungeon;
      return { label: itemName(it), value: it, disabled: off, note: off ? "塔の 中の キャンプで 使う" : ITEMS[it.id].desc };
    }),
    { label: "もどる", value: BACK },
  ]);
  if (it === BACK) return;
  let t = null;
  if (!ITEMS[it.id].noTarget) {
    t = await choose(p.cmd, "だれに つかう？", [
      ...targets.filter(alive).map(t => ({
        label: t.name, value: t, char: t, note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}` })),
      { label: "もどる", value: BACK },
    ]);
    if (t === BACK) return;
  }
  const name = itemName(it);
  removeItem(c, it);
  const lines = [];
  await ITEMS[it.id].use(campCtx(lines), c, t);
  p.log.textContent = `${c.name}は ${name}を つかった。 ${lines.join(" ")}`;
  redraw();
  if (lines.warp) return "entrance";
}

/**
 * 盗賊の 鑑定（無料・確率）。失敗した品は、その盗賊の レベルが 上がるまで もう一度 ためせない。
 * キャンプと ステータス画面で 使う。unknowns は [{ c: 持ち主, it: アイテム }]
 * 失敗の 記録は アイテムの fail: { 盗賊の id: 失敗したときの レベル } に 残す
 */
export async function appraiseMenu(p, thieves, unknowns) {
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
      if (t.status[status]) { delete t.status[status]; lines.push(status === "sleep" ? `${t.name}は目をさました。` : `${t.name}の毒が消えた。`); }
      else lines.push(`${t.name}には効き目がなかった。`);
    },
    buffDef: async () => {},
    buffStr: async () => {},
    // 戦闘不能の 仲間を HP1で いきかえらせる（pct% で 成功）
    async revive(t, pct) {
      if (alive(t)) { lines.push(`${t.name}には効き目がない。`); return; }
      if (!chance(pct)) { lines.push(`${t.name}は いきかえらなかった……`); return; }
      t.hp = 1;
      t.status = {};
      lines.push(`${t.name}は いきかえった！（HP 1）`);
    },
    // 街へ もどる（かえりみち）。キャンプを 閉じて main.js が 街へ 行く
    async returnTown() { lines.town = true; },
    // 塔の 1階の 入り口へ もどる（きかんのまきもの）。キャンプを 閉じて main.js が 1階へ 行く
    async warpEntrance() { lines.warp = true; lines.push("まばゆい 光に つつまれた……"); },
  };
}
