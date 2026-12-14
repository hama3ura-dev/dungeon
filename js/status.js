// パーティーの ステータス画面（1人ずつの 詳しい 画面）
//
// 開き方：画面下の 仲間の カードを タップ（選ぶ 場面 以外）／キャンプの「ステータス」／酒場の「なかま」→「仲間いちらん」
// メニュー：前へ・次へ・じゅもん・どうぐ（中に つかう・そうび・わたす・すてる・ならべかえ・かんてい・倉庫）・とじる
// 酒場で 開いた ときだけ：パーティーに 入れる／はずす・キャラクターを 消す（倉庫は どうぐの 中）
// #status-layer を いちばん 上に 重ねる。重ねている あいだ、下の 画面の choose() は キーに 反応しない（ui.js の pushModal）。
// 見出しの 背景は Misskey の バナー画像（c.banner）。ない 人は 職業ごとの 色。

import { state, alive, frontRow, JOBS, MAX_PARTY } from "./state.js";
import { expNeeded, STAT_NAME } from "./rules.js";
import { SPELLS, spellsFor } from "./spells/index.js";
import { ITEMS } from "./items/index.js";
import { itemName, itemDesc, isEquipment, hasRanged, removeItem, sortItems, MAX_ITEMS } from "./inventory.js";
import { openPanel, choose, BACK, yesNo, avatar, fixAvatars, renderParty, statusText, pushModal, popModal, place } from "./ui.js";
import { equipMenu, giveMenu, toolMenu, appraiseMenu, spellMenu, usableTools, usableSpells } from "./itemmenu.js";
import { putMenu, takeMenu, STORAGE_MAX } from "./storage.js";
import { parseMisskeyUrl, fetchMisskeyProfile } from "./sns.js";
import { esc } from "./util.js";

const layer = document.getElementById("status-layer");

// バナーが ない 人の 背景（職業ごとの 色）
const JOB_BG = {
  fighter: "linear-gradient(135deg, #6b2a22, #2a1510)",
  thief:   "linear-gradient(135deg, #2f5a38, #12201a)",
  priest:  "linear-gradient(135deg, #3a5a86, #151c2c)",
  mage:    "linear-gradient(135deg, #5a3f86, #1c1430)",
};
const SLOTS = [["weapon", "武器"], ["armor", "鎧"], ["shield", "盾"], ["accessory", "装飾品"]];

let current = null;   // 開いている あいだ：{ show(c) } … ほかの カードを タップしたら その人に 切りかえる
const tried = new Set();   // この タブで バナーを 取りに いった 人（失敗しても 何度も 取りに いかない）

/** 開いているか */
export const statusOpen = () => !!current;

/**
 * ステータス画面を 開く（閉じるまで 待つ）。開いていれば その人に 切りかえる
 * @param list 左右で 切りかえる 順番（省略：パーティーに いれば パーティー、いなければ 登録した 全員）
 * @param opts.inDungeon 塔の 中で、かえりみち・きかん・きかんのまきもの を 使える（開いた 側が 街・入口へ 移す）
 * @param opts.offNote  それらを 使えない ときの 説明
 * @returns "town"（かえりみち）/ "entrance"（きかん・きかんのまきもの）/ undefined
 */
