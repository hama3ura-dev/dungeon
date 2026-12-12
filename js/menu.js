// ダンジョン内のキャンプ画面と、確認用の小さな窓
// #menu-layer をダンジョン（と戦闘）の上に重ねて表示する

import { state, alive, JOBS } from "./state.js";
import { expNeeded } from "./rules.js";
import { openPanel, choose, BACK, renderParty, statusText, avatar, fixAvatars } from "./ui.js";
import { spellMenu, usableSpells, charHeaderHtml, itemsHtml } from "./itemmenu.js";
import { MAX_ITEMS, itemName } from "./inventory.js";
import { ITEMS } from "./items/index.js";
import { FLOORS } from "./maps/index.js";
import { reorderParty } from "./party.js";
import { esc } from "./util.js";
import { bgmEnabled, setBgm } from "./bgm.js";
import { openStatus, itemsMenu } from "./status.js";

const layer = document.getElementById("menu-layer");

/** だいじなもの：宝箱で 拾った 各階の 鍵（state.flags.keys・各階の chests の keyName）と、仲間が 持つ 大事な 物（type "key"） */
function importantItems() {
  const keys = FLOORS.flatMap(m => Object.values(m.chests ?? {})
    .filter(d => d.key && state.flags.keys?.[m.id])
    .map(d => ({ name: d.keyName ?? `${m.name}の 鍵`, note: `${m.name}の 鍵の かかった 扉を 通れる` })));
  const held = state.party.flatMap(c => c.items.filter(i => ITEMS[i.id].type === "key")
    .map(i => ({ name: itemName(i), note: `${c.name}が 持っている。${ITEMS[i.id].desc ?? ""}` })));
  return [...keys, ...held];
}
function importantHtml(list) {
  const rows = list.map(x => `<tr><td>${esc(x.name)}</td><td class="muted">${esc(x.note)}</td></tr>`).join("");
  return `<div class="scroll"><table class="detail items">
    <thead><tr><th>だいじなもの</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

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
    const inDungeon = !!opts.inDungeon;
    const casters = members.filter(c => usableSpells(c, inDungeon).length);

    const cmd = await choose(p.cmd, "", [
      { label: "じゅもん", value: "spell", disabled: !casters.length },
      // どうぐ：だれを えらんで、つかう・そうび・わたす・すてる・ならべかえ・かんてい（ステータス画面と 同じ）
      { label: "どうぐ",   value: "items", disabled: !state.party.some(c => c.items.length) && !(opts.inDungeon && importantItems().length),
        note: "つかう・そうび・わたす・すてる・ならべかえ・かんてい" },
      { label: "ならびかえ", value: "order", disabled: state.party.length < 2, note: "前列・後列を 入れかえる" },
      { label: "ステータス", value: "status", note: "1人ずつ くわしく 見る（カードの タップでも）" },
      { label: `BGM：${bgmEnabled() ? "ON" : "OFF"}`, value: "bgm", note: "音楽を 鳴らす・止める" },
      ...(opts.inDungeon ? [{ label: "中断する", value: "suspend", note: "ここで セーブして タイトルへ" }] : []),
      { label: "とじる",   value: BACK, note: "Esc（とじると オートセーブ）" },
    ], { cardNav: true });   // 矢印キーで 下の カードへも 行ける（Enter で ステータス画面）
    if (cmd === BACK) { p.close(); return; }

    if (cmd === "bgm") setBgm(!bgmEnabled());

    if (cmd === "suspend") {
      const go = await choose(p.cmd, "ここで セーブして タイトルに もどる？（とちゅうから で ここから 再開できる）", [
        { label: "中断する", value: true },
        { label: "もどる", value: BACK },
      ]);
      if (go === true) { p.close(); return "suspend"; }
    }

    if (cmd === "order") await reorderParty(p, draw);

    if (cmd === "status") {
      const c = await choose(p.cmd, "だれを 見る？", [
        ...state.party.map(c => ({ label: c.name, value: c, char: c })),
        { label: "もどる", value: BACK },
      ]);
      if (c !== BACK) {
        const r = await openStatus(c, state.party, { inDungeon });   // ステータス画面の じゅもん・どうぐで 街・入口へ
        if (r === "town" || r === "entrance") { p.close(); return r; }
      }
    }

    if (cmd === "spell") {
      const r = await campSpell(p, casters, { inDungeon });
      if (r === "town" || r === "entrance") { p.close(); return r; }   // かえりみち・きかん
    }

    if (cmd === "items") {
      // たおれた 仲間も えらべる（荷物を わたす・すてる ため）。塔の 中では [もどる] の 右に [だいじなもの]（無ければ 灰色）
      let c;
      while (true) {
        const important = opts.inDungeon ? importantItems() : null;
        c = await choose(p.cmd, "だれの どうぐ？", [
          ...state.party.map(c => ({ label: c.name, value: c, char: c, disabled: !c.items.length,
                                     note: `持ち物 ${c.items.length}/${MAX_ITEMS}${alive(c) ? "" : "　たおれている"}` })),
          { label: "もどる", value: BACK },
          ...(important ? [{ label: "だいじなもの", value: "important", disabled: !important.length }] : []),
        ]);
        if (c !== "important") break;
        p.body.innerHTML = importantHtml(important);   // 見るだけ：[もどる] で「だれの どうぐ？」へ
        await choose(p.cmd, "", [{ label: "もどる", value: BACK }]);
        draw();
      }
      if (c === BACK) continue;
      const redraw = () => { p.body.innerHTML = charHeaderHtml(c) + itemsHtml(c); fixAvatars(p.body); renderParty(); };
      if ((await itemsMenu(p, c, redraw, { inDungeon })) === "entrance") { p.close(); return "entrance"; }
    }
  }
}

async function campSpell(p, casters, opts) {
  const c = await choose(p.cmd, "だれが となえる？", [
    ...casters.map(c => ({ label: c.name, value: c, char: c, note: `MP ${c.mp}/${c.maxMp}` })),
    { label: "もどる", value: BACK },
  ]);
  if (c === BACK) return;
  return spellMenu(p, c, renderParty, opts);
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
