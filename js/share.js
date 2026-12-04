// 王様への「報告」＝ Misskey への 投稿文と 投稿画面の URL を 作る
//
// ゲームが 勝手に 投稿することは しない。Misskey の 投稿画面を 別タブで 開くだけで、
// 文を 確かめて 投稿するのは プレイヤー本人。
//
// 報告できること（それぞれ 1回だけ。記録は state.flags.reported）
//   start       … 4人の パーティーで 挑戦スタート
//   boss:b1f 〜 boss:b5f … 各階の ボスを 倒した（5階は 藍を 止めた）
//   wipe        … 全滅した（全滅するたびに 1回 報告できる。記録は state.flags.wipe）
//
// 報酬：進み具合の 報告（start と boss）は 100G から 1回ごとに 倍（100 → 200 → 400 …）
//       全滅の 報告は ゴールドの かわりに 先頭の 仲間を 無料で いきかえらせる

import { state, MAX_PARTY } from "./state.js";
import { JOBS } from "./jobs.js";
import { FLOORS } from "./maps/index.js";
import { currentAuth } from "./miauth.js";

export const GAME_TITLE = "Misskeyの塔 ～藍ちゃんを止めろ～";
export const GAME_URL = "https://hama3ura-dev.github.io/dungeon/";
export const HASHTAG = "#misskeyの塔";
export const FIRST_REWARD = 100;        // 最初の 報告の ほうび（このあと 倍ずつ 増える）

/** 「戦士Aと 僧侶Bと 盗賊C」のような 仲間の 並び */
export function partyLabel(party = state.party) {
  return party.map(c => `${JOBS[c.job].name}${c.name}`).join("と ");
}

/** 今 報告できること の 一覧 [{ id, title, body }] */
export function availableReports() {
  const done = state.flags.reported ?? {};
  const list = [];

  if (!done.start && state.party.length >= MAX_PARTY) {
    list.push({ id: "start", title: "塔への 挑戦を 始める",
      body: `Misskeyの塔に ${partyLabel()}で 挑戦スタート！` });
  }

  FLOORS.forEach((map, i) => {
    const id = `boss:${map.id}`;
    if (done[id] || !state.flags.bosses?.[map.id] || !map.boss) return;
    const who = state.flags.won?.[map.id] ?? partyLabel();     // ボスを 倒したときの 仲間
    const last = i === FLOORS.length - 1;
    list.push(last
      ? { id, title: "藍を 止めた",
          body: `Misskeyの塔の 最上階で、${who}と 力を 合わせて 暴走した 藍ちゃんを 止めました！` }
      : { id, title: `${i + 1}階の ${map.boss.name}を 倒した`,
          body: `Misskeyの塔 ${i + 1}階の ボス「${map.boss.name}」を ${who}で 倒しました！ 次は ${i + 2}階へ！` });
  });

  const w = state.flags.wipe;
  if (w) {
    list.push({ id: "wipe", title: `${w.floor}階で 全滅した`,
      body: `Misskeyの塔 ${w.floor}階で ${w.party}が 全滅しました……。でも あきらめずに 再挑戦します！` });
  }
  return list;
}

/** 投稿する 文（タイトル・本文・ハッシュタグ・ゲームの リンク） */
export function postText(report) {
  return `【${GAME_TITLE}】\n${report.body}\n${HASHTAG}\n${GAME_URL}`;
}

/** 次の 進み具合の 報告で もらえる ゴールド（100 → 200 → 400 …） */
export function nextReward() {
  const n = Object.keys(state.flags.reported ?? {}).filter(id => id !== "wipe").length;
  return FIRST_REWARD * 2 ** n;
}

/** 投稿に 使う サーバー：Misskey で ログイン中なら そのサーバー、主人公が いれば その サーバー */
export function homeServer() {
  const auth = currentAuth();
  if (auth?.host) return auth.host;
  const hero = state.roster.find(c => c.hero);
  return hero?.id?.includes("@") ? hero.id.split("@").pop() : null;
}

/** Misskey の 投稿画面の URL。server を 省くと Misskey Hub（サーバーを 選んでから 投稿できる） */
export function shareUrl(text, server = null) {
  const q = encodeURIComponent(text);
  return server
    ? `https://${server}/share?text=${q}`
    : `https://misskey-hub.net/share/?text=${q}&visibility=public&localOnly=0`;
}
