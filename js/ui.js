// 画面表示の共通部品（パネル・パーティー表示・アイコン・選択ボタン・メッセージ）

import { JOBS } from "./jobs.js";
import { state, frontRow, alive } from "./state.js";
import { expNeeded } from "./rules.js";
import { esc } from "./util.js";

export const BACK = "__back__";

/* ---------- ダンジョン画面の一言メッセージ ---------- */
let msgTimer = 0;
export function say(text, ms = 1400) {
  const el = document.getElementById("msg");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => el.classList.remove("show"), ms);
}

/* ---------- パネル（街・キャンプなどの窓） ---------- */
export function openPanel(layer, title) {
  layer.hidden = false;
  layer.innerHTML = `
    <div class="window m-panel">
      <h2></h2>
      <div class="m-body"></div>
      <div class="m-log" aria-live="polite"></div>
      <div class="cmd"></div>
    </div>`;
  const h2 = layer.querySelector("h2");
  h2.textContent = title;
  const log = layer.querySelector(".m-log");
  return {
    body: layer.querySelector(".m-body"),
    log,
    cmd: layer.querySelector(".cmd"),
    setTitle(t) { h2.textContent = t; },
    /** 施設に 入った ときの あいさつ。最初に メニューを 選んだら 消える（choose() の finish）。
     *  そのあいだに ほかの メッセージが 書かれたら、そちらは 消さない */
    greet(text) { log.textContent = text; log.dataset.greet = text; },
    close() { layer.hidden = true; layer.innerHTML = ""; },
  };
}

/* ---------- アイコン ---------- */
/** SNS のアイコン。読み込めないときは名前の1文字目を表示 */
export function avatar(c, size = "") {
  const initial = esc([...(c.name || "?")][0]);
  const src = typeof c.icon === "string" && c.icon.startsWith("https://") ? c.icon : "";
  return `<span class="ava ${size}" data-i="${initial}">${src
    ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : ""}</span>`;
}
/** innerHTML のあとに呼ぶ：読み込みに失敗したアイコンを消して文字を見せる */
export function fixAvatars(root) {
  for (const img of root.querySelectorAll(".ava img")) {
    if (img.complete && img.naturalWidth === 0) { img.remove(); continue; }
    img.addEventListener("error", () => img.remove(), { once: true });
  }
}

/* ---------- パーティーの状態表 ---------- */
export function statusText(c) {
  if (!alive(c)) return "戦闘不能";
  const s = [];
  if (c.status.sleep) s.push("ねむり");
  if (c.status.poison) s.push("どく");
  if (c.defending) s.push("ぼうぎょ");
  return s.join(" ") || "―";
}

/** パーティー表示（スマホ縦画面用に 2列×2段 のカード） */
export function renderParty(el = document.getElementById("party"), party = state.party, activeIdx = -1) {
  if (!party.length) {
    el.innerHTML = `<p class="empty">パーティーが いません。酒場で 仲間を 召喚しよう。</p>`;
    if (el.id === "party") partyShown = [];
    return;
  }
  const front = new Set(frontRow(party));
  const pct = (v, max) => max ? Math.max(0, Math.round(v / max * 100)) : 0;
  el.innerHTML = `<div class="pcards">${party.map((c, i) => {
    const cls = ["pcard", i === activeIdx ? "active" : "", alive(c) ? "" : "dead",
                 alive(c) && c.hp <= c.maxHp / 4 ? "low" : ""].join(" ");
    const row = alive(c) ? (front.has(c) ? "前" : "後") : "×";
    const st = statusText(c);
    return `<div class="${cls}">
      ${avatar(c, "sm")}
      <div class="pc-main">
        <div class="pc-top">
          <span class="pc-row">${row}</span>
          <span class="pc-name">${esc(c.name)}</span>
          <span class="pc-lv">${JOBS[c.job].short}${c.level}${c.exp >= expNeeded(c) ? `<b class="up">↑</b>` : ""}</span>
        </div>
        <div class="bar hp"><i style="width:${pct(c.hp, c.maxHp)}%"></i></div>
        <div class="pc-nums">
          <span>HP ${c.hp}/${c.maxHp}</span>
          <span>${c.maxMp ? `MP ${c.mp}/${c.maxMp}` : ""}</span>
        </div>
        ${st !== "―" ? `<div class="pc-st">${st}</div>` : ""}
      </div>
    </div>`;
  }).join("")}</div>`;
  fixAvatars(el);
  if (el.id === "party") { partyShown = party; applyPicking(); }
}

