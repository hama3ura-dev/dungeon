// 全滅の 画面：倒れた 仲間の お墓（アイコンと 名前）を 並べ、悲しい BGM（js/songs.js の requiem）を 流す
//   お墓は 画面下の パーティー表示と 同じ 2列×2段（上の段が 前列）。人数ぶんだけ 出す（3人なら 下の段は 1つ）
//   お墓の 絵：img/wipe/grave.png（48×56 ドットの 絵を 拡大して 出す。差し替えるときも 同じ 大きさで）
//
// 選べる こと（main.js の wipe() が 結果を 受けて 続きを する）
//   報告を する ............ Misskey の 投稿画面を 別タブで 開く。もどってきたら お城へ（1人 いきかえる）
//   報告しないで 街に もどる … パーティーを 解散して 街へ
// どちらも 所持金は 半分（main.js で 減らしてから 呼ぶ）

import { openPanel, choose, BACK, avatar, fixAvatars } from "./ui.js";
import { partyLabel, postText, shareUrl, homeServer } from "./share.js";
import { esc } from "./util.js";

const layer = document.getElementById("menu-layer");
export const GRAVE_IMG = "img/wipe/grave.png";

/**
 * @param fallen 全滅した パーティー（お墓に する 順）
 * @param floor  全滅した 階
 * @param lost   減った 所持金
 * @returns "report"（投稿画面を 開いて 報告した）/ "town"（報告しないで 街へ）
 */
export async function showWipe({ fallen, floor, lost }) {
  const p = openPanel(layer, "全滅");
  p.body.parentElement.classList.add("wipe-panel");
  const text = postText({ body: `Misskeyの塔 ${floor}階で ${partyLabel(fallen)}が 全滅しました……。でも あきらめずに 再挑戦します！` });
  const server = homeServer();

  const graves = fallen.map((c, i) => `
    <div class="grave" style="--i:${i}">
      <div class="gimg"><img class="stone" src="${GRAVE_IMG}" alt="">${avatar(c, "md")}</div>
      <div class="gname">${esc(c.name)}</div>
    </div>`).join("");
  const draw = (extra = "") => {
    p.body.innerHTML = `
      <div class="wipe-graves">${graves}</div>
      <p class="wipe-text">パーティーは 全滅した……<br>
        <span class="muted">${floor}階で 力つきた。所持金が ${lost} G 減った。</span></p>${extra}`;
    fixAvatars(p.body);
  };

  try {
    while (true) {
      draw();
      p.log.textContent = "";
      const cmd = await choose(p.cmd, "", [
        { label: "報告を する", value: "report", note: "Misskey に 投稿して お城へ（1人 いきかえる）" },
        { label: "報告しないで 街に もどる", value: "town", note: "パーティーは 解散。寺院で いきかえらせる" },
      ]);
      if (cmd === "town") return "town";
      if (await postAndWait(p, draw, text, server)) return "report";
    }
  } finally {
    p.close();
  }
}

/** 投稿画面を 開いて、この画面に もどってくるのを 待つ。報告したら true、やめたら false */
async function postAndWait(p, draw, text, server) {
  const url = shareUrl(text, server);
  const w = window.open(url, "_blank");      // ボタンを 押した ときなので ふつうは 開ける
  if (w) w.opener = null;
  let opened = !!w;

  draw(`
    <pre class="post-preview">${esc(text)}</pre>
    <div class="post-links">
      <a class="post-link" href="${esc(url)}" target="_blank" rel="noopener">${server ? `${esc(server)} で 投稿する` : "Misskey で 投稿する（サーバーを 選ぶ）"}</a>
    </div>
    <p class="muted">文を 確かめて、ご自身で 投稿してください（直してもOK）。もどってくると お城へ 行きます。</p>`);
  p.log.textContent = w
    ? "Misskey の 投稿画面を 開いた。投稿したら この画面に もどってこよう。"
    : "投稿画面を 開けなかった。上の ボタンから 開いてください。";
  p.body.querySelector(".post-link").addEventListener("click", () => {
    opened = true;
    p.log.textContent = "Misskey の 投稿画面を 開いた。投稿したら この画面に もどってこよう。";
  });

  // 投稿画面から この タブに もどってきたら、自動で「報告してきた」を 押す
  const onBack = () => {
    if (!opened || document.visibilityState !== "visible") return;
    [...p.cmd.querySelectorAll("button")].find(b => b.textContent.includes("報告してきた"))?.click();
  };
  document.addEventListener("visibilitychange", onBack);
  addEventListener("focus", onBack);
  try {
    return (await choose(p.cmd, "", [
      { label: "報告してきた", value: true, note: "お城へ" },
      { label: "やめる", value: BACK, note: "えらびなおす" },
    ])) === true;
  } finally {
    document.removeEventListener("visibilitychange", onBack);
    removeEventListener("focus", onBack);
  }
}
