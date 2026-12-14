// Misskey でログイン（MiAuth）して、自分とフォロワーを召喚する
//
// 流れ
//   1. startLogin(host)：今の冒険の状態を sessionStorage に預けて、Misskey の「許可」画面へ移る
//   2. 許可すると、Misskey が このページに ?session=… を付けて もどしてくる
//      （index.html の先頭で session を取り出し、URL から消す。アナリティクスに送らないため）
//   3. resumeAfterLogin()：預けた状態を もどす（main.js が起動時に呼ぶ）
//   4. completeLogin()：session をアクセストークンに交換し、ログインした本人の情報を受け取る
//   5. fetchFollowers()：フォロワーの一覧を取る
//
// 許可は読み取りだけ（read:account, read:following）。投稿などは できない。
// アクセストークンは このブラウザの localStorage にだけ置き、ほかへは送らない。
//   ゲームを閉じても 残るので、次からは ログインし直さずに フォロワーから 召喚できる
//   （負荷の 高い サーバーで 何度も トークンを 取ると ブロックされる ため。2026-12-14）。
//   消すのは「ログアウト」・「別の アカウントで ログイン」、または サーバーが 401/403 を 返した とき。

import { state, restore } from "./state.js";

const STASH_KEY = "mygame-dungeon-stash";          // Misskey へ行っている間、冒険の状態を預ける
const PENDING_KEY = "mygame-dungeon-miauth-pending"; // { host, session } 許可を待っているログイン
const RETURN_KEY = "mygame-dungeon-miauth-return";   // もどってきたときの session（index.html が入れる）
const AUTH_KEY = "mygame-dungeon-miauth";            // { host, token, user } ログイン中

const ss = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { sessionStorage.removeItem(k); } catch {} },
};
// ログイン中の 情報（AUTH_KEY）だけは ゲームを 閉じても 残す
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

/** サーバー名を整える（https:// や / を取る）。形が変なら null */
export function normalizeHost(input) {
  const s = String(input ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
  return /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/.test(s) ? s : null;
}

/** 1. Misskey の許可画面へ移る（このページから離れる）。移れなければ false */
export function startLogin(host) {
  const session = crypto.randomUUID();
  if (!ss.set(PENDING_KEY, { host, session }) || !ss.set(STASH_KEY, state)) return false;
  const back = location.origin + location.pathname;
  const q = new URLSearchParams({
    name: "Misskeyの塔",
    callback: back,
    permission: "read:account,read:following",
  });
  location.href = `https://${host}/miauth/${session}?${q}`;
  return true;
}

/**
 * 3. 起動時に呼ぶ。Misskey から もどってきたなら、預けた状態を もどす
 * @returns null（関係なし） / "login"（許可して もどってきた） / "cancel"（許可せずに もどってきた）
 */
export function resumeAfterLogin() {
  const stash = ss.get(STASH_KEY);
  if (!stash) return null;
  ss.del(STASH_KEY);
  restore(stash);
  const pending = ss.get(PENDING_KEY);
  const returned = ss.get(RETURN_KEY);
  ss.del(RETURN_KEY);
  if (pending && returned && returned === pending.session) return "login";
  ss.del(PENDING_KEY);
  return "cancel";
}

/** 4. session をトークンに交換する。{ host, token, user } を返す。失敗したら Error */
export async function completeLogin() {
  const pending = ss.get(PENDING_KEY);
  ss.del(PENDING_KEY);
  if (!pending) throw new Error("ログインの 情報が 見つかりません。もう一度 ログインしてください。");
  const res = await post(pending.host, `miauth/${pending.session}/check`, {});
  if (!res?.ok || !res.token || !res.user) throw new Error("Misskey で 許可されませんでした。");
  const auth = { host: pending.host, token: res.token, user: res.user };
  if (!ls.set(AUTH_KEY, auth)) ss.set(AUTH_KEY, auth);   // localStorage が 使えなければ このタブの 中だけ
  return auth;
}

/** ログイン中なら { host, token, user }、そうでなければ null */
export function currentAuth() {
  const auth = ls.get(AUTH_KEY);
  if (auth?.token) return auth;
  // 前の 版は sessionStorage に 置いていた。残っていれば localStorage へ 移す
  const old = ss.get(AUTH_KEY);
  if (old?.token && ls.set(AUTH_KEY, old)) ss.del(AUTH_KEY);
  return old?.token ? old : null;
}

/** ログアウト（このブラウザから トークンを 消す） */
export function logout() { ls.del(AUTH_KEY); ss.del(AUTH_KEY); }

/**
 * 5. フォロワーを取る（新しい順）。続きは untilId に 最後の id を渡す
 * @returns { users: [UserLite], nextId: string | null }
 */
export async function fetchFollowers(auth, untilId = null, limit = 30) {
  const body = { i: auth.token, userId: auth.user.id, limit };
  if (untilId) body.untilId = untilId;
  const rows = await post(auth.host, "users/followers", body);
  if (!Array.isArray(rows)) throw new Error("フォロワーを 読み込めませんでした。");
  return {
    users: rows.map(r => r.follower).filter(Boolean),
    nextId: rows.length === limit ? rows[rows.length - 1].id : null,
  };
}

async function post(host, endpoint, body, timeout = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`https://${host}/api/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (res.status === 401 || res.status === 403) {
      logout();
      throw new Error("ログインの 期限が 切れました。もう一度 ログインしてください。");
    }
    if (!res.ok) throw new Error(`サーバーから 応答が ありません（${res.status}）。`);
    return await res.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("サーバーの 応答が 遅すぎました。");
    if (e instanceof TypeError) throw new Error("サーバーに 接続できませんでした。");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
