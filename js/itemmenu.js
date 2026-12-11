// 持ち物・装備の画面部品（武器屋・キャンプ・ステータス画面で 使う）

import { JOBS } from "./jobs.js";
import { state, alive } from "./state.js";
import { spellsFor } from "./spells/index.js";
import { ITEMS } from "./items/index.js";
import { itemName, itemDesc, canEquip, canWearNow, shieldBlocker, shieldToDrop, toggleEquip, isEquipment, isTool, removeItem, recalc, MAX_ITEMS } from "./inventory.js";
import { RULES } from "./rules.js";
import { choose, BACK, avatar, yesNo } from "./ui.js";
import { esc, chance } from "./util.js";
import { playSe, bgmEnabled } from "./bgm.js";

/** 呪文の 効果音（js/sounds.js の spell）の 長さ。鳴り終わってから 効き目と 回復の 音を 出す（戦闘と 同じ 順） */
const SPELL_SE_MS = 900;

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
        disabled: !it.eq && !canWearNow(c, it),
        note: !canEquip(c, it) ? "この職業は装備できない"
            : !it.eq && shieldBlocker(c, it) ? `両手もちの ${itemName(shieldBlocker(c, it))}を 装備中`
            : itemDesc(it),
      })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    const drop = shieldToDrop(c, it);              // 両手もちの 武器を 持つと はずれる 盾
    toggleEquip(c, it);
    p.log.textContent = it.eq ? `${c.name}は ${itemName(it)}を そうびした。${drop ? `両手で 持つので ${itemName(drop)}を はずした。` : ""}`
                              : `${c.name}は ${itemName(it)}を はずした。`;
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

    if (isEquipment(it) && it.known !== false && canWearNow(to, it)) {
      redraw();
      const drop = shieldToDrop(to, it);
      if (await yesNo(p.cmd, `${to.name}は すぐに ${name}を 装備する？${drop ? `（両手もちなので ${itemName(drop)}は はずす）` : ""}`)) {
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
/* キャンプ（と ステータス画面）で 使える 物・呪文が あるか。ない ときは メニューの「どうぐ」「じゅもん」を グレーに する
   inDungeon：塔の 中で、かえりみち・きかん・きかんのまきもの（campOnly）を 使える ところ */
export const usableTools = (c, inDungeon) => alive(c) ? c.items.filter(it => isTool(it) && (inDungeon || !ITEMS[it.id].campOnly)) : [];
export const usableSpells = (c, inDungeon) => alive(c)
  ? spellsFor(c, { camp: true }).filter(s => s.mp <= c.mp && (inDungeon || !s.campOnly)) : [];
/** campOnly の 物・呪文が 使えない ときの 説明（街では「塔の 中で」、塔の 中で ステータス画面を キャンプの 上に 重ねた ときは「キャンプから」） */
const offNote = opts => opts.offNote ?? "塔の 中の キャンプで 使う";

export async function toolMenu(p, c, targets, redraw, opts = {}) {
  const tools = c.items.filter(isTool);
  const it = await choose(p.cmd, `${c.name}の どうぐ`, [
    ...tools.map(it => {
      const off = ITEMS[it.id].campOnly && !opts.inDungeon;
      return { label: itemName(it), value: it, disabled: off, note: off ? offNote(opts) : ITEMS[it.id].desc };
    }),
    { label: "もどる", value: BACK },
  ]);
  if (it === BACK) return;
  let t = null;
  if (!ITEMS[it.id].noTarget) {
    // 効かない 人は 選べない（灰色）：やくそうは HPが 満タンの 人、どくけしそうは 毒で ない 人（呪文の spellMenu と 同じ）
    const { heals, cures } = ITEMS[it.id];
    const useless = t => heals ? t.hp >= t.maxHp : cures ? !t.status[cures] : false;
    t = await choose(p.cmd, "だれに つかう？", [
      ...targets.filter(alive).map(t => ({
        label: t.name, value: t, char: t, disabled: useless(t),
        note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}${useless(t) ? (heals ? "　HP まんたん" : "　どくでは ない") : ""}` })),
      { label: "もどる", value: BACK },
    ], { glow: false });
    if (t === BACK) return;
  }
  const name = itemName(it);
  removeItem(c, it);
  const lines = [];
  await ITEMS[it.id].use(campCtx(lines), c, t);
  if (lines.healed) playSe("heal");        // HP が 回復したら 回復の 音（道具は 呪文の 音なし）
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

/**
 * キャンプの じゅもん：c が となえる 呪文を 選んで 使う（キャンプの「じゅもん」と ステータス画面の「じゅもん」）
 * opts.inDungeon：かえりみち・きかん を 使える。opts.offNote：使えない ときの 説明
 * @returns "town"（かえりみち）/ "entrance"（きかん）/ undefined
 */
export async function spellMenu(p, c, redraw, opts = {}) {
  const s = await choose(p.cmd, `${c.name}の じゅもん（MP ${c.mp}/${c.maxMp}）`, [
    ...spellsFor(c, { camp: true }).map(s => {
      const off = s.campOnly && !opts.inDungeon;
      return { label: s.name, value: s, disabled: off || s.mp > c.mp,
               note: `MP${s.mp}　${off ? offNote(opts) : s.short ?? s.desc}` };   // ボタンには 短い 説明
    }),
    { label: "もどる", value: BACK },
  ]);
  if (s === BACK) return;

  let targets;
  if (s.targetDead) {
    // よみがえり：戦闘不能の 仲間を 選ぶ
    const dead = state.party.filter(t => !alive(t));
    if (!dead.length) { p.log.textContent = "戦闘不能の 仲間は いない。"; return; }
    const t = await choose(p.cmd, "だれに となえる？", [
      ...dead.map(t => ({ label: t.name, value: t, char: t, note: "たおれている" })),
      { label: "もどる", value: BACK },
    ], { glow: false });   // カードは 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (t === BACK) return;
    targets = [t];
  } else if (s.target === "ally") {
    // パーティーに いない 人（酒場で 待つ 人）は 自分に だけ
    const allies = state.party.includes(c) ? state.party : [c];
    // 効かない 人は 選べない（灰色）：どくけしは 毒で ない 人、回復は HPが 満タンの 人
    const cure = s.id === "antidote";
    const useless = t => cure ? !t.status.poison : t.hp >= t.maxHp;
    const t = await choose(p.cmd, "だれに となえる？", [
      ...allies.filter(alive).map(t => ({
        label: t.name, value: t, char: t, disabled: useless(t),
        note: `HP ${t.hp}/${t.maxHp}${t.status.poison ? "　どく" : ""}${useless(t) ? (cure ? "　どくでは ない" : "　HP まんたん") : ""}` })),
      { label: "もどる", value: BACK },
    ], { glow: false });   // カードは 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (t === BACK) return;
    targets = [t];
  } else {
    targets = (state.party.includes(c) ? state.party : [c]).filter(alive);
  }

  c.mp -= s.mp;
  redraw?.();                              // MP が へった ところを 先に 見せる
  // 戦闘と 同じ：呪文の 音 →（鳴り終わったら）効き目。HP が 回復したら 回復の 音（キャンプ・ステータス画面の どちらも ここ）
  p.log.textContent = `${c.name}は ${s.name}を となえた。`;
  playSe("spell");
  if (bgmEnabled()) await new Promise(r => setTimeout(r, SPELL_SE_MS));
  const lines = [];
  await s.effect(campCtx(lines), c, targets);
  if (lines.healed) playSe("heal");
  p.log.textContent = `${c.name}は ${s.name}を となえた。 ${lines.join(" ")}`;
  redraw?.();
  if (lines.town) return "town";
  if (lines.warp) return "entrance";       // きかん：塔の 1階の 入り口へ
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
      if (t.hp > before) lines.healed = true;     // 回復の 音を 鳴らす 目じるし（呪文は spellMenu が 鳴らす）
      lines.push(`${t.name}のHPが${t.hp - before}回復した。`);
    },
    inflict: async () => {},
    async cure(t, status) {
      if (t.status[status]) { delete t.status[status]; lines.healed = true; lines.push(status === "sleep" ? `${t.name}は目をさました。` : `${t.name}の毒が消えた。`); }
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
    // ほしあかり：街に もどるまで 3Dの 景色が 先まで 見える（ほしあかりのランタンと 同じ。main.js の updateSight）
    async starlight() {
      const again = !!state.flags.starlight;
      state.flags.starlight = true;
      lines.push(again ? "星の あかりを ともし直した。（街に もどるまで 続く）" : "星の あかりが ともり、遠くまで 見えるように なった！（街に もどるまで 続く）");
    },
    // 塔の 1階の 入り口へ もどる（きかんのまきもの）。キャンプを 閉じて main.js が 1階へ 行く
    async warpEntrance() { lines.warp = true; lines.push("まばゆい 光に つつまれた……"); },
  };
}
