// モンスターの絵を決める（戦闘画面と tools/monster/ の 確認ページで 共通）
//
//   img/monster/{モンスターの id}.webp が あれば、その絵を 出す（コードの 書きかえは いらない）
//     例：にゃんぷっぷ（id: "slime"）→ img/monster/slime.webp
//         巨大にゃんぷっぷ（id: "giantnyanpuppu"）→ img/monster/giantnyanpuppu.webp
//   なければ、モンスターの 定義の img（今の 仮の SVG）を 出し、tint（色違い）を かける。
//   専用の 絵には tint を かけない（絵の 色が そのまま 出る）。

export const ART_DIR = "img/monster/";
export const ART_EXT = ".webp";

/** id → true（WebP が ある）/ false（ない）。一度 調べたら 覚えておく（毎回 404 を 出さない） */
const found = new Map();

/** img 要素に モンスターの 絵を セットする */
export function setMonsterArt(img, def) {
  const fallback = () => {
    img.src = def.img;
    img.style.filter = def.tint ?? "";       // 色違い（仮の 絵の ときだけ）
  };
  const known = found.get(def.id);
  if (known === false || !def.id) return fallback();

  img.style.filter = "";
  img.src = `${ART_DIR}${def.id}${ART_EXT}`;
  if (known === true) return;
  // load と error は どちらか 1回だけ 受ける（SVG に 切りかえた あとの load を WebP と まちがえない）
  const onLoad = () => { done(); found.set(def.id, true); };
  const onError = () => { done(); found.set(def.id, false); fallback(); };
  const done = () => { img.removeEventListener("load", onLoad); img.removeEventListener("error", onError); };
  img.addEventListener("load", onLoad);
  img.addEventListener("error", onError);
}

/** 確認ページ用：覚えた 結果を 消す（絵を 置いたあとに 調べ直す） */
export function forgetMonsterArt() { found.clear(); }
