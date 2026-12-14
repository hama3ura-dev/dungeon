// 酒場：仲間（いちらん・召喚）・ならびかえ・もちものの 整理
// セーブは オートセーブ（酒場を 出た とき・召喚の あと）。酒場の「セーブする」「ロードする」は なくした
//   パーティーに 入れる・はずす・キャラクターを 消す は、ステータス画面（js/status.js）で 1人ずつ 行う

import { state, save, MAX_ROSTER, MAX_PARTY } from "./state.js";
import { JOBS, JOB_ORDER } from "./jobs.js";
import { STARTER } from "./items/index.js";
import { giveItem, toggleEquip, recalc, itemName } from "./inventory.js";
import { parseMisskeyUrl, fetchMisskeyProfile, characterSeed, cleanName, referrerHint, fromMisskeyUser } from "./sns.js";
import { organizeMenu } from "./storage.js";
import { normalizeHost, startLogin, completeLogin, currentAuth, logout, fetchFollowers } from "./miauth.js";
import { MISSKEY_SERVERS } from "./misskey-servers.js";
import { STAT_NAME } from "./rules.js";
import { detailTable } from "./menu.js";
import { reorderParty } from "./party.js";
import { choose, BACK, avatar, fixAvatars, renderParty, place } from "./ui.js";
import { openStatus } from "./status.js";
import { audioLocked } from "./bgm.js";
import { esc, mod } from "./util.js";

/**
 * @param opts.login "login"（Misskey で許可して もどってきた） / "cancel"（許可せずに もどってきた）
 * @param opts.note  最初に出す メッセージ
 */
export async function tavern(p, opts = {}) {
  place.tavern = true;                 // ステータス画面の「倉庫」は 酒場でだけ
  try { await tavernMenu(p, opts); } finally { place.tavern = false; }
}

async function tavernMenu(p, opts) {
  p.setTitle("酒場《星見の杯》");
  p.greet(opts.note || "マスター「いらっしゃい。Misskey で ログインすれば、あんたと フォロワーを まとめて 呼べるぜ」");

  if (opts.login === "login") { draw(p); await afterLogin(p); }

  while (true) {
    draw(p);
    const party = state.party;

    const cmd = await choose(p.cmd, "", [
      { label: "なかま", value: "members", note: "いちらん・召喚（パーティーへの 出し入れは ステータス画面で）" },
      { label: "ならびかえ",     value: "order",  disabled: party.length < 2, note: "前列・後列を 入れかえる" },
      { label: "もちものを 整理する", value: "organize", disabled: !party.length, note: "ならべかえ・わたす・倉庫・未鑑定を 集める" },
      { label: "酒場を出る",     value: BACK, note: "出ると オートセーブ" },
    ], { cardNav: true });   // 矢印キーで 下の カードへも 行ける（Enter で ステータス画面）
    if (cmd === BACK) return;

    if (cmd === "members") await membersMenu(p);
    if (cmd === "order") await reorderParty(p, () => draw(p));
    if (cmd === "organize") await organizeMenu(p);
  }
}

/** 酒場の 本文：登録の 人数だけ（くわしくは「なかま」→「仲間いちらん」） */
function draw(p) {
  p.body.innerHTML = state.roster.length
    ? `<p>登録 ${state.roster.length}/${MAX_ROSTER}人　パーティー ${state.party.length}/${MAX_PARTY}人</p>
       <p class="muted">画面下の パーティー表示で 上の段が 前列、下の段が 後列。カードを タップすると ステータス画面。</p>`
    : `<p>まだ だれも 登録されていない。「なかま」→「Misskeyで 仲間を 召喚」で ログインすると、あなたが 主人公に なり、フォロワーから 仲間を 選べる。</p>`;
  renderParty();
}

