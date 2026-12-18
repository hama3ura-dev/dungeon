// 画面表示の共通部品（パネル・パーティー表示・アイコン・選択ボタン・メッセージ）

import { JOBS } from "./jobs.js";
import { state, frontRow, alive } from "./state.js";
import { expNeeded } from "./rules.js";
import { esc } from "./util.js";

export const BACK = "__back__";

/* ---------- ダンジョン画面の一言メッセージ ---------- */
let msgTimer = 0, msgSeq = 0;
export function say(text, ms = 1400) {
  const el = document.getElementById("msg");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(msgTimer);
  // 消す 時間は 画面に 出てから 数える（塔に 入った 直後などは 3Dの 準備で しばらく 画面が 描かれず、出ない うちに 消えて しまう ため）
  const id = ++msgSeq;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (id === msgSeq) msgTimer = setTimeout(() => el.classList.remove("show"), ms);
  }));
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
let cardNav = false;   // 選ぶ 場面 では なくても、矢印キーで カードへ 行ける（Enter で タップと 同じ。酒場：choose の opts.cardNav）
let picking = null;    // { items: Map(キャラクター → 選択肢), pick(value) }

/* ---------- 上に 重ねる 画面（ステータス画面）----------
   重ねている あいだは、下の 画面の choose() は キーに 反応しない（数字キー・Esc の 取りあい を 防ぐ）。
   カードで 選ぶ 状態（picking）も、閉じたら 元に もどす。 */
let modalDepth = 0;
const savedPicking = [];
const savedFocus = [];    // 重ねる 前に カーソルが あった 所（とじたら もどす）
export function pushModal() {
  const el = document.activeElement;
  const cards = [...document.querySelectorAll("#party .pcard")];
  savedFocus.push({ el, card: cards.indexOf(el) });
  savedPicking.push(picking); picking = null; modalDepth++; applyPicking();
}
export function popModal() {
  modalDepth--; picking = savedPicking.pop() ?? null; applyPicking();
  // カーソルを もどす（カードは 描き直されて いる ことが あるので、同じ 位置の カードへ）
  const f = savedFocus.pop();
  const card = f && f.card >= 0 ? document.querySelectorAll("#party .pcard")[f.card] : null;
  const to = card?.hasAttribute("tabindex") ? card : f?.el?.isConnected ? f.el : null;
  to?.focus?.({ preventScroll: true });
}

/* ---------- 画面下の カードを タップしたとき（選ぶ 場面 以外）----------
   ふつうは ステータス画面を 開く（main.js が onCardTap で 登録）。
   施設ごとに 動きを 変えたい ときは、その 施設の 中に いる あいだだけ setCardTap で 差しかえる
   （武器屋：その人に 交代して 買い物。js/shop.js）。差しかえて いない 施設は ステータス画面のまま */
let cardOpener = null;
export function onCardTap(fn) { cardOpener = fn; }
let cardTap = null;
/** カードの タップを fn に 差しかえる。返す 関数を 呼ぶと 元に もどす */
export function setCardTap(fn) {
  const prev = cardTap;
  cardTap = fn;
  return () => { cardTap = prev; };
}

/** 今 いる 場所（ステータス画面の「倉庫」は 酒場でだけ 使える） */
export const place = { tavern: false };