/* ---------- 画面下の カードで 仲間を 選ぶ ----------
   choose() の 選択肢に char（キャラクター）を 付けると、その人が 画面下に いれば
   ボタンの かわりに カードを 押して 選べる（選べる カードは 光り、選べない カードは 薄くなる）。
   パーティーに いない人（酒場で 待機中など）は ふつうの ボタンの まま。 */
let partyShown = [];   // 画面下に 今 出ている 仲間（renderParty が 描いた 順）
let picking = null;    // { items: Map(キャラクター → 選択肢), pick(value) }

/* ---------- 上に 重ねる 画面（ステータス画面）----------
   重ねている あいだは、下の 画面の choose() は キーに 反応しない（数字キー・Esc の 取りあい を 防ぐ）。
   カードで 選ぶ 状態（picking）も、閉じたら 元に もどす。 */
let modalDepth = 0;
const savedPicking = [];
export function pushModal() { savedPicking.push(picking); picking = null; modalDepth++; applyPicking(); }
export function popModal() { modalDepth--; picking = savedPicking.pop() ?? null; applyPicking(); }

/* ---------- 画面下の カードを タップしたとき（選ぶ 場面 以外）----------
   main.js が ステータス画面を 開く 処理を 登録する */
let cardOpener = null;
export function onCardTap(fn) { cardOpener = fn; }

/** 今 いる 場所（ステータス画面の「倉庫」は 酒場でだけ 使える） */
export const place = { tavern: false };

function applyPicking() {
  const cards = document.querySelectorAll("#party .pcard");
  cards.forEach((card, i) => {
    const o = picking?.items.get(partyShown[i]);
    const ok = !!o && !o.disabled;
    card.classList.toggle("pickable", ok);
    card.classList.toggle("unpick", !!picking && !ok);
    if (ok) { card.setAttribute("role", "button"); card.tabIndex = 0; card.title = o.note ?? ""; }
    else { card.removeAttribute("role"); card.removeAttribute("tabindex"); card.removeAttribute("title"); }
  });
}

function pickCard(i) {
  const o = picking?.items.get(partyShown[i]);
  if (o && !o.disabled) picking.pick(o.value);
}

document.getElementById("party")?.addEventListener("click", e => {
  const card = e.target.closest(".pcard");
  if (!card) return;
  const i = [...card.parentElement.children].indexOf(card);
  if (card.classList.contains("pickable")) pickCard(i);
  else if (!picking && cardOpener && partyShown[i]) cardOpener(partyShown[i]);   // ステータス画面
});

/* ---------- 選択肢ボタン ----------
   options: [{ label, value, disabled?, note?, char?, icon? }]
   icon（要素）を 付けると 名前の 横に 出す（街の メニュー：js/townicons.js）
   選ばれた value を返す Promise。数字キー 1〜9 でも選べる。Esc で「もどる」。
   char（キャラクター）を 付けた 選択肢は、その人が 画面下の パーティー表示に いれば
   ボタンを 出さずに カードで 選ぶ（Shift + 1〜4 でも 選べる）。opts.hint は その 案内文 */