/** なかま：いちらん・召喚 */
async function membersMenu(p) {
  while (true) {
    draw(p);
    const auth = currentAuth();
    const cmd = await choose(p.cmd, "なかま", [
      { label: "仲間いちらん", value: "list", disabled: !state.roster.length,
        note: `登録 ${state.roster.length}/${MAX_ROSTER}　タップで ステータス画面` },
      { label: "Misskeyで 仲間を 召喚", value: "misskey",
        note: auth ? `@${auth.user.username}@${auth.host} で ログイン中` : "自分（主人公）と フォロワーを 召喚" },
      { label: "URLで 召喚", value: "summon", disabled: state.roster.length >= MAX_ROSTER, note: `登録 ${state.roster.length}/${MAX_ROSTER}` },
      { label: "もどる", value: BACK },
    ], { cardNav: true });
    if (cmd === BACK) return;
    if (cmd === "list") await rosterList(p);
    if (cmd === "misskey") await misskeyMenu(p);
    if (cmd === "summon") await summon(p);
  }
}

/** 仲間いちらん：登録した 全員の カード（縦に スクロール）。タップで ステータス画面 */
async function rosterList(p) {
  const mark = c => (state.partyIds.includes(c.id) ? "★" : "") + (c.hero ? `<span class="badge">主人公</span> ` : "");
  let scroll = 0;
  while (state.roster.length) {
    p.body.innerHTML = detailTable(state.roster, { mark, tap: true })
      + `<p class="muted">★ = パーティーの メンバー。カードを タップすると ステータス画面（パーティーに 入れる・はずす・消す）。</p>`;
    fixAvatars(p.body);
    renderParty();
    p.body.scrollTop = scroll;

    // カードを 押したら「もどる」を 待つのを 打ち切って、その人の ステータス画面を 開く
    const ac = new AbortController();
    const roster = state.roster;
    p.body.querySelectorAll(".ccard").forEach((el, i) => {
      el.addEventListener("click", () => ac.abort({ open: roster[i] }));
      el.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ac.abort({ open: roster[i] }); }
      });
    });
    const r = await choose(p.cmd, "仲間いちらん", [{ label: "もどる", value: BACK, note: "Esc" }], { signal: ac.signal });
    if (r === BACK) return;
    scroll = p.body.scrollTop;
    if (r?.open) await openStatus(r.open, state.roster);
  }
}

/* ================= Misskey でログインして召喚 ================= */
async function misskeyMenu(p) {
  const auth = currentAuth();
  if (!auth) return loginForm(p);

  const cmd = await choose(p.cmd, `@${auth.user.username}@${auth.host} で ログイン中`, [
    { label: "フォロワーから 召喚", value: "followers", disabled: state.roster.length >= MAX_ROSTER,
      note: `登録 ${state.roster.length}/${MAX_ROSTER}` },
    { label: "自分を 主人公に する", value: "hero", note: "パーティーに 空きが あれば 加わる" },
    { label: "別の アカウントで ログイン", value: "relogin" },
    { label: "ログアウト", value: "logout", note: "この ブラウザから ログイン情報を 消す" },
    { label: "もどる", value: BACK },
  ]);
  if (cmd === "followers") await pickFollowers(p, auth);
  if (cmd === "hero") p.log.textContent = await addHero(auth);
  if (cmd === "relogin") { logout(); await loginForm(p); }
  if (cmd === "logout") { logout(); p.log.textContent = "ログアウトした。"; }
}

