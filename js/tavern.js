// 酒場：SNS のURLから仲間を召喚する・パーティーを編成する・キャラクターを消す・セーブ／ロード

import { state, save, load, hasSave, alive, MAX_ROSTER, MAX_PARTY } from "./state.js";
import { JOBS } from "./jobs.js";
import { STARTER } from "./items/index.js";
import { giveItem, toggleEquip, recalc, itemName } from "./inventory.js";
import { parseMisskeyUrl, fetchMisskeyProfile, characterSeed, cleanName, referrerHint } from "./sns.js";
import { STAT_NAME } from "./rules.js";
import { detailTable } from "./menu.js";
import { choose, BACK, yesNo, avatar, fixAvatars, renderParty } from "./ui.js";
import { esc, mod } from "./util.js";

export async function tavern(p) {
  p.setTitle("酒場《星見の杯》");
  p.log.textContent = "マスター「いらっしゃい。仲間を探すなら、そいつの SNS のアドレスを 教えてくれ」";

  while (true) {
    draw(p);
    const party = state.party;
    const bench = state.roster.filter(c => !state.partyIds.includes(c.id));

    const cmd = await choose(p.cmd, "", [
      { label: "召喚する",       value: "summon", disabled: state.roster.length >= MAX_ROSTER, note: `登録 ${state.roster.length}/${MAX_ROSTER}` },
      { label: "仲間に加える",   value: "add",    disabled: party.length >= MAX_PARTY || !bench.length, note: `パーティー ${party.length}/${MAX_PARTY}` },
      { label: "仲間からはずす", value: "remove", disabled: !party.length },
      { label: "キャラクターを消す", value: "delete", disabled: !state.roster.length },
      { label: "セーブする",     value: "save" },
      { label: "ロードする",     value: "load",   disabled: !hasSave() },
      { label: "酒場を出る",     value: BACK },
    ]);
    if (cmd === BACK) return;

    if (cmd === "summon") await summon(p);

    if (cmd === "add") {
      const c = await choose(p.cmd, "だれを パーティーに 加える？（後ろに並ぶ）", [
        ...bench.map(c => ({ label: c.name, value: c, note: `${JOBS[c.job].name} Lv${c.level}${alive(c) ? "" : "　戦闘不能"}` })),
        { label: "もどる", value: BACK },
      ]);
      if (c !== BACK) {
        state.partyIds.push(c.id);
        p.log.textContent = `${c.name}が パーティーに 加わった。`;
      }
    }

    if (cmd === "remove") {
      const c = await choose(p.cmd, "だれを パーティーから はずす？", [
        ...state.party.map(c => ({ label: c.name, value: c, note: `${JOBS[c.job].name} Lv${c.level}` })),
        { label: "もどる", value: BACK },
      ]);
      if (c !== BACK) {
        state.partyIds = state.partyIds.filter(id => id !== c.id);
        p.log.textContent = `${c.name}は 酒場で 待つことに なった。`;
      }
    }

    if (cmd === "delete") {
      const c = await choose(p.cmd, "だれを 消す？", [
        ...state.roster.map(c => ({ label: c.name, value: c, note: `${JOBS[c.job].name} Lv${c.level}` })),
        { label: "もどる", value: BACK },
      ]);
      if (c === BACK) continue;
      const orb = c.items.some(i => i.id === "orb") ? "星のオーブも 失われる。" : "";
      if (await yesNo(p.cmd, `${c.name}を 消す？ 持ち物も なくなり、元には もどせない。${orb}`)) {
        state.roster = state.roster.filter(x => x !== c);
        state.partyIds = state.partyIds.filter(id => id !== c.id);
        p.log.textContent = `${c.name}は 旅立っていった……`;
      }
    }

    if (cmd === "save") {
      p.log.textContent = save()
        ? "マスター「冒険の記録は たしかに あずかった」（ブラウザに セーブしました）"
        : "セーブできませんでした。ブラウザの保存領域が 使えない設定に なっています。";
    }

    if (cmd === "load") {
      if (await yesNo(p.cmd, "セーブした ところから やりなおす？ 今の 状態は 失われる。")) {
        p.log.textContent = load() ? "セーブデータを 読み込んだ。" : "セーブデータを 読み込めなかった。";
      }
    }
  }
}

function draw(p) {
  p.body.innerHTML = state.roster.length
    ? detailTable(state.roster, { mark: c => state.partyIds.includes(c.id) ? "★" : "" })
      + `<p class="muted">★ = パーティーの メンバー。画面下の パーティー表示で 上の段が 前列、下の段が 後列。</p>`
    : `<p>まだ だれも 登録されていない。「召喚する」から Misskey のプロフィールURLを 入力しよう。</p>`;
  fixAvatars(p.body);
  renderParty();
}

/* ================= 召喚 ================= */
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
  s[job.main] = Math.min(18, s[job.main] + 2);                 // 職業の得意な能力 +2
  const hp = job.baseHp + Math.max(0, mod(s.vit)) * 2;
  const castStat = job.school === "mage" ? s.int : s.pie;
  const mp = job.school ? job.baseMp + Math.max(0, mod(castStat)) : 0;

  const c = {
    id: info.acct, url: info.url,
    name: profile.name, icon: profile.icon,
    job: seed.job, ...s,
    level: 1, exp: 0,
    hp, maxHp: hp, mp, maxMp: mp,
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