export async function openStatus(c, list, opts = {}) {
  if (current) { current.show(c); return; }
  const where = { inDungeon: !!opts.inDungeon, offNote: opts.offNote };
  list ??= state.party.includes(c) ? state.party : state.roster;

  pushModal();
  const p = openPanel(layer, "ステータス");
  p.body.parentElement.classList.add("st-panel");
  let idle = null;   // メニューを 待っている あいだの AbortController（カードの タップで 切りかえ）
  current = { show: x => { if (idle && x !== c) idle.abort({ go: x }); } };

  const draw = () => { p.body.innerHTML = statusHtml(c, list); fixAvatars(p.body); renderParty(); };

  try {
    while (true) {
      draw();
      loadBanner(c, () => { if (current && p.body.isConnected) draw(); });
      const inParty = state.party.includes(c);
      const n = list.indexOf(c);
      const full = state.party.length >= MAX_PARTY;
      idle = new AbortController();
      const cmd = await choose(p.cmd, "", [
        { label: "← 前へ", value: "prev", disabled: list.length < 2, note: list.length > 1 ? list[(n - 1 + list.length) % list.length].name : "" },
        { label: "次へ →", value: "next", disabled: list.length < 2, note: list.length > 1 ? list[(n + 1) % list.length].name : "" },
        // じゅもん：キャンプで 使える 呪文が あれば ふつうの 色、なければ グレー
        { label: "じゅもん", value: "spell", disabled: !usableSpells(c, where.inDungeon).length,
          note: c.maxMp ? `MP ${c.mp}/${c.maxMp}` : "" },
        // どうぐ：持ち物が 1つも ない ときだけ グレー（酒場では 倉庫から ひきだせるので、倉庫に 物が あれば 開ける）
        { label: "どうぐ", value: "items", disabled: !c.items.length && !(place.tavern && state.storage?.length),
          note: `持ち物 ${c.items.length}/${MAX_ITEMS}` },
        ...(place.tavern ? [
          inParty
            ? { label: "はずす", value: "leave", note: "酒場で 待つ" }
            : { label: "入れる", value: "join", disabled: full, note: full ? `満員 ${state.party.length}/${MAX_PARTY}` : `パーティーへ ${state.party.length}/${MAX_PARTY}` },
          { label: "消す", value: "delete", note: "もどせない", cls: "danger" },   // 赤く（もどせない 操作）
        ] : []),
        { label: "とじる", value: BACK, note: "Esc" },
      ], { signal: idle.signal });
      idle = null;

      if (cmd === BACK) return;
      if (cmd?.go) { c = cmd.go; if (!list.includes(c)) list = state.party.includes(c) ? state.party : state.roster; continue; }
      if (cmd === "prev") c = list[(n - 1 + list.length) % list.length];
      if (cmd === "next") c = list[(n + 1) % list.length];
      if (cmd === "spell") {
        const r = await spellMenu(p, c, draw, where);
        if (r === "town" || r === "entrance") return r;
      }
      if (cmd === "items") {
        if ((await itemsMenu(p, c, draw, where)) === "entrance") return "entrance";
      }
      if (cmd === "join") {
        state.partyIds.push(c.id);
        p.log.textContent = `${c.name}が パーティーに 加わった（後ろに 並ぶ）。`;
        list = state.roster;
      }
      if (cmd === "leave") {
        state.partyIds = state.partyIds.filter(id => id !== c.id);
        p.log.textContent = `${c.name}は 酒場で 待つことに なった。`;
        list = state.roster;
      }
      if (cmd === "delete") {
        const orb = c.items.some(i => i.id === "orb") ? "星のオーブも 失われる。" : "";
        if (await yesNo(p.cmd, `${c.name}を 消す？ 持ち物も なくなり、元には もどせない（残したい 物は 先に 倉庫へ）。${orb}`)) {
          const name = c.name;
          state.roster = state.roster.filter(x => x !== c);
          state.partyIds = state.partyIds.filter(id => id !== c.id);
          document.querySelector("#town-layer .m-log")?.replaceChildren(`${name}は 旅立っていった……`);
          return;
        }
      }
    }
  } finally {
    current = null;
    p.close();
    renderParty();
    popModal();                 // カードを 描き直して から（カーソルを 元の カードへ もどす）
  }
}

/**
 * どうぐ（1人ぶんの 持ち物の メニュー）：つかう・そうび・わたす・すてる・ならべかえ・かんてい（盗賊）・倉庫（酒場）
 * ならべかえ までの 5つは だれでも 同じ 番号（1〜5）。人や 場所で 増える ものは その 後ろ。
 * ステータス画面と キャンプの「どうぐ」で 使う。できない ものは グレー
 * @param opts.inDungeon かえりみち・きかんのまきもの を 使える / opts.offNote 使えない ときの 説明
 * @returns "entrance"（きかんのまきもので 入口へ）/ undefined
 */
