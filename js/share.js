// 王様への「報告」＝ Misskey への 投稿文と 投稿画面の URL を 作る
//
// ゲームが 勝手に 投稿することは しない。Misskey の 投稿画面を 別タブで 開くだけで、
// 文を 確かめて 投稿するのは プレイヤー本人。
//
// 報告できること（それぞれ 1回だけ。記録は state.flags.reported）
//   start       … 4人の パーティーで 挑戦スタート
//   boss:b1f 〜 boss:b5f … 各階の ボスを 倒した（5階は 藍を 止めた）
//   （全滅の 報告は お城では なく、全滅の 画面から する：js/wipe.js）
//
// 報酬：進み具合の 報告（start と boss）は 500G から 1回ごとに 倍（500 → 1000 → 2000 …）
//
// 今日の 冒険（dailyReport）… 4人で 最初の 報告を した あとは、1日1回 報告できる（クリアの あとも）。
//   褒美は パーティーの 平均レベル（切り上げ）× 100 G。記録は state.flags.daily（報告した 日 "2026-12-08"）。
//   進み具合の 報告とは 別に 記録する（reported に 入れると 倍に なる 褒美の 回数に 数えられて しまう）。
//   日付は 遊んでいる 機械の 日付。毎日 仲間に 通知が 飛ばないよう、@メンションは 付けない

import { state, MAX_PARTY } from "./state.js";
import { JOBS } from "./jobs.js";
import { FLOORS } from "./maps/index.js";
import { currentAuth } from "./miauth.js";
import { referrerHint } from "./sns.js";

export const GAME_TITLE = "Misskeyの塔 ～藍ちゃんを止めろ～";
export const GAME_URL = "https://hama3ura-dev.github.io/dungeon/";
export const HASHTAG = "#misskeyの塔";
export const FIRST_REWARD = 500;        // 最初の 報告の ほうび（このあと 倍ずつ 増える）

/** 「戦士Aと 僧侶Bと 盗賊C」のような 仲間の 並び */
export function partyLabel(party = state.party) {
  return party.map(c => `${JOBS[c.job].name}${c.name}`).join("と ");
}

/**
 * 「戦士 @a@misskey.io と 僧侶 @b@example.com と …」のような @つきの メンションの 並び（投稿で 本人に 通知が 届く）。
 * メンションの 前後は 空ける（日本語が くっつくと メンションに ならない ことが ある）
 */
export function partyMentions(party = state.party) {
  return party.map(c => `${JOBS[c.job].name} @${c.id} `).join("と ");
}

/** ボスを 倒した 階の 数（1階から 続けて 何階まで 倒したか。0〜5） */
export function bossesBeaten() {
  let n = 0;
  while (n < FLOORS.length && state.flags.bosses?.[FLOORS[n].id]) n++;
  return n;
}

/** 今日の 日付（遊んでいる 機械の 日付）"2026-12-08" */
function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** パーティーの 平均レベル（切り上げ） */
export function averageLevel(party = state.party) {
  return party.length ? Math.ceil(party.reduce((s, c) => s + c.level, 0) / party.length) : 0;
}

/** 今日の 冒険の 褒美：平均レベル（切り上げ）× 100 G */
export const dailyReward = () => averageLevel() * 100;

/** 今日の 冒険を 報告できる 時期か（4人で 最初の 報告を した あと） */
export const dailyOpen = () => !!state.flags.reported?.start && state.party.length > 0;

/** 今日は もう 報告したか */
export const dailyDone = () => state.flags.daily === todayKey();

/** 報告した ことを 記録する */
export function markDaily() { state.flags.daily = todayKey(); }

/** 今日の 冒険の 報告 { id, title, body, reward, daily } */
export function dailyReport() {
  const d = new Date();
  const members = state.party.map(c => `${JOBS[c.job].name}${c.name} Lv${c.level}`).join("・");
  const beaten = bossesBeaten();
  const now = state.flags.aiStopped || state.flags.cleared
    ? `藍ちゃんを 止めた 英雄たち、${members} は 今日も 塔を 探索中！ 平均 Lv${averageLevel()}`
    : beaten === 0
      ? `${members} の パーティーで 1階を 探索中！`
      : `${members} の パーティーで ${Math.min(beaten + 1, FLOORS.length)}階を 探索中！（ボス ${beaten}体 撃破）`;
  return { id: "daily", title: "今日の 冒険", daily: true, reward: dailyReward(),
           body: `冒険日誌 ${d.getMonth() + 1}月${d.getDate()}日\n${now}` };
}

/** 今 報告できること の 一覧 [{ id, title, body }] */
export function availableReports() {
  const done = state.flags.reported ?? {};
  const list = [];

  if (!done.start && state.party.length >= MAX_PARTY) {
    list.push({ id: "start", title: "塔への 挑戦を 始める",
      body: `Misskeyの塔に ${partyMentions()}で 挑戦スタート！` });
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

  return list;
}

/** 投稿する 文（タイトル・本文・ハッシュタグ・ゲームの リンク） */
export function postText(report) {
  return `【${GAME_TITLE}】\n${report.body}\n${HASHTAG}\n${GAME_URL}`;
}

/** 次の 進み具合の 報告で もらえる ゴールド（500 → 1000 → 2000 …） */
export function nextReward() {
  const n = Object.keys(state.flags.reported ?? {}).filter(id => id !== "wipe").length;
  return FIRST_REWARD * 2 ** n;
}

/**
 * 投稿に 使う サーバー。上から 順に 見る（2026-12-14 に 決めた）
 *   1. Misskey で ログイン中なら その サーバー（トークンと いっしょに 保存した host）
 *   2. 主人公が いれば その サーバー
 *   3. Misskey の リンクから 来たなら その サーバー（リファラー。本人の サーバーとは かぎらない）
 *   4. どれも なければ null → Misskey Hub の 共有画面（サーバーを 選んでから 投稿）
 */
export function homeServer() {
  const auth = currentAuth();
  if (auth?.host) return auth.host;
  const hero = state.roster.find(c => c.hero);
  if (hero?.id?.includes("@")) return hero.id.split("@").pop();
  return referrerHint()?.host ?? null;
}

/** Misskey の 投稿画面の URL。server を 省くと Misskey Hub（サーバーを 選んでから 投稿できる） */
export function shareUrl(text, server = null) {
  const q = encodeURIComponent(text);
  return server
    ? `https://${server}/share?text=${q}`
    : `https://misskey-hub.net/share/?text=${q}&visibility=public&localOnly=0`;
}
