// モンスター図鑑（お城の メニューから 開く）
//
// 記録は state.flags.zukan["slime"] = { seen: true, kills: 3 }（js/battle.js が 戦闘で 書く）。
//   キーは モンスターの id。名前・絵・能力値は 毎回 js/monsters/ から 読むので、名前を 変えても 記録は 残る。
//   パーティーに 関係なく ゲーム全体で 1つ。
// 見え方：
//   出会って いない … 名前は ？？？、絵は 黒い 影
//   出会った（にげても よい）… 名前と 絵
//   倒した … 能力値・特技・経験値・ゴールド・弱点（戦闘で 見つけた もの。ボスは 倒せば ぜんぶ）・倒した 数
// 画面は #zukan-layer（下の パーティー表示も おおう 1枚の 画面）。もどると お城の メニューへ。

import { state } from "./state.js";
import { openPanel, choose, BACK } from "./ui.js";
import { esc } from "./util.js";
import { ELEMENTS } from "./rules.js";
import { FLOOR_MONSTERS, BOSSES } from "./monsters/index.js";
import { setMonsterArt } from "./monsterart.js";

/** 図鑑の 並び：1階の モンスター（弱い順）→ 1階の ボス → 2階 … */
const PAGES = FLOOR_MONSTERS.map((list, i) => ({
  floor: i + 1,
  list: [...list.map(def => ({ def, boss: false })), ...(BOSSES[i] ? [{ def: BOSSES[i], boss: true }] : [])],
}));
const ALL = PAGES.flatMap(pg => pg.list.map(e => ({ ...e, floor: pg.floor })));

const record = id => state.flags.zukan?.[id];
const seenCount = () => ALL.filter(e => record(e.def.id)?.seen).length;

/** 図鑑が 開いて いるか（酒場に 一度 入ったら。前の 版の セーブで 仲間が いる 人も 開く） */
export const zukanOpen = () => !!state.flags.tavern || state.roster.length > 0;
/** お城の ボタンの 説明 */
export const zukanNote = () => zukanOpen() ? `出会った モンスター ${seenCount()}／${ALL.length}` : "酒場に 行くと 見られる";

/** 図鑑を 開く。もどると 閉じて 終わる（お城の メニューへ） */
export async function openZukan() {
  const layer = document.getElementById("zukan-layer");
  const p = openPanel(layer, "モンスター図鑑");
  p.body.parentElement.classList.add("zk-panel");
  try {
    let page = 0, focus = null;
    while (true) {
      const pg = PAGES[page];
      p.setTitle(`モンスター図鑑　${pg.floor}階`);
      // その 階の 絵を 並べる（出会って いない ものは 黒い 影）
      p.body.innerHTML = `<p class="zk-count">出会った モンスター ${seenCount()}／${ALL.length}　倒した ${ALL.filter(e => record(e.def.id)?.kills).length}</p>
        <div class="zk-grid">${pg.list.map(e => `<div class="zk-thumb" role="button" tabindex="0" aria-label="${esc(nameOf(e))} の くわしい 画面">
          <figure class="${record(e.def.id)?.seen ? "" : "zk-unseen"}"><img alt=""></figure><span>${esc(nameOf(e))}</span></div>`).join("")}</div>`;
      p.body.querySelectorAll(".zk-thumb img").forEach((img, k) => setMonsterArt(img, pg.list[k].def));
      // 絵を タップ（Enter・Space）しても、下の ボタンと 同じく 詳しい 画面を 開く
      const ac = new AbortController();
      p.body.querySelectorAll(".zk-thumb").forEach((el, k) => {
        el.addEventListener("click", () => ac.abort(pg.list[k]));
        el.addEventListener("keydown", ev => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); ac.abort(pg.list[k]); }
        });
      });
      const pick = await choose(p.cmd, "", [
        { label: "← 前の階", value: "prev", note: `${PAGES[(page + PAGES.length - 1) % PAGES.length].floor}階` },
        { label: "次の階 →", value: "next", note: `${PAGES[(page + 1) % PAGES.length].floor}階` },
        ...pg.list.map(e => {
          const r = record(e.def.id);
          return {
            label: r?.seen ? e.def.name : "？？？", value: e,
            note: [e.boss ? "ボス" : "", r?.kills ? `倒した ${r.kills}` : r?.seen ? "出会った" : "まだ 出会って いない"].filter(Boolean).join("　"),
          };
        }),
        { label: "もどる", value: BACK },
      ], { focus, signal: ac.signal });
      if (pick === BACK) return;
      if (pick === "prev" || pick === "next") {
        page = (page + (pick === "next" ? 1 : PAGES.length - 1)) % PAGES.length;
        focus = pick;
        continue;
      }
      const last = await detail(p, ALL.findIndex(e => e.def.id === pick.def.id));
      page = PAGES.findIndex(pg => pg.floor === last.floor);      // 詳しい 画面で 前・次へ 進んだ 先の 階に もどる
      focus = PAGES[page].list.find(e => e.def.id === last.def.id);
    }
  } finally {
    p.close();
  }
}