export async function itemsMenu(p, c, redraw, opts = {}) {
  while (true) {
    redraw();
    const inParty = state.party.includes(c);
    const thief = c.job === "thief";
    const unknowns = thief ? unknownItems(c) : [];
    const cmd = await choose(p.cmd, `${c.name}の どうぐ（持ち物 ${c.items.length}/${MAX_ITEMS}）`, [
      { label: "つかう",   value: "use",   disabled: !usableTools(c, opts.inDungeon).length,
        note: alive(c) ? "" : "たおれている" },
      { label: "そうび",   value: "equip", disabled: !c.items.some(isEquipment) },
      { label: "わたす",   value: "give",  disabled: !inParty || state.party.length < 2 || !c.items.length,
        note: inParty ? "" : "パーティーだけ" },
      { label: "すてる",   value: "drop",  disabled: !c.items.some(canDrop) },
      { label: "ならべかえ", value: "sort", disabled: c.items.length < 2, note: "この人の 持ち物を 装備中 → 装備していない → 道具 の 順に" },
      ...(thief ? [{ label: "かんてい", value: "appraise", disabled: !alive(c) || !unknowns.length,
                     note: unknowns.length ? `未鑑定 ${unknowns.length}個` : "未鑑定品は ない" }] : []),
      ...(place.tavern ? [{ label: "倉庫", value: "store", note: `${(state.storage ?? []).length}/${STORAGE_MAX}` }] : []),
      { label: "もどる", value: BACK },
    ]);
    if (cmd === BACK) return;

    // つかう：パーティーの 人は 仲間に、待機中の 人は 自分に だけ
    if (cmd === "use" && (await toolMenu(p, c, inParty ? state.party : [c], redraw, opts)) === "entrance") return "entrance";
    if (cmd === "equip") await equipMenu(p, c, redraw);
    if (cmd === "give") await giveMenu(p, c, state.party, redraw);
    if (cmd === "drop") await dropMenu(p, c, redraw);
    if (cmd === "sort") {
      sortItems(c);
      p.log.textContent = `${c.name}の 持ち物を ならべかえた。`;
    }
    if (cmd === "appraise") await appraiseMenu(p, [c], unknowns);
    if (cmd === "store") {
      const s = await choose(p.cmd, "倉庫", [
        { label: "あずける", value: "put", disabled: !c.items.length || state.storage.length >= STORAGE_MAX },
        { label: "ひきだす", value: "take", disabled: !state.storage.length || c.items.length >= MAX_ITEMS,
          note: c.items.length >= MAX_ITEMS ? "持ち物が いっぱい" : "" },
        { label: "もどる", value: BACK },
      ]);
      if (s === "put") await putMenu(p, redraw, c);
      if (s === "take") await takeMenu(p, redraw, c);
    }
  }
}

/** すてられる 物：装備中（先に はずす）と 大事な 物（星のオーブ など）は すてられない */
const canDrop = it => !it.eq && ITEMS[it.id].type !== "key";

/** すてる：えらんで「すてる？」と たしかめてから 捨てる（もどせない） */
async function dropMenu(p, c, redraw) {
  while (true) {
    redraw();
    const it = await choose(p.cmd, `${c.name}は どれを すてる？`, [
      ...c.items.map(i => ({ label: `${i.eq ? "E " : ""}${itemName(i)}`, value: i, disabled: !canDrop(i),
        note: i.eq ? "装備中（先に そうびで はずす）" : ITEMS[i.id].type === "key" ? "大事な 物は すてられない" : itemDesc(i) })),
      { label: "もどる", value: BACK },
    ]);
    if (it === BACK) return;
    const name = itemName(it);
    if (!(await yesNo(p.cmd, `${name}を すてる？ もどせない。`))) continue;
    removeItem(c, it);
    p.log.textContent = `${c.name}は ${name}を すてた。`;
    if (!c.items.some(canDrop)) { redraw(); return; }
  }
}

/** 盗賊が 鑑定できる 品：自分と パーティーの 仲間の 未鑑定品（[{ c: 持ち主, it }]） */
function unknownItems(thief) {
  const owners = state.party.includes(thief) ? state.party : [thief, ...state.party];
  return owners.flatMap(c => c.items.filter(i => i.known === false).map(it => ({ c, it })));
}

/** バナー画像を まだ 取っていない 人（前に 召喚した 人・フォロワー一覧から 召喚した 人）は 取りにいく */
async function loadBanner(c, done) {
  if (c.banner !== undefined || !c.url || tried.has(c.id)) return;
  tried.add(c.id);
  try {
    const prof = await fetchMisskeyProfile(parseMisskeyUrl(c.url));
    c.banner = prof.banner;                  // "" は バナーなし（もう 取りに いかない）
    if (prof.icon) c.icon = prof.icon;
    done();
  } catch { /* つながらない ときは 職業の 色の まま */ }
}