function applyPicking() {
  const cards = document.querySelectorAll("#party .pcard");
  cards.forEach((card, i) => {
    const o = picking?.items.get(partyShown[i]);
    const ok = !!o && !o.disabled;
    card.classList.toggle("pickable", ok);
    card.classList.toggle("unpick", !!picking && !ok);
    card.classList.toggle("calm", ok && !!picking.calm);   // 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (ok) { card.setAttribute("role", "button"); card.tabIndex = 0; card.title = o.note ?? ""; }
    else if (!picking && cardNav && partyShown[i]) { card.setAttribute("role", "button"); card.tabIndex = 0; card.removeAttribute("title"); }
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
  else if (!picking && partyShown[i]) {
    // 上に 画面が 重なって いる ときは 差しかえを 使わない（ステータス画面の 中での 切りかえ など）
    const fn = cardTap && !modalDepth ? cardTap : cardOpener;
    fn?.(partyShown[i]);
  }
});

/* ---------- 矢印キーで ボタンを 動く ----------
   2列・3列の メニューでも 見た目どおりに 動けるよう、画面上の 位置で となりの ボタンを さがす */
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/* キーと マウスの カーソルを 1つに する（PC）
   ・矢印キー・Tab で 選んで いる あいだは body.kbd-nav を 付けて、マウスの 下の ボタンの 光（:hover）を 消す（css/style.css）
   ・マウスを 動かしたら kbd-nav を 外し、マウスの 下の 選べる ボタン・カードに カーソル（focus）を 移す
     → 光るのは いつも 1つ。Enter で 決まるのも 光って いる もの */
const PICKABLE = ".cmd button:not(:disabled), .t-menu button:not(:disabled), #party .pcard.pickable, .ccard.tap";
addEventListener("keydown", e => {
  if (ARROWS[e.key] || e.key === "Tab") document.body.classList.add("kbd-nav");
}, true);
addEventListener("mousemove", e => {
  document.body.classList.remove("kbd-nav");
  const el = e.target instanceof Element ? e.target.closest(PICKABLE) : null;
  const typing = document.activeElement?.matches?.("input, textarea, select");   // 文字を 入れて いる ときは 動かさない
  if (el && !typing && el !== document.activeElement && el.tabIndex >= 0) el.focus({ preventScroll: true });
}, { passive: true });

function nearestInDir(from, list, [dx, dy]) {
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [fx, fy] = center(from);
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const [x, y] = center(el);
    const along = (x - fx) * dx + (y - fy) * dy;        // その 向きに どれだけ 進むか
    if (along <= 4) continue;                            // その 向きに 無い
    const side = Math.abs(dx ? y - fy : x - fx);         // 横（縦）への ずれ
    const score = along + side * 3;                      // まっすぐ 先に ある ものを 優先
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/* ---------- 選択肢ボタン ----------
   options: [{ label, value, disabled?, note?, char?, icon? }]
   icon（要素）を 付けると 名前の 横に 出す（街の メニュー：js/townicons.js）
   選ばれた value を返す Promise。数字キー 1〜9 でも選べる。Esc で「もどる」。
   char（キャラクター）を 付けた 選択肢は、その人が 画面下の パーティー表示に いれば
   ボタンを 出さずに カードで 選ぶ（Shift + 1〜4 でも 選べる）。opts.hint は その 案内文 */
export function choose(container, title, options, opts = {}) {
  return new Promise((resolve, reject) => {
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
      if (o.cls) b.classList.add(o.cls);               // 見た目を 変える とき（武器屋の 装備できない 品 "cant-equip" など）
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

    // 選べる カードは 光らせない（カーソルを 当てた ときだけ オレンジ）。全員を 光らせたい ときだけ opts.glow = true
    const me = { items, pick: v => finish(v), calm: opts.glow !== true };
    picking = items.size ? me : null;
    // opts.cardNav：カードで 選ぶ 場面で なくても、矢印キーで 画面下の カードへ 行ける（Enter で ステータス画面。酒場）
    if (opts.cardNav) cardNav = true;
    applyPicking();
    const myDepth = modalDepth;   // 上に 画面が 重なっている あいだは キーを 受けない

    function onKey(e) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;   // 文字の 欄（冒険の書 など）では 文字を 打つ
      if (modalDepth !== myDepth) return;
      const card = document.activeElement?.closest?.("#party .pcard.pickable");
      if (card && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        pickCard([...card.parentElement.children].indexOf(card));
        return;
      }
      // 矢印で 来た カード（選ぶ 場面 では ない）：Enter で タップと 同じ（ステータス画面）
      const navCard = opts.cardNav && document.activeElement?.closest?.("#party .pcard");
      if (navCard && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        if (!e.repeat) navCard.click();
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
      } else if (ARROWS[e.key]) {
        e.preventDefault();
        // 動ける 先：選べる ボタンと、カードで 選べる 仲間（画面下の カードへも 矢印で 行ける）
        const enabled = [...buttons.filter(b => !b.disabled),
                         ...(items.size ? document.querySelectorAll("#party .pcard.pickable")
                           : opts.cardNav ? document.querySelectorAll("#party .pcard") : [])];
        if (!enabled.length) return;
        const i = enabled.indexOf(document.activeElement);
        // 見た目で その 向きに ある ボタンへ。その 向きに 無ければ 並び順で 次・前へ（はしから 反対の はしへ 回る）
        const to = i >= 0 ? nearestInDir(enabled[i], enabled, ARROWS[e.key]) : null;
        if (to) { to.focus(); to.scrollIntoView({ block: "nearest" }); return; }
        const fwd = e.key === "ArrowDown" || e.key === "ArrowRight";
        const next = i < 0 ? 0 : fwd ? i + 1 : i - 1;
        const b = enabled[(next + enabled.length) % enabled.length];
        b?.focus();
        b?.scrollIntoView({ block: "nearest" });
      }
    }
    addEventListener("keydown", onKey);
    // opts.signal：外から 選ぶのを 打ち切る（abort の reason を 返す。ステータス画面の 仲間の 切りかえ）
    opts.signal?.addEventListener("abort", () => finish(opts.signal.reason), { once: true });

    let done = false;
    // interruptChoose(container, err)：外から 打ち切って err を 投げる（武器屋で カードを タップして 交代）
    const interrupt = err => finish(undefined, err);
    container.chooseInterrupt = interrupt;
    function finish(value, err = null) {
      if (done) return;
      done = true;
      if (container.chooseInterrupt === interrupt) delete container.chooseInterrupt;
      removeEventListener("keydown", onKey);
      if (picking === me) picking = null;
      if (opts.cardNav) cardNav = false;
      applyPicking();
      // 施設の あいさつ（openPanel の greet）は 最初の 選択で 消す
      const log = container.closest(".m-panel")?.querySelector(".m-log[data-greet]");
      if (log) { if (log.textContent === log.dataset.greet) log.textContent = ""; delete log.dataset.greet; }
      container.innerHTML = "";
      if (err) reject(err); else resolve(value);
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

/**
 * 画面の 上に 小さな 窓を 重ねて「はい／いいえ」を 聞く（下の 画面は 暗く して 見せた まま）。
 * はい → true、いいえ・Esc → false。窓の 外を タップしても 何も しない
 */
/** container で 待っている choose() を 打ち切り、err を 投げさせる（待っていなければ 何もしない） */
export function interruptChoose(container, err) {
  container.chooseInterrupt?.(err);
}

export async function confirmWindow(message, { yes = "はい", no = "いいえ" } = {}) {
  return (await popWindow(message, [
    { label: yes, value: true },
    { label: no, value: BACK },
  ])) === true;
}

/** 画面の 上に 小さな 窓を 重ねて お知らせを 出す（OK か Esc で とじる） */
export async function messageWindow(message, ok = "OK") {
  await popWindow(message, [{ label: ok, value: BACK }], "pop-one");
}

/** 上に 重ねる 窓の 共通部分。選んだ value を 返す（Esc は BACK） */
async function popWindow(message, options, cls = "") {
  const prev = document.activeElement;
  const back = document.createElement("div");
  back.className = "pop-back";
  back.innerHTML = `<div class="window pop" role="dialog" aria-modal="true"><p class="pop-msg"></p><div class="cmd pop-cmd ${cls}"></div></div>`;
  back.querySelector(".pop-msg").textContent = message;
  document.body.append(back);
  pushModal();
  // 窓の 外（暗い 幕）を タップしても 何も しない。ボタンを 押すまで 下の 画面・カードは さわれない
  const r = await choose(back.querySelector(".pop-cmd"), "", options);
  popModal();
  back.remove();
  prev?.focus?.({ preventScroll: true });
  return r;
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