/** 1体の 詳しい 画面。もどったら、最後に 見ていた モンスターを 返す */
async function detail(p, i) {
  let focus = BACK;
  while (true) {
    const e = ALL[i];
    p.setTitle(`モンスター図鑑　${e.floor}階`);
    p.body.innerHTML = detailHtml(e);
    const img = p.body.querySelector(".zk-art img");
    setMonsterArt(img, e.def);
    const cmd = await choose(p.cmd, "", [
      { label: "← 前へ", value: "prev", note: nameOf(ALL[(i + ALL.length - 1) % ALL.length]) },
      { label: "次へ →", value: "next", note: nameOf(ALL[(i + 1) % ALL.length]) },
      { label: "もどる", value: BACK, note: "一覧へ" },
    ], { focus });
    if (cmd === BACK) return e;
    i = (i + (cmd === "next" ? 1 : ALL.length - 1)) % ALL.length;
    focus = cmd;
  }
}

const nameOf = e => record(e.def.id)?.seen ? e.def.name : "？？？";
const range = ([a, b]) => a === b ? `${a}` : `${a}〜${b}`;

function detailHtml(e) {
  const d = e.def, r = record(d.id);
  const seen = !!r?.seen, killed = !!r?.kills;
  const head = `
    <figure class="zk-art${seen ? "" : " zk-unseen"}"><img alt=""></figure>
    <p class="zk-name">${seen ? esc(d.name) : "？？？"}${e.boss ? `<span class="tag">ボス</span>` : ""}</p>`;
  if (!seen) return head + `<p class="zk-hint">まだ 出会って いない</p>`;
  if (!killed) return head + `<p class="zk-hint">倒すと くわしい ことが わかる</p>`;

  const rows = [
    ["レベル", d.level],
    ["HP", range(d.hp)],
    ...(d.mp ? [["MP", d.mp]] : []),
    ["こうげき", range(d.atk) + (d.attacks > 1 ? `　×${d.attacks}回` : "")],
    ["ぼうぎょ", d.def],
    ["すばやさ", d.agi],
    ["経験値", d.exp],
    ["ゴールド", range(d.gold)],
    ["倒した 数", r.kills],
  ];
  const skills = skillLines(d);
  const el = e.boss ? bossElementLine(d) : elementLine(d.id);
  return head + `
    <table class="zk-stats"><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
    <p class="zk-sub">特技</p>
    <ul class="zk-skills">${skills.length ? skills.map(s => `<li>${esc(s)}</li>`).join("") : "<li>とくに ない</li>"}</ul>
    <p class="zk-sub">属性の 効き方</p>
    <p class="zk-el">${el ? esc(el) : "まだ わからない（呪文や 武器の 属性で 見つかる）"}</p>`;
}

/** 特技の 説明（js/monsters/index.js の 項目から 作る） */
function skillLines(d) {
  const out = [];
  if (d.attacks > 1) out.push(`1ターンに ${d.attacks}回 攻撃する`);
  if (d.hitBonus) out.push("攻撃が 当たりやすい");
  if (d.poison) out.push(`攻撃で 毒に する（${d.poison}%）`);
  if (d.drain) out.push(`吸血：攻撃の ${d.drain}% で 血を すい、与えた ダメージの ぶん 回復する`);
  if (d.spell) out.push(`${d.spell.name}：${effectText(d.spell)}`);
  for (const s of d.spells ?? []) out.push(`呪文 ${s.name}：${effectText(s)}`);
  if (d.sleepResist >= 100) out.push("眠らない");
  if (d.poisonResist >= 100) out.push("毒に ならない");
  if (d.silenceResist >= 100) out.push("呪文を 封じられない");
  return out;
}

function effectText(s) {
  const who = { one: "1人に", all: "全員に", ally: "仲間 1体を", allyAll: "仲間 全員を", self: "自分を" }[s.target] ?? "";
  const status = { sleep: "眠らせる", poison: "毒に する" }[s.status];
  const parts = [];
  if (s.dmg) parts.push(`${who} ${range(s.dmg)} の ダメージ`);
  if (status) parts.push(s.dmg ? status : `${who.replace(/に$/, "を")} ${status}`);   // 全員を 眠らせる
  if (s.heal) parts.push(`${who} ${range(s.heal)} 回復`);
  if (s.buffDef) parts.push(`${who} 守りを 上げる`);
  if (s.drain) parts.push("与えた ダメージの ぶん 回復する");
  return parts.join("、") || "なにかを する";
}

/** ボスは 1回しか 戦えないので、倒したら 属性の 効き方を データ どおり ぜんぶ 出す（weak・resist） */
function bossElementLine(d) {
  const names = list => list.map(e => ELEMENTS[e]).join("・");
  const weak = d.weak ?? [], resist = d.resist ?? [];
  if (!weak.length && !resist.length) return "弱点も 効きにくい 属性も ない";
  return [weak.length ? `弱点：${names(weak)}` : "", resist.length ? `効きにくい：${names(resist)}` : ""].filter(Boolean).join("　");
}

/** 戦闘で 見つけた 属性の 効き方（state.flags.elements。js/battle.js の learnElement） */
function elementLine(id) {
  const k = state.flags.elements?.[id];
  if (!k) return "";
  const names = list => list.map(e => ELEMENTS[e]).join("・");
  return [k.weak.length ? `弱点：${names(k.weak)}` : "", k.resist.length ? `効きにくい：${names(k.resist)}` : ""].filter(Boolean).join("　");
}
