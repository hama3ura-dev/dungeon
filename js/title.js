// タイトル画面：「はじめから」「とちゅうから」を選ぶ。下の 段に「アイコン化」「冒険の書を読む」（ほかの 機種の セーブを 読む。js/book.js）
// セーブデータが無い（または localStorage が使えない）ときは「とちゅうから」を選べない

import { hasSave, deleteSave } from "./state.js";
import { bgmEnabled, setBgm } from "./bgm.js";
import { iconLabel, isStandalone, isIOS, makeIcon } from "./install.js";
import { readBookScreen } from "./book.js";
import { PROGRAM_VERSION } from "./config.js";

const bgmLabel = () => `♪ BGM：${bgmEnabled() ? "ON" : "OFF"}`;
// iPhone・iPad は ホーム画面の アイコンと Safari で セーブが 別々。ブラウザで 開いている ときは 先に アイコン化して もらう
const bookNote = () => isIOS && !isStandalone()
  ? "先に アイコン化して、アイコンから 開いて 読みこんで ください" : "ほかの 機種の セーブを 読みこみます";

export const TOWER_SVG = `
<svg class="t-tower" viewBox="0 0 120 220" aria-hidden="true">
  <defs>
    <radialGradient id="t-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#9fb4ff" stop-opacity=".9"/>
      <stop offset="1" stop-color="#4a5bd8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="60" cy="26" r="30" fill="url(#t-glow)"/>
  <!-- 屋根と最上階（藍のいる部屋） -->
  <polygon points="60,6 42,30 78,30" fill="#2b3170"/>
  <rect x="44" y="30" width="32" height="30" fill="#232a5e"/>
  <rect x="55" y="38" width="10" height="14" rx="5" fill="#b9c6ff" class="t-eye"/>
  <!-- 4階〜1階（下ほど太い） -->
  <rect x="40" y="60" width="40" height="36" fill="#1d2250"/>
  <rect x="36" y="96" width="48" height="38" fill="#191d44"/>
  <rect x="32" y="134" width="56" height="40" fill="#151838"/>
  <rect x="28" y="174" width="64" height="42" fill="#11132c"/>
  <!-- 窓 -->
  <g fill="#e7a650" opacity=".75">
    <rect x="57" y="72" width="6" height="10"/>
    <rect x="48" y="108" width="6" height="10"/><rect x="66" y="108" width="6" height="10"/>
    <rect x="44" y="148" width="6" height="10"/><rect x="57" y="148" width="6" height="10"/><rect x="70" y="148" width="6" height="10"/>
  </g>
  <rect x="52" y="194" width="16" height="22" rx="8" fill="#050404"/>
  <!-- 階の区切り -->
  <g fill="#3a4290"><rect x="38" y="58" width="44" height="3"/><rect x="34" y="94" width="52" height="3"/>
    <rect x="30" y="132" width="60" height="3"/><rect x="26" y="172" width="68" height="3"/></g>
</svg>`;

/* タイトルの 絵：img/title.webp が あれば それを使い、なければ 上の 塔の絵（SVG）を使う
   （差し替え方は mod.txt）。読みこみを 待つあいだは 何も 出さず、ちらつかないようにする
   絵は 2倍の 密度 として 出す（300×550 の 絵 → 画面では 150×275。高精細な 画面で くっきり）。
   今の img/title.webp は 上の 塔の絵を まばたきごと アニメーション WebP に した もの（tools/title/make_webp.html） */
const TITLE_IMAGE = "img/title.webp";

function useTitleImage(box) {
  let done = false;
  const show = () => { if (!done) { done = true; box.style.visibility = ""; } };
  const img = new Image();
  img.onload = () => {
    if (done) return;                 // 間に合わなかったら 塔の絵のまま
    img.className = "t-tower t-tower-img";
    img.alt = "";
    box.replaceChildren(img);
    show();
  };
  img.onerror = show;
  setTimeout(show, 1500);             // 通信が おそいときは 塔の絵を 先に出す
  img.srcset = `${TITLE_IMAGE} 2x`;
  img.src = TITLE_IMAGE;
}

