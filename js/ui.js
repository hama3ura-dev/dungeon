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
  return {
    body: layer.querySelector(".m-body"),
    log: layer.querySelector(".m-log"),
    cmd: layer.querySelector(".cmd"),
    setTitle(t) { h2.textContent = t; },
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
          <span class="pc-lv">${JOBS[c.job].short}${c.level}${c.exp >= expNeeded(c.level) ? `<b class="up">↑</b>` : ""}</span>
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
  const card = e.target.closest(".pcard.pickable");
  if (card) pickCard([...card.parentElement.children].indexOf(card));
});

/* ---------- 選択肢ボタン ----------
   options: [{ label, value, disabled?, note?, char? }]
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
        b.append(s);
      }
      b.addEventListener("click", () => finish(o.value));
      container.append(b);
      return b;
    });

    const me = { items, pick: v => finish(v) };
    picking = items.size ? me : null;
    applyPicking();

    function onKey(e) {
      if (e.target instanceof HTMLInputElement) return;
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

    function finish(value) {
      removeEventListener("keydown", onKey);
      if (picking === me) { picking = null; applyPicking(); }
      container.innerHTML = "";
      resolve(value);
    }
    (buttons.find(b => !b.disabled) ?? document.querySelector("#party .pcard.pickable"))?.focus({ preventScroll: true });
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