export function choose(container, title, options, opts = {}) {
  return new Promise(resolve => {
    container.innerHTML = "";
    if (title) {
      const h = document.createElement("div");
      h.className = "cmd-title";
      h.textContent = title;
      container.append(h);
    }

    // カードで 選ぶ 選択肢（画面下に その人が いるもの）と、ボタンで 選ぶ 選択肢に 分ける
    const items = new Map();
    for (const o of options) if (o.char && partyShown.includes(o.char)) items.set(o.char, o);
    const shown = options.filter(o => !(o.char && items.get(o.char) === o));
    if (items.size) {
      const h = document.createElement("div");
      h.className = "cmd-hint";
      h.textContent = opts.hint ?? "下の 仲間の カードを タップして 選ぶ";
      container.append(h);
    }

    const buttons = shown.map((o, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.disabled = !!o.disabled;
      for (const [cls, text] of [["k", i < 9 ? String(i + 1) : ""], ["l", o.label], ["n", o.note ?? ""]]) {
        const s = document.createElement("span");
        s.className = cls;
        s.textContent = text;
        if (cls === "l" && o.icon) s.append(o.icon);   // 名前の 横に アイコン（街の メニューなど）
        b.append(s);
      }
      b.addEventListener("click", () => finish(o.value));
      container.append(b);
      return b;
    });

    const me = { items, pick: v => finish(v) };
    picking = items.size ? me : null;
    applyPicking();
    const myDepth = modalDepth;   // 上に 画面が 重なっている あいだは キーを 受けない

    function onKey(e) {
      if (e.target instanceof HTMLInputElement) return;
      if (modalDepth !== myDepth) return;
      const card = document.activeElement?.closest?.("#party .pcard.pickable");
      if (card && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        pickCard([...card.parentElement.children].indexOf(card));
        return;
      }
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      if (e.shiftKey && digit && items.size) {
        e.preventDefault();
        pickCard(Number(digit) - 1);
        return;
      }
      const n = Number(e.key);
      if (!e.shiftKey && n >= 1 && n <= Math.min(9, shown.length) && !shown[n - 1].disabled) {
        e.preventDefault();
        finish(shown[n - 1].value);
      } else if (e.key === "Escape" && options.some(o => o.value === BACK)) {
        e.preventDefault();
        finish(BACK);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const enabled = buttons.filter(b => !b.disabled);
        if (!enabled.length) return;
        const i = enabled.indexOf(document.activeElement);
        const next = e.key === "ArrowDown" ? i + 1 : i - 1;
        enabled[(next + enabled.length) % enabled.length]?.focus();
      }
    }
    addEventListener("keydown", onKey);
    // opts.signal：外から 選ぶのを 打ち切る（abort の reason を 返す。ステータス画面の 仲間の 切りかえ）
    opts.signal?.addEventListener("abort", () => finish(opts.signal.reason), { once: true });

    let done = false;
    function finish(value) {
      if (done) return;
      done = true;
      removeEventListener("keydown", onKey);
      if (picking === me) { picking = null; applyPicking(); }
      // 施設の あいさつ（openPanel の greet）は 最初の 選択で 消す
      const log = container.closest(".m-panel")?.querySelector(".m-log[data-greet]");
      if (log) { if (log.textContent === log.dataset.greet) log.textContent = ""; delete log.dataset.greet; }
      container.innerHTML = "";
      resolve(value);
    }
    // はじめの カーソル：opts.focus（選択肢の value）が あれば それ、なければ 最初の 選べる ボタン
    const focusOpt = opts.focus != null ? options.find(o => o.value === opts.focus && !o.disabled) : null;
    const focusEl = !focusOpt ? null
      : items.get(focusOpt.char) === focusOpt
        ? document.querySelectorAll("#party .pcard")[partyShown.indexOf(focusOpt.char)]
        : buttons[shown.indexOf(focusOpt)];
    (focusEl ?? buttons.find(b => !b.disabled) ?? document.querySelector("#party .pcard.pickable"))?.focus({ preventScroll: true });
  });
}

export async function yesNo(container, title) {
  return (await choose(container, title, [
    { label: "はい", value: true },
    { label: "いいえ", value: BACK },
  ])) === true;
}

/** ms 待つ。クリックかキーを押すと早送り */
export function waitOrSkip(ms) {
  return new Promise(resolve => {
    let done = false;
    const fin = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      removeEventListener("pointerdown", fin, true);
      removeEventListener("keydown", fin, true);
      resolve();
    };
    const timer = setTimeout(fin, ms);
    addEventListener("pointerdown", fin, true);
    addEventListener("keydown", fin, true);
  });
}