/** サーバーを確かめて、Misskey の 許可画面へ 移る */
function loginForm(p) {
  const server = referrerHint()?.host ?? "misskey.io";
  // サーバーは 一覧（js/misskey-servers.js。ユーザーの 多い 順）から 選ぶ。一覧に ない ときは「そのほか」で 入力する
  const OTHER = "";
  const listed = MISSKEY_SERVERS.some(s => s.host === server);
  const label = s => s.name.toLowerCase() === s.host ? s.host : `${s.name}（${s.host}）`;
  return new Promise(resolve => {
    p.cmd.innerHTML = `
      <form class="summon">
        <label for="mk-sel" class="cmd-title">あなたの Misskey サーバー</label>
        <div class="summon-row">
          <select id="mk-sel">
            ${MISSKEY_SERVERS.map(s => `<option value="${esc(s.host)}"${s.host === server ? " selected" : ""}>${esc(label(s))}</option>`).join("")}
            <option value="${OTHER}"${listed ? "" : " selected"}>そのほか（サーバー名を 入力する）</option>
          </select>
          <input id="mk-host" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
                 value="${listed ? "" : esc(server)}" placeholder="例：misskey.example.com" aria-label="サーバー名"${listed ? " hidden" : ""}>
          <button type="submit" class="primary">ログイン</button>
          <button type="button" class="ghost">もどる</button>
        </div>
        <p class="muted">Misskey の 画面で「許可」を 押すと、この 酒場に もどってきます。<br>
          ゲームが 使うのは 読み取りだけ（あなたの 名前・アイコン・フォロワーの 一覧）。投稿などは しません。</p>
      </form>`;
    const form = p.cmd.querySelector("form");
    const sel = form.querySelector("select");
    const input = form.querySelector("input");
    // 「そのほか」を 選んだ ときだけ 入力欄を 出す
    sel.addEventListener("change", () => {
      input.hidden = sel.value !== OTHER;
      if (!input.hidden) input.focus();
    });
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); done(); } };
    function done() {
      removeEventListener("keydown", onKey);
      p.cmd.innerHTML = "";
      resolve();
    }
    addEventListener("keydown", onKey);
    form.addEventListener("submit", e => {
      e.preventDefault();
      const host = normalizeHost(sel.value === OTHER ? input.value : sel.value);
      if (!host) { p.log.textContent = "サーバーの 名前を 確かめてください（例: misskey.io）"; return; }
      p.log.textContent = `${host} の ログイン画面へ 移動します……`;
      if (!startLogin(host)) {
        p.log.textContent = "ブラウザの 保存領域が 使えないため、ログインできません。";
        done();
      }
      // うまくいけば このページから 離れる
    });
    form.querySelector(".ghost").addEventListener("click", done);
    (input.hidden ? sel : input).focus();
  });
}

/** Misskey から もどってきた：トークンを受け取り、主人公を 登録して、フォロワーを 選ぶ */
async function afterLogin(p) {
  p.log.textContent = "Misskey に 問い合わせ中……";
  let auth;
  try { auth = await completeLogin(); }
  catch (e) { p.log.textContent = e.message; return; }
  draw(p);
  p.log.textContent = await addHero(auth);
  draw(p);
  // Misskey から もどると ページを 読み込み直すので、画面に さわるまで BGM が 鳴らない。
  // 1回 ボタンを 押して もらい、その タップで 酒場の 曲を 鳴らす（js/bgm.js の unlock）
  if (audioLocked()) {
    const full = state.roster.length >= MAX_ROSTER;
    await choose(p.cmd, "", [{ label: full ? "つづける" : "フォロワーを えらぶ", value: true }]);
  }
  if (state.roster.length < MAX_ROSTER) await pickFollowers(p, auth);
}

/** ログインした 本人を 主人公として 登録し、パーティーに 空きが あれば 加える。メッセージを返す */
async function addHero(auth) {
  const { info, profile } = fromMisskeyUser(auth.user, auth.host);
  let c = state.roster.find(x => x.id === info.acct);
  let msg;
  if (c) {
    c.name = profile.name;
    if (profile.icon) c.icon = profile.icon;
    if (profile.banner !== undefined) c.banner = profile.banner;
    msg = `${c.name}が 主人公に なった。`;
  } else {
    if (state.roster.length >= MAX_ROSTER) return "登録が いっぱいで、主人公を 登録できない。だれかを 消してから もう一度。";
    c = createCharacter(info, profile, await characterSeed(info.acct));
    state.roster.unshift(c);
    msg = `${c.name}（あなた）が 主人公として 登録された！ 職業は ${JOBS[c.job].name}。`;
  }
  for (const x of state.roster) delete x.hero;
  c.hero = true;
  // パーティーの 並びは 変えない（主人公が 戦士とは かぎらないため 先頭には しない）。空きが あれば 後ろに 加わる
  if (!state.partyIds.includes(c.id)) {
    if (state.partyIds.length < MAX_PARTY) { state.partyIds.push(c.id); msg += "パーティーに 加わった。"; }
    else msg += "パーティーが いっぱいなので、酒場で 待っている。";
  }
  renderParty();
  save();                              // 主人公の 登録も オートセーブ
  return msg;
}