function statusHtml(c, list) {
  const job = JOBS[c.job];
  const need = expNeeded(c);
  const pct = (v, max) => max ? Math.max(0, Math.min(100, Math.round(v / max * 100))) : 0;
  const row = !state.party.includes(c) ? "酒場で 待機中" : !alive(c) ? "戦闘不能" : frontRow(state.party).includes(c) ? "前列" : "後列";
  const bg = c.banner
    ? `linear-gradient(rgba(11,10,9,.25), rgba(11,10,9,.85)), url("${esc(c.banner)}") center / cover`
    : JOB_BG[c.job];
  const acct = (c.id ?? "").includes("@") ? `@${c.id}` : "";

  const stats = ["str", "int", "pie", "vit", "agi", "luk"].map(k =>
    `<div><span>${STAT_NAME[k]}</span><b>${c[k]}</b></div>`).join("");

  const eqRows = SLOTS.map(([type, label]) => {
    const it = c.items.find(i => i.eq && ITEMS[i.id].type === type);
    return `<tr><th>${label}</th><td>${it ? esc(itemName(it)) : `<span class="muted">なし</span>`}</td>
      <td class="muted">${it ? esc(itemDesc(it)) : ""}</td></tr>`;
  }).join("");

  const items = c.items.length
    ? `<ul class="st-items">${c.items.map(it => `<li><span class="eq">${it.eq ? "E" : ""}</span>${esc(itemName(it))}</li>`).join("")}</ul>`
    : `<p class="muted">持ち物は ない。</p>`;

  let spells = "";
  if (job.school) {
    const known = SPELLS.filter(s => s.school === job.school && s.level <= c.level);
    const next = SPELLS.filter(s => s.school === job.school && s.level > c.level).sort((a, b) => a.level - b.level)[0];
    const camp = new Set(spellsFor(c, { camp: true }));
    spells = `<h3>じゅもん</h3>
      ${known.length ? `<table class="detail st-spells">${known.map(s => `<tr>
        <td>${esc(s.name)}</td><td class="num">MP${s.mp}</td>
        <td class="muted">${esc(s.desc ?? "")}${camp.has(s) ? `<span class="tag">キャンプ</span>` : ""}${s.battle === false ? `<span class="tag">戦闘では つかえない</span>` : ""}</td></tr>`).join("")}</table>`
        : `<p class="muted">まだ 覚えていない。</p>`}
      ${next ? `<p class="muted">つぎは Lv${next.level} で「${esc(next.name)}」を 覚える。</p>` : ""}`;
  }

  return `
    <div class="st-head" style='background:${bg}'>
      ${avatar(c, "lg")}
      <div class="st-who">
        <div class="st-name">${esc(c.name)}${c.hero ? ` <span class="badge">主人公</span>` : ""}</div>
        <div class="st-acct">${esc(acct)}</div>
        <div>${job.name}　Lv${c.level}　<span class="muted">${row}</span></div>
      </div>
      <div class="st-page">${list.indexOf(c) + 1}/${list.length}</div>
    </div>

    <div class="st-bars">
      <div><span>HP</span><div class="bar hp"><i style="width:${pct(c.hp, c.maxHp)}%"></i></div><b>${c.hp}/${c.maxHp}</b></div>
      ${c.maxMp ? `<div><span>MP</span><div class="bar mp"><i style="width:${pct(c.mp, c.maxMp)}%"></i></div><b>${c.mp}/${c.maxMp}</b></div>` : ""}
      <div><span>EXP</span><div class="bar exp"><i style="width:${pct(c.exp, need)}%"></i></div><b>${c.exp}/${need}</b></div>
    </div>
    <p class="st-note">${c.exp >= need ? `<span class="badge">LvUP</span> 宿屋で 休むと レベルが 上がる` : `つぎの レベルまで あと ${need - c.exp}`}
      　<span class="muted">状態：${statusText(c)}</span></p>

    <h3>のうりょく</h3>
    <div class="st-stats">${stats}</div>
    <p class="st-note">攻撃 ${c.weapon.min}-${c.weapon.max}　防御 ${c.def}${hasRanged(c) ? `　<span class="tag">飛び道具：後列から 攻撃できる</span>` : ""}</p>

    <h3>そうび</h3>
    <table class="detail st-eq">${eqRows}</table>

    <h3>もちもの <span class="muted">${c.items.length}/${MAX_ITEMS}</span></h3>
    ${items}
    ${spells}`;
}
