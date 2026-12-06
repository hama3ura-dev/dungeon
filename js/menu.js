// ダンジョン内のキャンプ画面と、確認用の小さな窓
// #menu-layer をダンジョン（と戦闘）の上に重ねて表示する

import { state, alive, JOBS } from "./state.js";
import { spellsFor } from "./spells/index.js";
import { expNeeded } from "./rules.js";
import { openPanel, choose, BACK, renderParty, statusText, avatar, fixAvatars } from "./ui.js";
import { equipMenu, toolMenu, giveMenu, appraiseMenu, campCtx, charHeaderHtml, itemsHtml } from "./itemmenu.js";
import { isTool, isEquipment, MAX_ITEMS } from "./inventory.js";
import { reorderParty } from "./party.js";
import { esc } from "./util.js";
import { bgmEnabled, setBgm } from "./bgm.js";
import { openStatus } from "./status.js";

const layer = document.getElementById("menu-layer");

/** キャラクターの詳しい情報（スマホ縦画面用のカード。酒場の「仲間いちらん」で 使う。待機中の 人も 見せるため）
 *  tap：カードを 押せる 見た目に する（押したときの 処理は 呼ぶ側で 付ける） */
export function detailTable(chars, { mark, tap } = {}) {
  return `<div class="ccards">${chars.map(c => `
    <div class="ccard ${alive(c) ? "" : "dead"}${tap ? " tap" : ""}"${tap ? ` role="button" tabindex="0"` : ""}>
      ${avatar(c, "md")}
      <div class="cc-body">
        <div class="cc-head">
          <b>${mark ? `<span class="mark">${mark(c)}</span>` : ""}${esc(c.name)}</b>
          <span>${JOBS[c.job].name} Lv${c.level}${c.exp >= expNeeded(c) ? ` <span class="badge">LvUP</span>` : ""}</span>
        </div>
        <div class="cc-line">HP ${c.hp}/${c.maxHp}${c.maxMp ? `　MP ${c.mp}/${c.maxMp}` : ""}　<span class="muted">${statusText(c)}</span></div>
        <div class="cc-line muted">力${c.str} 知${c.int} 信${c.pie} 体${c.vit} 速${c.agi} 運${c.luk}</div>
        <div class="cc-line muted">攻撃 ${c.weapon.min}-${c.weapon.max}　防御 ${c.def}　EXP ${c.exp}/${expNeeded(c)}</div>
      </div>
    </div>`).join("")}</div>`;
}

/**
 * キャンプを開く（閉じるまで待つ）。酒場からも「パーティー」の画面として開く。
 * かえりみちの じゅもんで 街へ もどるときは "town"、きかんのまきもの・きかんの じゅもんで 1階の 入り口へ もどるときは "entrance" を 返す
 * opts.inDungeon：塔の 中の キャンプなら true（きかんのまきものが 使える）
 */
export async function openCamp(title = "キャンプ", opts = {}) {
  const p = openPanel(layer, title);
  const draw = () => {
    // 仲間の 情報は 画面下の カード（タップで ステータス画面）に あるので、ここは 所持金だけ
    p.body.innerHTML = `<p class="gold">所持金 ${state.gold} G</p>`;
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
      { label: "ステータス", value: "status", note: "1人ずつ くわしく 見る（カードの タップでも）" },
      { label: `BGM：${bgmEnabled() ? "ON" : "OFF"}`, value: "bgm", note: "音楽を 鳴らす・止める" },
      { label: "とじる",   value: BACK, note: "Esc" },
    ]);
    if (cmd === BACK) { p.close(); return; }

    if (cmd === "bgm") setBgm(!bgmEnabled());

    if (cmd === "order") await reorderParty(p, draw);

    if (cmd === "status") {
      const c = await choose(p.cmd, "だれを 見る？", [
        ...state.party.map(c => ({ label: c.name, value: c, char: c })),
        { label: "もどる", value: BACK },
      ]);
      if (c !== BACK) await openStatus(c, state.party);
    }

    if (cmd === "spell") {
      const r = await campSpell(p, casters);
      if (r === "town" || r === "entrance") { p.close(); return r; }   // かえりみち・きかん
    }

    if (cmd === "appraise") await appraiseMenu(p, thieves, unknowns);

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
      if (cmd === "item") {
        redraw();
        if ((await toolMenu(p, c, state.party, redraw, { inDungeon: opts.inDungeon })) === "entrance") { p.close(); return "entrance"; }
      }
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
  if (s.targetDead) {
    // よみがえり：戦闘不能の 仲間を 選ぶ
    const dead = state.party.filter(t => !alive(t));
    if (!dead.length) { p.log.textContent = "戦闘不能の 仲間は いない。"; return; }
    const t = await choose(p.cmd, "だれに となえる？", [
      ...dead.map(t => ({ label: t.name, value: t, char: t, note: "たおれている" })),
      { label: "もどる", value: BACK },
    ]);
    if (t === BACK) return;
    targets = [t];
  } else if (s.target === "ally") {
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
  renderParty();
  if (lines.town) return "town";
  if (lines.warp) return "entrance";       // きかん：塔の 1階の 入り口へ
}

/** 文章と選択肢だけの小さな窓。選ばれた value を返す */
export async function ask(title, text, options, opts = {}) {
  const p = openPanel(layer, title);
  // opts.img を 付けると 文の 上に 絵（宝箱など）
  p.body.innerHTML = (opts.img ? `<img class="ask-img" src="${esc(opts.img)}" alt="">` : "") + `<p>${esc(text).replace(/\n/g, "<br>")}</p>`;
  const r = await choose(p.cmd, "", options);
  p.close();
  return r;
}
