// 冒険の書（ほかの 機種へ セーブを 移す 画面）
//   お城の「冒険の書」 … writeBookScreen：今の 冒険を 文字に して コピー・ファイルに 保存
//   タイトルの「冒険の書を読む」 … readBookScreen：貼りつけた 文字を 読んで、今の セーブを 上書き
// 文字の 作りは js/savetext.js（開発用の tools/save と 共通）。
// 上書きの 前の セーブは savetext.js が こっそり 1つ 取っておく。この 画面では そのことを 出さない。
// 画面は #book-layer（タイトル・街の 上に 重ねる 1枚の 画面）

import { save } from "./state.js";
import { JOBS } from "./jobs.js";
import { openPanel, choose, confirmWindow, BACK } from "./ui.js";
import { esc } from "./util.js";
import { writeBook, decode, applySave, stampIn, stampOf, SAVE_KEY } from "./savetext.js";

const layer = () => document.getElementById("book-layer");

/** セーブの JSON から 見せる ための まとめ（パーティー・所持金・いちばん 上の 階） */
function summaryOf(json) {
  const d = JSON.parse(json);
  const party = (d.partyIds ?? []).map(id => d.roster.find(c => c.id === id)).filter(Boolean);
  const people = party.length ? party : d.roster.slice(0, 4);
  return {
    party: people.map(c => `${c.name ?? "？"} ${JOBS[c.job]?.short ?? ""}Lv${c.level ?? "?"}`).join(" ／ ") || "（仲間が いない）",
    info: `所持金 ${(d.gold ?? 0).toLocaleString()} G ／ ${d.flags?.deepest ?? 1}階まで`,
  };
}
const summaryHtml = (s, stamp) => `<p class="bk-sum">${esc(s.party)}<br>${esc(s.info)}${stamp ? `（${esc(stamp.replace(/^\d{4}-(\d\d)-(\d\d)/, (_, m, d) => `${+m}月${+d}日`))} の 記録）` : ""}</p>`;

/** 文字を クリップボードへ。だめなら 欄の 文字を 選んで おく */
async function copyText(area) {
  try { await navigator.clipboard.writeText(area.value); return true; }
  catch { area.focus(); area.select(); return false; }
}

/** お城：今の 冒険を 冒険の書に 書き写す */
export async function writeBookScreen() {
  save();                                    // 最新の 状態を 書き写す
  const p = openPanel(layer(), "冒険の書に 書き写す");
  p.body.parentElement.classList.add("bk-panel");
  try {
    const text = await writeBook();
    if (!text) {
      p.greet("書記官「おや、まだ 書き写す 冒険が ないようですな」");
      await choose(p.cmd, "", [{ label: "もどる", value: BACK }]);
      return;
    }
    const stamp = stampOf();
    p.body.innerHTML = `<p class="bk-lead">ほかの 機種で タイトルの「冒険の書を読む」に 貼りつけると、この 冒険の 続きから 遊べます。</p>
      ${summaryHtml(summaryOf(localStorage.getItem(SAVE_KEY)), stamp)}
      <textarea class="bk-text" readonly spellcheck="false" aria-label="冒険の書"></textarea>`;
    const area = p.body.querySelector(".bk-text");
    area.value = text;
    area.addEventListener("focus", () => area.select());
    p.greet("書記官「冒険の 記録を 書き写して おきましたぞ。ほかの 機種へ 移すときに 使いなされ」");
    let focus = "copy";
    while (true) {
      const cmd = await choose(p.cmd, "", [
        { label: "コピー", value: "copy", note: "貼りつけて 送る・メモに 残す" },
        { label: "ファイルに 保存", value: "file", note: "テキストの ファイル（.txt）" },
        { label: "もどる", value: BACK },
      ], { focus });
      if (cmd === BACK) return;
      focus = cmd;
      if (cmd === "copy") {
        p.log.textContent = await copyText(area)
          ? "コピーしました。ほかの 機種へ 送るか、メモに 貼りつけて 残して ください"
          : "コピーできませんでした。欄の 文字を 選んで コピーして ください";
      } else {
        const name = `misskey-tower-book-${stamp.replace(/[-: ]/g, "").replace(/^(\d{8})/, "$1-")}.txt`;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text + "\r\n"], { type: "text/plain" }));
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        p.log.textContent = `${name} を 保存しました`;
      }
    }
  } finally {
    p.close();
  }
}

/** タイトル：冒険の書を 読む。読みこんだら true（そのまま「とちゅうから」と 同じに 始める） */
export async function readBookScreen() {
  const p = openPanel(layer(), "冒険の書を読む");
  p.body.parentElement.classList.add("bk-panel");
  try {
    p.body.innerHTML = `<p class="bk-lead">ほかの 機種の お城で 書き写した 冒険の書を、下の 欄に 貼りつけて ください。</p>
      <textarea class="bk-text" spellcheck="false" autocomplete="off" aria-label="冒険の書を 貼りつける 欄"
        placeholder="==== Misskeyの塔 冒険の書 …… の 行から「==== ここまで ====」まで"></textarea>
      <div class="bk-peek"></div>`;
    const area = p.body.querySelector(".bk-text");
    const peek = p.body.querySelector(".bk-peek");
    area.addEventListener("input", () => { peek.innerHTML = ""; p.log.textContent = ""; });
    let focus = "read";
    while (true) {
      const cmd = await choose(p.cmd, "", [
        { label: "貼りつけ", value: "paste", note: "コピーした 冒険の書を 欄へ" },
        { label: "読みこむ", value: "read", note: "欄の 冒険の書で 始める" },
        { label: "もどる", value: BACK },
      ], { focus });
      if (cmd === BACK) return false;
      focus = cmd;
      if (cmd === "paste") {
        try { area.value = await navigator.clipboard.readText(); peek.innerHTML = ""; p.log.textContent = "貼りつけました。「読みこむ」を 押して ください"; focus = "read"; }
        catch { area.focus(); p.log.textContent = "貼りつけできませんでした。欄を 長押し（右クリック）して 貼りつけて ください"; }
        continue;
      }
      let json;
      try { json = await decode(area.value); }
      catch (e) { peek.innerHTML = ""; p.log.textContent = e.message; continue; }
      const s = summaryOf(json), stamp = stampIn(area.value);
      peek.innerHTML = summaryHtml(s, stamp);
      p.log.textContent = "";
      const ok = await confirmWindow(`この 冒険を 読みこみますか？\n${s.party}\n${s.info}\n\n今の 冒険は 上書きされます`);
      if (!ok) continue;
      try { applySave(json); }
      catch (e) { p.log.textContent = "保存できませんでした（ブラウザの 保存領域が 使えない 設定かも しれません）"; continue; }
      return true;
    }
  } finally {
    p.close();
  }
}
