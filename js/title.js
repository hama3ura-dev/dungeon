// タイトル画面：「はじめから」「とちゅうから」を選ぶ
// セーブデータが無い（または localStorage が使えない）ときは「とちゅうから」を選べない

import { hasSave } from "./state.js";
import { bgmEnabled, setBgm } from "./bgm.js";

const bgmLabel = () => `♪ BGM：${bgmEnabled() ? "ON" : "OFF"}`;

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

/** タイトル画面を出し、選ばれたら "new" か "continue" を返す */
export function runTitle() {
  const layer = document.getElementById("title-layer");
  const canContinue = hasSave();

  layer.innerHTML = `
    <div class="t-sky" aria-hidden="true"></div>
    <div class="t-inner">
      ${TOWER_SVG}
      <h1 class="t-title"><span class="t-sns">Misskey</span>の塔</h1>
      <p class="t-sub">～藍ちゃんを止めろ～</p>
      <div class="t-menu" role="menu">
        <button type="button" role="menuitem" data-v="new">はじめから</button>
        <button type="button" role="menuitem" data-v="continue" ${canContinue ? "" : "disabled"}>とちゅうから</button>
      </div>
      <p class="t-note">${canContinue ? "&nbsp;" : "セーブデータが ありません"}</p>
      <button type="button" class="t-bgm" aria-pressed="${bgmEnabled()}">${bgmLabel()}</button>
    </div>`;
  layer.hidden = false;

  const buttons = [...layer.querySelectorAll(".t-menu button")];
  const enabled = () => buttons.filter(b => !b.disabled);
  (canContinue ? buttons[1] : buttons[0]).focus();

  return new Promise(resolve => {
    function onKey(e) {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const list = enabled();
      const i = list.indexOf(document.activeElement);
      const next = e.key === "ArrowDown" ? i + 1 : i - 1;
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
      const b = e.target.closest("button[data-v]");
      if (!b || b.disabled) return;
      removeEventListener("keydown", onKey);
      layer.removeEventListener("click", onClick);
      layer.hidden = true;
      layer.innerHTML = "";
      resolve(b.dataset.v);
    }
    addEventListener("keydown", onKey);
    layer.addEventListener("click", onClick);
  });
}