/** 一覧用の 短い 職業名（札の 幅を そろえるため 3文字まで） */
const jobLabel = j => (j === "mage" ? "魔法使" : JOBS[j].name);

/** フォロワーの 一覧から 仲間を 選んで 召喚する */
async function pickFollowers(p, auth) {
  const users = [];          // 読み込んだ フォロワー（{ info, profile, seed, job }）
  let nextId = null;
  let filter = "all";        // 職業で しぼりこみ（"all" か 職業の id）
  const picked = new Set();  // 選んだ acct
  const room = () => MAX_ROSTER - state.roster.length;
  const registered = acct => state.roster.some(c => c.id === acct);

  async function more() {
    p.log.textContent = "フォロワーを 読み込み中……";
    try {
      const r = await fetchFollowers(auth, nextId);
      for (const raw of r.users) {
        const u = fromMisskeyUser(raw, auth.host);
        u.seed = await characterSeed(u.info.acct);   // 職業は 召喚する前から わかる（同じ人は いつも同じ）
        u.job = u.seed.job;
        users.push(u);
      }
      nextId = r.nextId;
      p.log.textContent = users.length
        ? `いっしょに 冒険する フォロワーを えらぼう（あと ${room()}人 登録できる。パーティーの 空きは ${MAX_PARTY - state.party.length}人）`
        : "フォロワーが 見つからなかった。「URLで 召喚する」も 使えるよ。";
      return true;
    } catch (e) { p.log.textContent = e.message; return false; }
  }

  if (!(await more()) || !users.length) return;

  return new Promise(resolve => {
    function render() {
      // 職業ごとの人数（読み込んだ フォロワー）と、しぼりこみの ボタン
      const count = j => users.filter(u => u.job === j).length;
      const bar = [["all", "全員", users.length], ...JOB_ORDER.map(j => [j, jobLabel(j), count(j)])]
        .map(([v, label, n]) => `<button type="button" class="ffilter ${filter === v ? "on" : ""}" data-f="${v}">${label} ${n}</button>`)
        .join("");
      // 今のパーティーと 選んだ人の 職業の 内わけ
      const tally = jobs => JOB_ORDER.map(j => [jobLabel(j),jobs.filter(x => x === j).length])
        .filter(([, n]) => n).map(([name, n]) => `${name}${n}`).join(" ") || "なし";
      const chosenJobs = users.filter(u => picked.has(u.info.acct)).map(u => u.job);
      const comp = `パーティー：${tally(state.party.map(c => c.job))}　／　えらんだ人：${tally(chosenJobs)}`;

      const rows = users.map((u, i) => [u, i]).filter(([u]) => filter === "all" || u.job === filter);
      p.body.innerHTML = `
        <div class="fbar">${bar}</div>
        <p class="fcomp">${comp}</p>
        <div class="flist">${rows.length ? rows.map(([u, i]) => {
          const reg = registered(u.info.acct), sel = picked.has(u.info.acct);
          return `<button type="button" class="frow ${sel ? "sel" : ""}" data-i="${i}" ${reg ? "disabled" : ""}>
            ${avatar(u.profile, "sm")}
            <span class="fn"><span>${esc(u.profile.name)}</span><span class="facct">@${esc(u.info.acct)}</span></span>
            <span class="fjob job-${u.job}">${jobLabel(u.job)}</span>
            <span class="fmark">${reg ? "登録済み" : sel ? "✔" : ""}</span>
          </button>`;
        }).join("") : `<p class="empty">この 職業の フォロワーは まだ いない。${nextId ? "「もっと 見る」で 探そう。" : ""}</p>`}</div>`;
      fixAvatars(p.body);
      const n = picked.size;
      p.cmd.innerHTML = `
        <button type="button" data-a="ok" ${n ? "" : "disabled"}><span class="k"></span><span class="l">${n ? `${n}人を 召喚する` : "フォロワーを えらんでね"}</span><span class="n">あと ${room() - n}人 えらべる</span></button>
        ${nextId ? `<button type="button" data-a="more"><span class="k"></span><span class="l">もっと 見る</span><span class="n">${users.length}人 表示中</span></button>` : ""}
        <button type="button" data-a="back"><span class="k"></span><span class="l">もどる</span><span class="n"></span></button>`;
    }
    function finish() {
      p.body.removeEventListener("click", onPick);
      p.cmd.removeEventListener("click", onCmd);
      removeEventListener("keydown", onKey);
      p.cmd.innerHTML = "";
      resolve();
    }
    function onPick(e) {
      const f = e.target.closest(".ffilter");
      if (f) { filter = f.dataset.f; render(); p.body.scrollTop = 0; return; }
      const b = e.target.closest(".frow");
      if (!b || b.disabled) return;
      const acct = users[+b.dataset.i].info.acct;
      if (picked.has(acct)) picked.delete(acct);
      else if (picked.size < room()) picked.add(acct);
      else { p.log.textContent = `これ以上は 登録できない（あと ${room()}人まで）。`; return; }
      const top = p.body.scrollTop;
      render();
      p.body.scrollTop = top;
    }
    async function onCmd(e) {
      const a = e.target.closest("button")?.dataset.a;
      if (a === "back") { p.log.textContent = "召喚を とりやめた。"; finish(); }
      if (a === "more") {
        p.cmd.innerHTML = "";
        const top = p.body.scrollTop;
        await more();
        render();
        p.body.scrollTop = top;
      }
      if (a === "ok") {
        const chosen = users.filter(u => picked.has(u.info.acct));
        p.cmd.innerHTML = "";
        p.log.textContent = "召喚の 儀式を おこなっている……";
        const names = [];
        for (const u of chosen) {
          if (registered(u.info.acct) || state.roster.length >= MAX_ROSTER) continue;
          const c = createCharacter(u.info, u.profile, u.seed);
          state.roster.push(c);
          if (state.partyIds.length < MAX_PARTY) state.partyIds.push(c.id);
          names.push(c.name);
        }
        renderParty();
        p.log.textContent = names.length
          ? `${names.join("、")}が 仲間に なった！ ${state.roster.length > state.party.length ? "（パーティーに 入りきらない人は 酒場で 待っている）" : ""}`
          : "だれも 召喚しなかった。";
        if (names.length) save();          // 召喚の あとは オートセーブ（酒場で 待つ 人も）
        finish();
      }
    }
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); p.log.textContent = "召喚を とりやめた。"; finish(); } };
    p.body.addEventListener("click", onPick);
    p.cmd.addEventListener("click", onCmd);
    addEventListener("keydown", onKey);
    render();
    p.body.scrollTop = 0;
  });
}