/** タイトル画面を出し、選ばれたら "new" か "continue" を返す */
export function runTitle() {
  const layer = document.getElementById("title-layer");
  const canContinue = hasSave();

  layer.innerHTML = `
    <div class="t-sky" aria-hidden="true"></div>
    <div class="t-inner">
      <div class="t-hero">
        <div class="t-art" style="visibility:hidden">${TOWER_SVG}</div>
        <h1 class="t-title t-has-logo"><img class="t-logo" src="img/logo.png" alt="Misskeyの塔" width="680" height="160"></h1>
      </div>
      <p class="t-sub">～藍ちゃんを止めろ～</p>
      <div class="t-menu" role="menu">
        <button type="button" role="menuitem" data-v="new">はじめから</button>
        <button type="button" role="menuitem" data-v="continue" ${canContinue ? "" : "disabled"}>とちゅうから</button>
      </div>
      <p class="t-note">${canContinue ? "&nbsp;" : "セーブデータが ありません"}</p>
      <div class="t-confirm" hidden>
        <p>既に データが ありますが、<br>はじめから プレイしますか？<br>セーブデータは 初期化されます。</p>
        <div class="t-menu t-menu-yesno" role="menu">
          <button type="button" role="menuitem" data-c="yes">はい</button>
          <button type="button" role="menuitem" data-c="no">いいえ</button>
        </div>
      </div>
      ${isStandalone() ? "" : `<div class="t-menu t-menu-sub">
        <button type="button" role="menuitem" class="t-install">アイコン化</button>
      </div>
      <p class="t-note">${iconLabel()}</p>
      <p class="t-install-note" role="status"></p>`}
      <div class="t-menu t-menu-sub">
        <button type="button" role="menuitem" class="t-book">冒険の書を読む</button>
      </div>
      <p class="t-note t-book-note">${bookNote()}</p>
      <button type="button" class="t-bgm" aria-pressed="${bgmEnabled()}">${bgmLabel()}</button>
    </div>
    <p class="t-version">program ver ${PROGRAM_VERSION}</p>`;
  layer.hidden = false;
  useTitleImage(layer.querySelector(".t-art"));
  // ロゴ（img/logo.png。作り方は tools/logo/）が 読めないときは 文字の タイトルに もどす
  const logo = layer.querySelector(".t-logo");
  logo.onerror = () => {
    const h = logo.parentElement;
    h.classList.remove("t-has-logo");
    h.innerHTML = `<span class="t-sns">Misskey</span>の塔`;
  };

  const buttons = [...layer.querySelectorAll(".t-menu button")];
  // 上下キーで 動ける ボタン（確認を 出している ときは はい・いいえ だけ）
  const enabled = () => buttons.filter(b => !b.disabled && !b.closest("[hidden]"));
  (canContinue ? buttons[1] : buttons[0]).focus();

  // セーブデータが あるときの「はじめから」：確認を 出す（それ以外の 項目は かくす）
  const inner = layer.querySelector(".t-inner");
  const confirmBox = layer.querySelector(".t-confirm");
  const keep = el => el.matches(".t-hero, .t-sub, .t-confirm");
  function showConfirm(on) {
    for (const el of inner.children) if (!keep(el)) el.hidden = on;
    confirmBox.hidden = !on;
    (on ? confirmBox.querySelector('[data-c="no"]') : layer.querySelector('[data-v="new"]')).focus();
  }

  return new Promise(resolve => {
    const book = document.getElementById("book-layer");
    function onKey(e) {
      if (!book.hidden) return;                     // 冒険の書の 画面が 上に ある あいだは そちらの キー操作
      if (e.key === "Escape" && !confirmBox.hidden) { e.preventDefault(); showConfirm(false); return; }
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown" && !(!confirmBox.hidden && (e.key === "ArrowLeft" || e.key === "ArrowRight"))) return;
      e.preventDefault();
      const list = enabled();
      const i = list.indexOf(document.activeElement);
      const next = e.key === "ArrowDown" || e.key === "ArrowRight" ? i + 1 : i - 1;
      list[(next + list.length) % list.length].focus();
    }
    function onClick(e) {
      const t = e.target.closest(".t-bgm");
      if (t) {
        setBgm(!bgmEnabled());
        t.textContent = bgmLabel();
        t.setAttribute("aria-pressed", bgmEnabled());
        return;
      }
      if (e.target.closest(".t-book")) {
        readBookScreen().then(loaded => {
          if (!loaded) { layer.querySelector(".t-book")?.focus(); return; }
          finish("continue");                        // 読みこんだ 冒険で「とちゅうから」と 同じに 始める
        });
        return;
      }
      if (e.target.closest(".t-install")) {
        const note = layer.querySelector(".t-install-note");
        makeIcon().then(text => { note.textContent = text; });
        return;
      }
      const c = e.target.closest("button[data-c]");
      if (c?.dataset.c === "no") { showConfirm(false); return; }
      const yes = c?.dataset.c === "yes";
      const b = yes ? layer.querySelector('[data-v="new"]') : e.target.closest("button[data-v]");
      if (!b || b.disabled) return;
      if (b.dataset.v === "new" && canContinue && !yes) { showConfirm(true); return; }
      if (yes) deleteSave();
      finish(b.dataset.v);
    }
    function finish(v) {
      removeEventListener("keydown", onKey);
      layer.removeEventListener("click", onClick);
      layer.hidden = true;
      layer.innerHTML = "";
      resolve(v);
    }
    addEventListener("keydown", onKey);
    layer.addEventListener("click", onClick);
  });
}
