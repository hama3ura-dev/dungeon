// SNS（Misskey）のプロフィールURLからキャラクターを作る
//
//   https://misskey.io/@lulu            ← そのサーバーのユーザー
//   https://misskey.io/@lulu@example.jp ← 別のサーバーのユーザー
//
// ・名前とアイコンは Misskey の公開API（users/show）から取得する（ログイン不要）
//   別のサーバーの人は、まず 本人の サーバー（example.jp）に 聞き、だめなら URL の サーバー（misskey.io）に 聞く
//   （URL の サーバーが その人を まだ 知らず「見つからない」と 返す ことが あるため）
// ・能力値と職業は「ユーザー名@サーバー」を SHA-256 でハッシュして決める
//   → 同じ人は、いつ・どの端末で召喚しても同じ能力値・職業になる

import { JOBS, JOB_ORDER } from "./jobs.js";

// ゲームごとの「味付け」。変えると全員の能力値と職業が変わる
const HASH_SALT = "mygame-dungeon:";

/** URL を分解する。形が違えば Error を投げる */
export function parseMisskeyUrl(input) {
  let url;
  try { url = new URL(String(input).trim()); }
  catch { throw new Error("URLの形が正しくありません。https:// から入力してください。"); }
  if (url.protocol !== "https:") throw new Error("https:// で始まるURLを入力してください。");

  const m = decodeURIComponent(url.pathname).match(/^\/@([A-Za-z0-9_]+)(?:@([A-Za-z0-9.-]+))?\/?$/);
  if (!m) throw new Error("Misskey のプロフィールURL（https://サーバー/@ユーザー名）を入力してください。");

  const username = m[1];
  const host = m[2] && m[2].toLowerCase() !== url.host.toLowerCase() ? m[2] : null;
  return {
    server: url.host,                                         // 問い合わせ先
    username,
    host,                                                     // 別サーバーの人ならそのサーバー
    acct: `${username}@${host ?? url.host}`.toLowerCase(),    // 本人を表す文字列（ハッシュに使う）
    url: `https://${url.host}/@${username}${host ? "@" + host : ""}`,
  };
}

/* ---------- どこから来たか（リファラー） ----------
   Misskey のリンクから来たとき、ブラウザが「来たページ」を教えてくれることがある。
   ふつうは https://misskey.io/ のように サーバーの部分だけ（ページの場所は教えてくれない）。
   タブを閉じるまで覚えておき、召喚のURL入力欄に 前もって入れておく。 */
const REFERRER_KEY = "mygame-dungeon-referrer";
let referrer = "";

/** 起動時に1回だけ呼ぶ。別のサイトから来たときだけ覚える */
export function captureReferrer() {
  try { referrer = sessionStorage.getItem(REFERRER_KEY) || ""; } catch {}
  let ref;
  try { ref = new URL(document.referrer); } catch { return; }       // 直接開いた・ブックマーク等は空
  if (ref.protocol !== "https:" || ref.origin === location.origin) return;
  referrer = ref.href;
  try { sessionStorage.setItem(REFERRER_KEY, referrer); } catch {}
}

/** 来たサーバーの情報。分からなければ null
 *  { host: "misskey.io", url: 入力欄に入れる文字列（プロフィールURLまで分かればそれ、なければ "https://host/@"） } */
export function referrerHint() {
  if (!referrer) return null;
  try {
    const u = new URL(referrer);
    let url = `https://${u.host}/@`;
    try { url = parseMisskeyUrl(referrer).url; } catch {}            // プロフィールのページから来た場合
    return { host: u.host, url };
  } catch { return null; }
}

/** https:// の URL だけ 通す（それ以外は ""） */
const httpsOnly = v => typeof v === "string" && v.startsWith("https://") ? v : "";

/** Misskey の公開APIで名前とアイコン・バナー画像を取得する
 *  別のサーバーの人（host あり）は 本人の サーバー → URL の サーバー の 順に 聞く */
export async function fetchMisskeyProfile({ server, username, host }, opts = {}) {
  if (!host) return askUsersShow(server, username, null, opts);
  try {
    return await askUsersShow(host, username, null, opts);         // 本人の サーバー
  } catch (homeErr) {
    try { return await askUsersShow(server, username, host, opts); }  // URL の サーバー（Bパターン）
    catch { throw homeErr; }
  }
}

/** 1つの サーバーの users/show に 聞く */
async function askUsersShow(server, username, host, { timeout = 8000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`https://${server}/api/users/show`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, host }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(res.status === 404 || res.status === 400
      ? "そのユーザーは見つかりませんでした。"
      : `サーバーから応答がありません（${res.status}）。`);
    const u = await res.json();
    return {
      name: cleanName(u.name || u.username),
      icon: httpsOnly(u.avatarUrl),
      banner: httpsOnly(u.bannerUrl),        // プロフィールの バナー画像（ステータス画面の 背景）
    };
  } catch (e) {
    if (e.name === "AbortError") throw new Error("サーバーの応答が遅すぎました。");
    if (e instanceof TypeError) throw new Error("サーバーに接続できませんでした。");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Misskey の API が返すユーザー（UserLite）を、召喚に使う形にする
 * @param server 問い合わせたサーバー（u.host が null なら、このサーバーの人）
 */
export function fromMisskeyUser(u, server) {
  const host = u.host && u.host.toLowerCase() !== server.toLowerCase() ? u.host : null;
  return {
    info: {
      server, username: u.username, host,
      acct: `${u.username}@${host ?? server}`.toLowerCase(),
      url: `https://${server}/@${u.username}${host ? "@" + host : ""}`,
    },
    profile: {
      name: cleanName(u.name || u.username),
      icon: httpsOnly(u.avatarUrl),
      // フォロワー一覧（UserLite）には バナーが 入っていない → undefined（ステータス画面で 取りにいく）
      ...(u.bannerUrl !== undefined ? { banner: httpsOnly(u.bannerUrl) } : {}),
    },
  };
}

/** 表示名を整える：カスタム絵文字 :xxx: を除き、12文字までにする */
export function cleanName(name) {
  const s = String(name).replace(/:[\w@.-]+:/g, "").replace(/\s+/g, " ").trim();
  return [...(s || "？")].slice(0, 12).join("");
}

/** acct から能力値と職業を決める（同じ acct なら必ず同じ結果） */
export async function characterSeed(acct) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(HASH_SALT + acct));
  const b = new Uint8Array(buf);                       // 32バイトの値
  const d6 = i => (b[i] % 6) + 1;                      // 1バイトを サイコロ1個（1〜6）に
  const roll = i => d6(i) + d6(i + 1) + d6(i + 2);     // サイコロ3個 = 3〜18

  const stats = {
    str: roll(0), int: roll(3), pie: roll(6),
    vit: roll(9), agi: roll(12), luk: roll(15),
  };
  return { stats, job: jobFromStats(stats, b[18]) };
}

/**
 * 職業は 一番 高い 能力で 決まる：力→戦士・素早さ→盗賊・信仰心→僧侶・知恵→魔法使い（js/jobs.js の main）
 * 体力と 運は 比べない。一番 高い 値が 並んだら、ハッシュの 19バイト目 ÷ 並んだ 数の あまりで 選ぶ
 * （並びの 順は JOB_ORDER。同じ 人は いつも 同じ 職業）
 */
export function jobFromStats(stats, tieByte) {
  const top = Math.max(...JOB_ORDER.map(j => stats[JOBS[j].main]));
  const tied = JOB_ORDER.filter(j => stats[JOBS[j].main] === top);
  return tied[tieByte % tied.length];
}
