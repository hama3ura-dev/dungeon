// 街の メニュー（「どこへ 行く？」）の アイコン
//
//   ふだんは ここに 書いた SVG（外部の 画像・フォントは 使わない）を 出す。
//   img/town/{名前}.png を 置くと、その 絵に 差し替わる（コードの 書きかえは いらない）。
//     castle.png（お城）/ tower.png（塔へ）/ inn.png（宿屋）/ shop.png（武器屋）
//     tavern.png（酒場）/ temple.png（寺院）/ bgm.png（BGM：ON）/ bgm_off.png（BGM：OFF）
//   画面では 24×24 ピクセルで 出す。絵は 48×48 か 96×96 の 正方形、背景は 透明が おすすめ。

export const TOWN_ICON_DIR = "img/town/";
export const TOWN_ICON_EXT = ".png";

// 色は ゲームの 色（css/style.css の :root）に 合わせる
const BONE = "#e9e0cf", ASH = "#a89d8a", DARK = "#2a2520", TORCH = "#e7a650",
      FIRE = "#ffd75a", WOOD = "#8a5a2b", RED = "#e0574a", SKY = "#6fa8e8", VIOLET = "#9b7fd4";

const svg = body => `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

const SVG = {
  // お城：左右の 塔と まん中の 天守、てっぺんに 赤い 旗
  castle: svg(`
    <line x1="12" y1="0.8" x2="12" y2="6" stroke="${ASH}" stroke-width="1"/>
    <path d="M12.5 0.8 L17 2.2 L12.5 3.6 Z" fill="${RED}"/>
    <path fill="${BONE}" d="M2 5h1.6v2h1.8V5H7v17H2zM17 5h1.6v2h1.8V5H22v17h-5zM9 6h1.3v1.5h1.05V6h1.3v1.5h1.05V6H15v5h2v11H7V11h2z"/>
    <path fill="${DARK}" d="M10 22v-4a2 2 0 0 1 4 0v4zM3.8 11h1.4v2.4H3.8zM18.8 11h1.4v2.4h-1.4zM11.3 8.4h1.4v1.8h-1.4z"/>`),
  // 塔へ：とがった 屋根の 塔（窓に 灯り）
  tower: svg(`
    <path d="M12 0.8 L17.5 8 H6.5 Z" fill="${VIOLET}"/>
    <path fill="${BONE}" d="M7.5 8h9v12h1.5v2.2H6V20h1.5z"/>
    <path fill="${FIRE}" d="M11 10.5h2v3h-2zM11 15h2v2h-2z"/>
    <path fill="${DARK}" d="M10.3 22.2v-2.8a1.7 1.7 0 0 1 3.4 0v2.8z"/>`),
  // 宿屋：ベッドと 三日月
  inn: svg(`
    <path fill="${FIRE}" d="M19.6 1.5a4.2 4.2 0 1 0 3 7.2a3.4 3.4 0 0 1-3-7.2z"/>
    <path fill="${WOOD}" d="M1.5 9.5h2.3v12.5H1.5zM20.2 14h2.3v8h-2.3zM1.5 17.5h21v2.2h-21z"/>
    <rect x="4.3" y="11.6" width="5.4" height="3" rx="1.2" fill="${BONE}"/>
    <path fill="${SKY}" d="M4 14.6h16.4v3H4zM10.4 12.6h10v2h-10z"/>`),
  // 武器屋：交差した 剣と 金づち（鍛冶屋）
  shop: svg(`
    <g transform="rotate(45 12 12)">
      <rect x="11" y="3" width="2" height="18" rx="0.6" fill="${WOOD}"/>
      <rect x="7" y="1.8" width="10" height="4.6" rx="0.8" fill="${ASH}"/>
    </g>
    <g transform="rotate(-45 12 12)">
      <path fill="${BONE}" d="M10.8 15V3.2L12 1.2l1.2 2V15z"/>
      <rect x="8" y="15" width="8" height="1.8" rx="0.6" fill="${TORCH}"/>
      <rect x="11.1" y="16.8" width="1.8" height="4" fill="${WOOD}"/>
      <circle cx="12" cy="21.6" r="1.2" fill="${TORCH}"/>
    </g>`),
  // 酒場：あわの 立った ジョッキ
  tavern: svg(`
    <path d="M17 10h2.2a2.4 2.4 0 0 1 2.4 2.4v3.4a2.4 2.4 0 0 1-2.4 2.4H17" fill="none" stroke="${BONE}" stroke-width="2"/>
    <rect x="4" y="8" width="13.5" height="14" rx="1.6" fill="${TORCH}"/>
    <path fill="${WOOD}" d="M4 12h13.5v1.3H4zM4 18h13.5v1.3H4z"/>
    <path fill="${BONE}" d="M3.5 9.5a2.2 2.2 0 0 1 1.6-3.7a2.8 2.8 0 0 1 5-1.6a2.6 2.6 0 0 1 4.3 0.6a2.2 2.2 0 0 1 3.6 2.4v2.3z"/>`),
  // 寺院：ランプの 灯り（寺院「白き灯」。宗教の 印は 使わない）
  temple: svg(`
    <circle cx="12" cy="7" r="6" fill="${FIRE}" opacity=".18"/>
    <path fill="${TORCH}" d="M12 1.2c2.6 3 3.4 5.4 1.9 7.6a2.4 2.4 0 0 1-3.8 0C8.6 6.6 9.4 4.2 12 1.2z"/>
    <path fill="${FIRE}" d="M12 4.4c1.2 1.6 1.5 2.8 0.8 3.9a1 1 0 0 1-1.6 0c-0.7-1.1-0.4-2.3 0.8-3.9z"/>
    <rect x="11.3" y="9.6" width="1.4" height="2" fill="${ASH}"/>
    <path fill="${BONE}" d="M3.5 12.5h14.5c0 4.2-3.2 6.8-7.25 6.8S3.5 16.7 3.5 12.5z"/>
    <path d="M18 13.5c2.6 0 3.6 1.4 3 2.8c-0.5 1.2-2 1.6-3.6 1.4" fill="none" stroke="${BONE}" stroke-width="1.6"/>
    <path fill="${ASH}" d="M7.5 19.8h6.5l1 2.4H6.5z"/>`),
  // BGM：音符
  bgm: svg(`
    <path fill="${BONE}" d="M9 4.5l11-2.5v13.2a3 3 0 1 1-2-2.8V6.6l-7 1.6v9.4a3 3 0 1 1-2-2.8z"/>`),
  // BGM（OFF）：音符に 斜線
  bgm_off: svg(`
    <path fill="${ASH}" opacity=".7" d="M9 4.5l11-2.5v13.2a3 3 0 1 1-2-2.8V6.6l-7 1.6v9.4a3 3 0 1 1-2-2.8z"/>
    <line x1="3" y1="3" x2="21" y2="21" stroke="${RED}" stroke-width="2.2" stroke-linecap="round"/>`),
};

/** 名前 → true（PNG が ある）/ false（ない）。一度 調べたら 覚えておく（毎回 404 を 出さない） */
const found = new Map();

/** アイコンの 要素（<span class="ic">）を 作る。PNG が あれば あとから 差し替える */
export function townIcon(name) {
  const s = document.createElement("span");
  s.className = "ic";
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = SVG[name] ?? "";
  if (found.get(name) === false) return s;
  const img = new Image();
  img.alt = "";
  img.addEventListener("load", () => { found.set(name, true); s.replaceChildren(img); });
  img.addEventListener("error", () => found.set(name, false));
  img.src = `${TOWN_ICON_DIR}${name}${TOWN_ICON_EXT}`;
  return s;
}