/* ================= URL から召喚 ================= */
async function summon(p) {
  const input = await askUrl(p);
  if (input == null) return;

  let info;
  try { info = parseMisskeyUrl(input); }
  catch (e) { p.log.textContent = e.message; return; }

  if (state.roster.some(c => c.id === info.acct)) {
    p.log.textContent = "その人は もう 登録されている。";
    return;
  }

  p.cmd.innerHTML = "";
  p.log.textContent = "召喚の 儀式を おこなっている……（サーバーに 問い合わせ中）";
  let profile = null, err = "";
  try { profile = await fetchMisskeyProfile(info); }
  catch (e) { err = e.message; }

  const seed = await characterSeed(info.acct);
  const c = createCharacter(info, profile ?? { name: cleanName(info.username), icon: "" }, seed);

  p.body.innerHTML = previewHtml(c, info);
  fixAvatars(p.body);
  p.log.textContent = err
    ? `${err} 名前とアイコンは 取れなかったが、能力は URL から 決まっている。`
    : `${c.name}が すがたを あらわした！`;

  const ok = await choose(p.cmd, "この 冒険者を 仲間に する？", [
    { label: err ? "アイコンなしで 仲間にする" : "仲間にする", value: true },
    { label: "やめる", value: BACK },
  ]);
  if (ok !== true) { p.log.textContent = "召喚を とりやめた。"; return; }

  state.roster.push(c);
  const joined = state.partyIds.length < MAX_PARTY;
  if (joined) state.partyIds.push(c.id);
  p.log.textContent = `${c.name}が 仲間に なった！${joined ? "（パーティーに 加わった）" : "（酒場で 待っている）"}`;
  save();                              // 召喚の あとは オートセーブ
}

