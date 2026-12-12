// エンディング：藍を 止めた 報告（boss:b5f）を Misskey で した あとに 出る クリア画面と スタッフロール
//
//   GAME CLEAR と 王の ことば → 下から 上へ ゆっくり 流れる スタッフロール
//   （冒険者 4人の 名前・職業・レベル・能力値 → Thanks と 主人公の Misskey アカウント）
//   曲は songs.js の ending。流れ おわったら「タイトルに もどる」（セーブして ページを 読みなおす）
//   ロールを タップすると 速く なる（もう 1回で もとの 速さ）。はじめは GAME CLEAR が 画面の 上の ほうに 出ている

import { state, save } from "./state.js";
import { JOBS } from "./jobs.js";
import { STAT_NAME } from "./rules.js";
import { avatar, fixAvatars } from "./ui.js";
import { esc } from "./util.js";
import { playBgm } from "./bgm.js";
import { currentAuth } from "./miauth.js";
import { GAME_TITLE } from "./share.js";

const SPEED = 28;          // 1秒に 流れる px（ふつう）
const FAST = 4;            // タップした ときの 速さの 倍率

/** Thanks に 出す プレイヤーの Misskey アカウント：主人公 → ログイン中の 人 → なし */
function playerAccount() {
  const hero = state.roster.find(c => c.hero);
  if (hero?.id?.includes("@")) return { name: hero.name, acct: `@${hero.id}` };
  const auth = currentAuth();
  if (auth?.user?.username) return { name: auth.user.name || auth.user.username, acct: `@${auth.user.username}@${auth.host}` };
  return null;
}

function memberHtml(c) {
  const stats = Object.entries(STAT_NAME).map(([k, n]) => `<span>${n} ${c[k]}</span>`).join("");
  return `
    <div class="er-member">
      ${avatar(c, "big")}
      <p class="er-name">${esc(c.name)}</p>
      <p class="er-acct">@${esc(c.id)}</p>
      <p class="er-job">${esc(JOBS[c.job].name)}　Lv ${c.level}</p>
      <p class="er-hp">HP ${c.maxHp}${c.maxMp ? `　MP ${c.maxMp}` : ""}</p>
      <p class="er-stats">${stats}</p>
    </div>`;
}

/** エンディングを 出す。「タイトルに もどる」を 押すと ページを 読みなおす（もどって こない） */
export function runEnding({ reward = 0 } = {}) {
  const layer = document.getElementById("ending-layer");
  const me = playerAccount();
  const leader = state.party[0];
  layer.innerHTML = `
    <div class="er-roll">
      <div class="er-track">
        <section class="er-clear">
          <p class="er-gameclear">GAME CLEAR</p>
          <p>王「おお……塔の てっぺんの 藍が 正気に もどったか！<br>
          タイムラインにも 平和が もどった。${reward ? `褒美として ${reward} G を 取らせよう` : ""}」</p>
          <p class="er-dim">${leader ? esc(leader.name) + "たちの" : "そなたらの"} 名は、タイムラインで 長く 語り継がれることだろう。</p>
        </section>
        <section>
          <p class="er-head">${esc(GAME_TITLE)}</p>
        </section>
        <section>
          <p class="er-head">冒険者</p>
          ${state.party.map(memberHtml).join("")}
        </section>
        <section class="er-thanks">
          <p class="er-head">Thanks</p>
          ${me ? `<p class="er-name">${esc(me.name)}</p><p class="er-acct">${esc(me.acct)}</p>` : `<p class="er-name">あなた</p>`}
          <p class="er-dim">遊んでくれて ありがとう！</p>
        </section>
        <section class="er-end">
          <p class="er-gameclear">THE END</p>
          <p class="er-dim">このあとも 塔での 冒険を 続けられます</p>
          <button type="button" class="er-back">タイトルに もどる</button>
        </section>
      </div>
    </div>`;
  fixAvatars(layer);
  layer.hidden = false;
  playBgm("ending");

  const roll = layer.querySelector(".er-roll"), track = layer.querySelector(".er-track");
  const back = layer.querySelector(".er-back");
  let y = roll.clientHeight * 0.3, fast = false, last = performance.now(), done = false;
  // 最後は「THE END」と ボタンが 画面の まんなかで 止まる
  const stopAt = () => {
    const end = layer.querySelector(".er-end");
    return roll.clientHeight / 2 - (end.offsetTop + end.offsetHeight / 2);
  };
  const step = now => {
    if (done) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    y = Math.max(stopAt(), y - SPEED * (fast ? FAST : 1) * dt);
    track.style.transform = `translateY(${y}px)`;
    requestAnimationFrame(step);
  };
  track.style.transform = `translateY(${y}px)`;
  requestAnimationFrame(step);
  roll.addEventListener("click", e => { if (e.target !== back) fast = !fast; });
  back.addEventListener("click", () => {
    done = true;
    save();
    location.reload();             // タイトル画面から（「とちゅうから」で クリアの あとの 続きが できる）
  });
}