/** URL の入力欄を出して、入力された文字列（やめたら null）を返す */
function askUrl(p) {
  // Misskey のリンクから来たなら、そのサーバーのURLを 前もって入れておく
  const hint = referrerHint();
  const server = hint?.host ?? "misskey.io";
  return new Promise(resolve => {
    p.cmd.innerHTML = `
      <form class="summon">
        <label for="summon-url" class="cmd-title">Misskey の プロフィールURL</label>
        <div class="summon-row">
          <input id="summon-url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
                 placeholder="https://${esc(server)}/@username" required>
          <button type="submit" class="primary">召喚する</button>
          <button type="button" class="ghost">もどる</button>
        </div>
        ${hint ? `<p class="muted">${esc(hint.host)} から 来たようだ。@ の後ろに ユーザー名を 入れよう。</p>` : ""}
        <p class="muted">別のサーバーの人は https://${esc(server)}/@username@example.com の形でも入力できます。</p>
      </form>`;
    const form = p.cmd.querySelector("form");
    const input = form.querySelector("input");
    if (hint) input.value = hint.url;
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); done(null); } };
    function done(v) {
      removeEventListener("keydown", onKey);
      p.cmd.innerHTML = "";
      resolve(v);
    }
    addEventListener("keydown", onKey);
    form.addEventListener("submit", e => { e.preventDefault(); done(input.value); });
    form.querySelector(".ghost").addEventListener("click", () => done(null));
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);   // カーソルを末尾（@ の後ろ）へ
  });
}

/** SNS の情報とハッシュからキャラクターを作る */
export function createCharacter(info, profile, seed) {
  const job = JOBS[seed.job];
  const s = { ...seed.stats };
  // 職業の ボーナスは 18 を 超えても そのまま 足す（2026-12-09 まで 18 で 止めていた。能力値の 高い 人ほど 損を するため やめた）
  s[job.main] += 2;                                            // 職業の得意な能力 +2
  for (const [k, v] of Object.entries(job.bonus ?? {})) s[k] += v;   // 職業ごとの ボーナス（js/jobs.js）
  // 足した ぶん。転職で ボーナスを 引くときに 使う（js/town.js）。前の 版で 18 で 止まった 人は ここが 少ない
  const jobBonusGot = {};
  for (const k of Object.keys(s)) if (s[k] !== seed.stats[k]) jobBonusGot[k] = s[k] - seed.stats[k];
  const hp = job.baseHp + Math.max(0, mod(s.vit)) * 2;
  const castStat = job.school === "mage" ? s.int : s.pie;
  const mp = job.school ? job.baseMp + Math.max(0, mod(castStat)) : 0;

  const c = {
    id: info.acct, url: info.url,
    name: profile.name, icon: profile.icon,
    ...(profile.banner !== undefined ? { banner: profile.banner } : {}),   // バナー画像（"" は なし）
    job: seed.job, ...s,
    level: 1, exp: 0,
    hp, maxHp: hp, mp, maxMp: mp,
    jobBonus: jobBonusGot,
    items: [], status: {},
  };
  for (const id of STARTER[seed.job]) {
    giveItem(c, id);
    toggleEquip(c, c.items[c.items.length - 1]);
  }
  recalc(c);
  return c;
}

function previewHtml(c, info) {
  const stats = ["str", "int", "pie", "vit", "agi", "luk"].map(k =>
    `<div><span class="muted">${STAT_NAME[k]}</span><b>${c[k]}</b></div>`).join("");
  return `<div class="summon-card">
    ${avatar(c, "lg")}
    <div class="summon-info">
      <p class="summon-name">${esc(c.name)}</p>
      <p class="muted">@${esc(info.acct)}</p>
      <p>職業 <b>${JOBS[c.job].name}</b>　HP ${c.maxHp}${c.maxMp ? `　MP ${c.maxMp}` : ""}</p>
      <div class="stats">${stats}</div>
      <p class="muted">初期装備：${c.items.map(i => esc(itemName(i))).join("、")}</p>
    </div>
  </div>`;
}
