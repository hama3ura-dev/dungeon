// 街：酒場・武器屋・寺院・お城・塔の入り口
// #town-layer を画面いっぱいに表示する。「塔へ」を選ぶと runTown が終わり、main.js がダンジョンを始める。

import { state, alive, MAX_PARTY, save } from "./state.js";
import { JOBS, JOB_ORDER, jobBonus, jobMaxMp } from "./jobs.js";
import { expNeeded, levelUp, STAT_NAME } from "./rules.js";
import { openPanel, choose, BACK, yesNo, renderParty, avatar, fixAvatars } from "./ui.js";
import { recalc } from "./inventory.js";
import { tavern } from "./tavern.js";
import { SPELLS } from "./spells/index.js";
import { shop } from "./shop.js";
import { openZukan, zukanOpen, zukanNote } from "./zukan.js";
import { writeBookScreen } from "./book.js";
import { esc } from "./util.js";
import { bgmEnabled, setBgm, playBgm, playSe, wantedBgm } from "./bgm.js";
import { townIcon } from "./townicons.js";
import { FLOORS } from "./maps/index.js";
import { runEnding } from "./ending.js";
import {
  availableReports, postText, nextReward, homeServer, shareUrl, FIRST_REWARD,
  bossesBeaten, dailyReport, dailyReward, dailyOpen, dailyDone, markDaily,
} from "./share.js";

/** n 回目（0から）の 報告の 褒美 */
const nextRewardOf = n => FIRST_REWARD * 2 ** n;

const layer = document.getElementById("town-layer");

/** 街の オートセーブ（酒場・宿屋・武器屋・寺院・お城を 出た とき）。できなければ 知らせる 文を 返す */
function autoSave() {
  return save() ? "" : "オートセーブできなかった。ブラウザの 保存領域が 使えない 設定に なっている。";
}

/**
 * 街の画面。塔に入ると決めたら終わる
 * @param opts.tavern "login" / "cancel"：Misskey ログインから もどってきた → 酒場の 続きから始める
 * @param opts.castle 全滅を 報告して もどってきた → お城から 始める（王の ことば）
 */
export async function runTown(message = "", opts = {}) {
  const p = openPanel(layer, "");
  let note = message;

  if (opts.tavern) {
    await inTavern(p, { login: opts.tavern, note: message });
    note = autoSave();
  }
  if (opts.castle) {
    renderParty();
    await castle(p, opts.castle);
    note = autoSave();
  }

  while (true) {
    p.setTitle("城下町 ルーメン");
    const goal = currentGoal();
    p.body.innerHTML = `
      <div class="objective"><span class="objective-label">目的</span><p>${esc(goal.text)}</p></div>
      <p class="gold">所持金 ${state.gold} G${state.flags.cleared ? "　<span class=\"badge\">クリア済み</span>" : ""}</p>`;
    p.log.textContent = note;
    note = "";
    renderParty();

    // はじめて 来た ときは お城だけ 選べる（王の 依頼を 聞くまで）
    const first = goal.only === "castle";
    const ready = state.party.some(alive);
    const where = await choose(p.cmd, "どこへ 行く？", [
      { label: "酒場",   value: "tavern", icon: townIcon("tavern"), note: "仲間の召喚・編成", disabled: first },
      { label: "宿屋",   value: "inn",    icon: townIcon("inn"),    note: "回復・レベルアップ", disabled: first },
      { label: "武器屋", value: "shop",   icon: townIcon("shop"),   note: "売買・鑑定・鍛える・装備", disabled: first },
      { label: "寺院",   value: "temple", icon: townIcon("temple"), note: "蘇生・転職", disabled: first },
      { label: "お城",   value: "castle", icon: townIcon("castle"), note: "王に 会う" },
      { label: "塔へ",   value: "dungeon", icon: townIcon("tower"), disabled: first || !ready,
        note: ready ? "パーティーで 塔に 入る" : "生きている 仲間が パーティーに 必要" },
      { label: `BGM：${bgmEnabled() ? "ON" : "OFF"}`, value: "bgm", icon: townIcon(bgmEnabled() ? "bgm" : "bgm_off"),
        note: "音楽を 鳴らす・止める" },
    ], { focus: goal.go });                // はじめの カーソルは 次に 行く 場所

    if (where === "bgm") setBgm(!bgmEnabled());

    if (where === "tavern") await inTavern(p);
    if (where === "inn")    await inn(p);
    if (where === "shop")   await shop(p);
    if (where === "temple") await temple(p);
    if (where === "castle") await castle(p);
    // 施設を 出たら オートセーブ（宿屋の レベルアップが 気に入らなければ、出る 前に リセットすると 入る 前から）
    if (["tavern", "inn", "shop", "temple", "castle"].includes(where)) note = autoSave();
    if (where === "dungeon") { p.close(); return; }
  }
}

/**
 * 街の 画面の「目的」：今 する ことと、次に 行く 場所（はじめの カーソル）。
 * only："castle" なら お城しか 選べない（はじめから 始めて 王に 会う まで）
 */
function currentGoal() {
  const f = state.flags;
  // 王に 会った 印（前の 版の セーブで 仲間が いる・報告した ことが あるなら 会った ことに する）
  const met = f.metKing || state.roster.length > 0 || !!f.reported;
  if (!met) return { text: "お城で 王様の 依頼を 聞こう", go: "castle", only: "castle" };
  if (f.cleared) return { text: "藍を 止めた！ 塔の 探索を 続けるのも よし", go: "dungeon" };
  const n = state.party.length;
  if (!f.reported?.start) {
    if (n === 0) return { text: "パーティーが いません。酒場で 仲間を 召喚しよう", go: "tavern" };
    if (n < MAX_PARTY) return { text: `酒場で 仲間を 集めて 4人の パーティーを 組もう（今 ${n}人）`, go: "tavern" };
    return { text: "4人 そろった！ お城で 王に 報告しよう", go: "castle" };
  }
  if (f.aiStopped) return { text: "藍を 止めた！ お城で 王に 知らせよう", go: "castle" };
  // 塔の 進み具合で かわる（倒した ボスの 次の 階が 目標）
  const beaten = bossesBeaten(), last = FLOORS.length;
  if (beaten === 0) return { text: "Misskeyの塔へ 向かい、まずは 1階の ボスを 倒そう", go: "dungeon" };
  if (beaten < last - 1) return { text: `Misskeyの塔へ 向かい、${beaten + 1}階の ボスを 倒そう`, go: "dungeon" };
  return { text: `Misskeyの塔へ 向かい、${last}階で 暴走する 藍を 止めよう`, go: "dungeon" };
}

/** 酒場に いる 間だけ 酒場の 曲に する（出たら 街の 曲に もどす） */
async function inTavern(p, opts) {
  state.flags.tavern = true;                        // 酒場に 入った（お城の モンスター図鑑が 開く）
  playBgm("tavern");
  try {
    await tavern(p, opts);
  } finally {
    playBgm("town");
  }
}

/* ================= 宿屋 =================
   泊まると回復し、経験値がたまっていればレベルが上がる（レベルアップは宿屋でだけ起きる） */
const ROOMS = [
  { name: "馬小屋",       price: c => 0,             desc: "無料。MPだけ 回復する",   hp: false },
  { name: "ふつうの部屋", price: c => 10 * c.level,  desc: "HPと MPが 全回復",        hp: true  },
  // 特別室（50 G × レベル、全回復＋毒も 治る）は 2026-12-09 に なくした。毒は 街に もどると 消える（js/main.js の goTown）
];

async function inn(p) {
  p.setTitle("宿屋《まどろみ亭》");
  p.greet("女将「いらっしゃい。泊まって いくかい？ 経験を 積んだ人は、ひと晩 休めば 強くなれるよ」");

  while (true) {
    // 泊まれるのは パーティーの 仲間だけ（酒場で 待機中の 人は 選べない）。戦闘不能の 人は 寺院が 先
    const party = state.party;
    const partyAlive = party.filter(alive);
    p.body.innerHTML = `<p>泊まると 回復し、経験値が たまっていれば レベルが 上がる。料金は 1人ずつ レベルで 決まる。</p>
      ${levelInfoHtml(party)}
      <p class="gold">所持金 ${state.gold} G</p>`;
    fixAvatars(p.body);

    const who = await choose(p.cmd, party.length ? "だれが 泊まる？" : "パーティーが いない。酒場で 仲間を 加えよう", [
      ...(partyAlive.length ? [{ label: "パーティー全員", value: "party", note: `${partyAlive.length}人` }] : []),
      ...party.map(c => ({ label: c.name, value: c, char: c, disabled: !alive(c),
                           note: alive(c) ? `${JOBS[c.job].name} Lv${c.level}${canLevelUp(c) ? "　LvUP" : ""}` : "戦闘不能（寺院へ）" })),
      { label: "宿屋を出る", value: BACK },
    ], { hint: "1人ずつ 泊まるときは、下の 仲間の カードを タップ",
         glow: false });   // 入った ときは カードを 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (who === BACK) return;
    const guests = who === "party" ? partyAlive : [who];

    const room = await choose(p.cmd, `${who === "party" ? "みんな" : who.name}は どの 部屋に する？（所持金 ${state.gold} G）`, [
      ...ROOMS.map(r => {
        const total = guests.reduce((s, c) => s + r.price(c), 0);
        return { label: r.name, value: r, disabled: state.gold < total, note: `${total} G　${r.desc}` };
      }),
      { label: "もどる", value: BACK },
    ]);
    if (room === BACK) continue;

    state.gold -= guests.reduce((s, c) => s + room.price(c), 0);
    const lines = [];
    let leveled = false;           // 1人でも レベルが 上がった
    for (const c of guests) {
      if (room.hp) c.hp = c.maxHp;
      c.mp = c.maxMp;
      let grew = false;
      while (c.exp >= expNeeded(c)) {
        const up = levelUp(c);
        grew = leveled = true;
        lines.push(`${c.name}は レベル${c.level}に あがった！ 最大HP+${up.hp}${up.mp ? `　最大MP+${up.mp}` : ""}${up.stat ? `　${STAT_NAME[up.stat]}+1` : ""}`);
        // この レベルで 覚える 呪文（呪文は レベルが 届けば 自動で 使える。ここでは 知らせるだけ）
        const learned = SPELLS.filter(s => s.school === JOBS[c.job].school && s.level === c.level);
        if (learned.length) lines.push(`${c.name}は ${learned.map(s => s.name).join("と ")}を おぼえた！`);
      }
      if (!grew) lines.push(`${c.name}は つぎの レベルまで あと ${expNeeded(c) - c.exp}。`);
    }
    renderParty();
    // 1人でも レベルが 上がったら、町の 曲を 止めて レベルアップの ファンファーレ（js/sounds.js の levelup）
    const tuneEnd = leveled ? Date.now() + LEVELUP_MS : 0;
    if (leveled) { playBgm(null); playSe("levelup"); }
    p.body.innerHTML = `<p>${room.name}で ひと晩 休んだ。朝に なった。</p>
      <ul class="results">${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
      <p class="gold">所持金 ${state.gold} G</p>`;
    p.log.textContent = "女将「よく 眠れたかい？ 気をつけて いっておいで」";
    await choose(p.cmd, "", [{ label: "つづける", value: true }]);
    // ファンファーレが 終わってから 町の 曲に もどす（その 間に 別の 曲に 切りかわって いたら さわらない）
    if (leveled) setTimeout(() => { if (wantedBgm() === null) playBgm("town"); }, Math.max(0, tuneEnd - Date.now()));
  }
}
const LEVELUP_MS = 2300;   // レベルアップの ファンファーレの 長さ（js/sounds.js の levelup。余韻 こみ）

const canLevelUp = c => c.exp >= expNeeded(c);

function levelInfoHtml(chars) {
  if (!chars.length) return "";
  return `<ul class="results">${chars.map(c => `<li>${avatar(c)} ${esc(c.name)}　Lv${c.level}
    ${canLevelUp(c) ? `<span class="badge">レベルアップ できる</span>` : `<span class="muted">あと ${expNeeded(c) - c.exp}</span>`}</li>`).join("")}</ul>`;
}

/* ================= 寺院 ================= */
const reviveCost = c => c.level * 100;
const jobChangeCost = c => c.level * 200;
/** 祈り：能力値を 1つ +1。値段は 1人ごとに 祈った 回数で 上がる（1回め 1000 G → 2回め 2000 G → …）。回数は c.prayers */
const PRAYER_STEP = 1000;
const prayerCost = c => PRAYER_STEP * ((c.prayers ?? 0) + 1);

async function temple(p) {
  p.setTitle("寺院《白き灯》");
  while (true) {
    p.greet("神官「迷える 魂を 呼び戻しに 来たのか。それとも 新たな 道を 歩むか」");
    p.body.innerHTML = `<p>蘇生：戦闘不能の 仲間を いきかえらせる（レベル × 100 G）<br>
      転職：職業を 変える（レベル × 200 G）<br>
      祈り：能力値を 1つ +1 する（1人 1回め ${PRAYER_STEP} G、祈るたびに ${PRAYER_STEP} G ずつ 上がる）</p><p class="gold">所持金 ${state.gold} G</p>`;
    const what = await choose(p.cmd, "何を する？", [
      { label: "いきかえらせる", value: "revive", note: "戦闘不能の 仲間" },
      { label: "転職する", value: "job", note: "レベル × 200 G。装備は すべて はずれる" },
      { label: "祈りを ささげる", value: "pray", note: `${PRAYER_STEP} G から。能力値を 1つ +1` },
      { label: "寺院を出る", value: BACK },
    ]);
    if (what === BACK) return;
    if (what === "revive") await revive(p);
    if (what === "job") await jobChange(p);
    if (what === "pray") await pray(p);
  }
}

/* 祈り：能力値を 1つ +1（何回でも。値段は 1人ごとに 1000 G → 2000 G → …）。HP・MP は 今は 変わらず、体力・知恵・信仰心は これからの レベルアップで 効く */
async function pray(p) {
  while (true) {
    const people = state.roster.filter(alive);           // パーティーの 仲間も 酒場で 待つ 人も
    const body = () => p.body.innerHTML = `<p>お布施で、能力値を 1つ +1 する。何度でも 祈れるが、お布施は 1人ごとに 祈るたびに ${PRAYER_STEP} G ずつ 上がる。</p>
      <p class="muted">体力・知恵・信仰心は、これからの レベルアップで 増える HP・MP に 効く（今の HP・MP は 変わらない）</p>
      <p class="gold">所持金 ${state.gold} G</p>`;
    body();
    const c = await choose(p.cmd, people.length ? "だれが 祈る？" : "祈れる 仲間が いない", [
      ...people.map(c => ({ label: c.name, value: c, char: c, disabled: state.gold < prayerCost(c),
                            note: `${prayerCost(c)} G　${JOBS[c.job].name} Lv${c.level}　${Object.keys(STAT_NAME).map(k => `${STAT_NAME[k][0]}${c[k]}`).join(" ")}` })),
      { label: "もどる", value: BACK },
    ], { glow: false });
    if (c === BACK) return;

    while (true) {
      const cost = prayerCost(c);
      const k = await choose(p.cmd, `${c.name}は 何を 願う？（お布施 ${cost} G・所持金 ${state.gold} G）`, [
        ...Object.keys(STAT_NAME).map(k => ({ label: STAT_NAME[k], value: k, disabled: state.gold < cost,
                                              note: `${c[k]} → ${c[k] + 1}　${STAT_HINT[k]}` })),
        { label: "もどる", value: BACK },
      ]);
      if (k === BACK) break;
      if (!(await yesNo(p.cmd, `${cost} G で ${c.name}の ${STAT_NAME[k]}を ${c[k]} から ${c[k] + 1} に する？`))) continue;
      state.gold -= cost;
      c.prayers = (c.prayers ?? 0) + 1;
      c[k]++;
      playSe("levelup");                                 // 宿屋の レベルアップと 同じ ファンファーレ
      renderParty();
      body();                                            // 所持金を 書き直す
      p.log.textContent = `神官「${c.name}よ、祈りは 届いた」　${c.name}の ${STAT_NAME[k]}が ${c[k]} に なった！`;
      if (state.gold < prayerCost(c)) break;
    }
  }
}
/** 祈りで 選ぶ ときの 能力値の 説明（短く） */
const STAT_HINT = {
  str: "打撃の 強さ・命中", int: "魔法使いの 呪文・MP", pie: "僧侶の 呪文・MP",
  vit: "レベルアップの HP", agi: "行動の 速さ・よけ", luk: "会心・不意打ち",
};

async function revive(p) {
  while (true) {
    const dead = state.roster.filter(c => !alive(c));
    p.body.innerHTML = dead.length
      ? `<p>戦闘不能の 仲間を いきかえらせる。お布施は レベル × 100 G。</p><p class="gold">所持金 ${state.gold} G</p>`
      : `<p>神官「いまは 祈りを 必要とする者は おらぬようだ」</p>`;

    const c = await choose(p.cmd, dead.length ? "だれを いきかえらせる？" : "", [
      ...dead.map(c => ({ label: c.name, value: c, char: c, disabled: state.gold < reviveCost(c), note: `お布施 ${reviveCost(c)} G` })),
      { label: "もどる", value: BACK },
    ], { glow: false });   // カードは 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (c === BACK) return;

    const cost = reviveCost(c);
    if (!(await yesNo(p.cmd, `${cost} G で ${c.name}を いきかえらせる？`))) continue;
    state.gold -= cost;
    c.hp = c.maxHp;
    c.mp = c.maxMp;
    c.status = {};
    renderParty();
    playSe("heal");                                     // いきかえったら 回復の 音
    p.log.textContent = `神官「……おお、${c.name}の 魂が もどってきた！」`;
  }
}

/* 転職：レベル × 200 G。レベル・経験値・HP は そのまま。
   前の 職業の ボーナスを 引いて 新しい 職業の ボーナスを 足す（上限なし・下限 3）。装備は すべて はずれる。
   MP は 新しい 職業で 今の レベルまで 上げてきた 目安に する（js/jobs.js の jobMaxMp）。呪文は レベルが 届いて いる ものを すぐ 使える */
async function jobChange(p) {
  while (true) {
    const people = state.roster.filter(alive);           // パーティーの 仲間も 酒場で 待つ 人も
    p.body.innerHTML = `<p>職業を 変える。レベル・経験値・HPは そのまま、職業の ボーナスは 新しい 職業の ものに なる。
      装備は すべて はずれる。お布施は レベル × 200 G。</p><p class="gold">所持金 ${state.gold} G</p>`;
    const c = await choose(p.cmd, people.length ? "だれが 転職する？" : "転職できる 仲間が いない", [
      ...people.map(c => ({ label: c.name, value: c, char: c, disabled: state.gold < jobChangeCost(c),
                            note: `${JOBS[c.job].name} Lv${c.level}　${jobChangeCost(c)} G` })),
      { label: "もどる", value: BACK },
    ], { glow: false });
    if (c === BACK) return;

    const to = await choose(p.cmd, `${c.name}（${JOBS[c.job].name}）は 何に なる？`, [
      ...JOB_ORDER.map(j => {
        const after = afterJobChange(c, j);
        const stats = Object.keys(STAT_NAME).filter(k => after[k] !== c[k])
          .map(k => `${STAT_NAME[k]}${after[k] > c[k] ? "+" : ""}${after[k] - c[k]}`).join(" ");
        return { label: JOBS[j].name, value: j, disabled: j === c.job,
                 note: j === c.job ? "いまの 職業" : `${stats || "能力 そのまま"}　MP ${after.maxMp}` };
      }),
      { label: "もどる", value: BACK },
    ]);
    if (to === BACK) continue;

    const cost = jobChangeCost(c);
    if (!(await yesNo(p.cmd, `${cost} G で ${c.name}を ${JOBS[to].name}に 転職させる？ 装備は すべて はずれる。`))) continue;
    state.gold -= cost;
    const from = JOBS[c.job].name;
    Object.assign(c, afterJobChange(c, to));
    c.job = to;
    c.mp = c.maxMp;
    for (const it of c.items) it.eq = false;
    recalc(c);
    renderParty();
    p.log.textContent = `神官「${c.name}よ、${from}の 道を はなれ、${JOBS[to].name}として 歩むが よい」（装備は すべて はずれた）`;
  }
}

/** 転職した あとの 能力値・ボーナス・最大MP（c は 変えない）。
    前の ボーナスは、召喚の ときに 本当に 足した ぶん（c.jobBonus）。古い セーブで ない ときは 職業の ボーナス どおり */
function afterJobChange(c, to) {
  const s = {};
  for (const k of Object.keys(STAT_NAME)) s[k] = c[k];
  for (const [k, v] of Object.entries(c.jobBonus ?? jobBonus(c.job))) s[k] = Math.max(3, s[k] - v);
  const got = {};
  for (const [k, v] of Object.entries(jobBonus(to))) {
    s[k] += v;              // 18 を 超えても 足す（前は 18 で 止めて いて、18 より 上の 能力値が 下がって いた）
    got[k] = v;
  }
  return { ...s, jobBonus: got, maxMp: jobMaxMp({ ...s, level: c.level }, to) };
}

/* ================= お城 ================= */
/** @param note 入った ときの 王の ことば（全滅の 報告から 来た ときなど） */
async function castle(p, note = "") {
  p.setTitle("お城");
  p.log.textContent = note;

  // 藍を 止めた 報告は すんだのに まだ クリアの 画面を 見ていない（報告の あとに 閉じた など）→ ここで エンディング
  if (endingDue()) return startEnding();

  state.flags.metKing = true;                       // 王の 依頼を 聞いた（街の 目的が 次へ 進む）
  let detail = false;                               // 「しょうさい」：灰色の 説明を 出す
  let back = null;                                  // 図鑑から もどった ときの カーソル
  while (true) {
    const reports = availableReports();
    // しょうさいを 開いた ときは 王の セリフを 出さず、説明だけ（白い 文字）
    if (!detail) p.body.innerHTML = kingWords(reports);
    else p.body.innerHTML = `
         <ul class="goal goal-detail">
           <li>塔は 5階建て。最上階の 奥に 藍が いる</li>
           <li>各階の 上り階段の 前には ボスが いる。倒すと 上の階へ 進める</li>
           <li>階段の 部屋には 鍵が かかっている。その階の どこかの 宝箱に 鍵が 入っている</li>
           <li>上の階ほど モンスターが 強い。レベルを 上げ、武器屋で 装備を 整えてから 挑もう</li>
           <li>4人 そろったとき・塔で ボスを 倒したときなどに 王に 報告し、Misskey で 皆に 知らせると 褒美が もらえる（最初は ${nextRewardOf(0)} G）</li>
           <li>1日1回、今日の 冒険を 王に 報告すると 褒美（パーティーの 平均レベル × 100 G）</li>
           <li>藍を 止めて お城に 知らせに 来れば ゲームクリア</li>
         </ul>`;

    const cmd = await choose(p.cmd, "", [
      { label: "王に 報告する", value: "report", disabled: !reports.length,
        note: reports.length ? `報告できる ことが ${reports.length}つ ある`
          : state.party.length < MAX_PARTY && !state.flags.reported?.start ? "4人 そろったら 報告できる" : "今は 報告できる ことが ない" },
      ...(dailyOpen() ? [{ label: "今日の 冒険を 報告する", value: "daily", disabled: dailyDone(),
        note: dailyDone() ? "今日は 報告ずみ（明日 また 報告できる）" : `1日1回　褒美 ${dailyReward()} G` }] : []),
      // モンスター図鑑：はじめて 酒場に 入るまでは 選べない（js/zukan.js）
      { label: "モンスター図鑑", value: "zukan", disabled: !zukanOpen(), note: zukanNote() },
      // 冒険の書：今の 冒険を 文字に して ほかの 機種へ 移す（読むのは タイトルの「冒険の書を読む」。js/book.js）
      { label: "冒険の書", value: "book", note: "ほかの 機種へ 移す" },
      { label: detail ? "しょうさいを とじる" : "しょうさい", value: "detail", note: "塔の ことと 褒美の 説明" },
      { label: "お城を出る", value: BACK },
    ], { focus: back ?? (reports.length ? "report" : dailyOpen() && !dailyDone() ? "daily" : BACK) });
    back = null;
    if (cmd === BACK) return;
    if (cmd === "zukan") { await openZukan(); back = "zukan"; continue; }
    if (cmd === "book") { await writeBookScreen(); back = "book"; continue; }   // もどったら カーソルは 図鑑の ボタンに
    if (cmd === "detail") { detail = !detail; continue; }
    if (cmd === "daily") { await report(p, dailyReport()); continue; }

    const r = reports.length === 1 ? reports[0] : await choose(p.cmd, "何を 報告する？", [
      ...reports.map(r => ({ label: r.title, value: r })),
      { label: "もどる", value: BACK },
    ]);
    if (r === BACK) continue;
    await report(p, r);
  }
}

/**
 * 王の ことば：ゲームの 進み具合で かわる。
 *   パーティーを 集める → 4人 そろった → 1階の ボスへ → 2〜4階の ボスへ → 5階の 藍へ → クリアの あと
 * まだ 王に 報告して いない ボスが いれば「報告せよ」と ひとこと 足す
 */
function kingWords(reports) {
  const done = dailyOpen() && dailyDone()
    ? `<p>王「今日の 報告は もう 聞いたぞ。ゆっくり 休み、明日 また 来るが よい」</p>` : "";
  return progressWords(reports) + done;
}

function progressWords(reports) {
  const f = state.flags, say = t => `<p>王「${t}」</p>`;
  if (f.cleared) return say("英雄たちよ、よく来た。そなたらの おかげで 藍も タイムラインも 平和だ。塔の 探索を 続けるのも よかろう");
  if (!f.reported?.start) {
    if (state.party.length < MAX_PARTY) return say("よくぞ 参った。Misskeyの塔の 5階で 藍が 暴走して ノートを 投げつづけて こまっておる")
      + say(`まずは 酒場で 4人の パーティーを 組んで 参れ。<br>
         戦士・僧侶・盗賊・魔法使いが そろえば 心強いが、だれと 組むかは そなたらの 自由じゃ。<br>
         4人 そろったら、わしに 報告せよ`);
    return say("おお、4人 そろったか！ 頼もしい 顔ぶれじゃ。<br>さっそく わしに 報告し、Misskey で 皆にも 知らせるが よい");
  }
  const n = bossesBeaten(), last = FLOORS.length;
  // 藍を 止めて もどった（この 報告の あとに クリア画面）
  if (f.aiStopped || n >= last) return say("おお……その 顔つき、まさか 塔の てっぺんの 藍を 止めて まいったのか！")
    + say("さあ、わしに 報告せよ。Misskey で 皆に 知らせ、タイムラインに 平和が もどった ことを 伝えるのじゃ");
  const tell = reports.some(r => r.id.startsWith("boss:")) ? say("その 手柄、わしに 報告せよ。Misskey で 皆に 知らせれば 褒美を 取らせよう") : "";
  if (n === 0) return say("準備は よいか。Misskeyの塔へ 向かい、まずは 1階の ボスを 倒して 参れ")
    + say("階段の 部屋には 鍵が かかっておる。鍵は その階の どこかの 宝箱に あるはずじゃ");
  const beat = say(`よくぞ ${n}階の ${FLOORS[n - 1].boss.name}を 倒した！`);
  if (n < last - 1) return beat + tell
    + say(`次は ${n + 1}階の ボスじゃ。上の階ほど 魔物は 手強いぞ。宿屋で 休み、武器屋で 装備を 整えてから 参れ`);
  return beat + tell
    + say(`残るは 最上階の ${last}階のみ。暴走する 藍を 止めてくれ。そなたらだけが たよりじゃ`);
}

/**
 * 王に 報告する：投稿文を 見せ、Misskey の 投稿画面を 別タブで 開く。
 * 投稿画面から もどってきたら（または「報告した」を 押したら）ほうびを 渡す
 */
async function report(p, r) {
  const text = postText(r);
  const server = homeServer();
  const reward = r.reward ?? nextReward();
  p.log.textContent = "";
  p.body.innerHTML = `
    <p>${r.daily ? "王「うむ、今日も 励んでおるな。日々の 働きを Misskey で 皆に 知らせれば、褒美を 取らせよう」"
      : `王「ほう、${esc(r.title)}と 申すか。では、その 話を Misskey で 皆にも 伝えてまいれ」`}</p>
    <pre class="post-preview">${esc(text)}</pre>
    <div class="post-links">
      ${server ? `<a class="post-link" href="${esc(shareUrl(text, server))}" target="_blank" rel="noopener">${esc(server)} で 投稿する</a>` : ""}
      <a class="post-link${server ? " sub" : ""}" href="${esc(shareUrl(text))}" target="_blank" rel="noopener">${server ? "ほかの サーバーで 投稿する" : "Misskey で 投稿する（サーバーを 選ぶ）"}</a>
    </div>
    <p class="muted">別の タブで Misskey の 投稿画面が 開きます。文を 確かめて、ご自身で 投稿してください（直してもOK）。<br>
    もどってくると ほうび ${reward} G が もらえます。</p>`;

  // 投稿画面を 開いて、この画面に もどってきたら 自動で「報告した」を 押す
  let opened = false;
  const onBack = () => {
    if (!opened || document.visibilityState !== "visible") return;
    [...p.cmd.querySelectorAll("button")].find(b => b.textContent.includes("報告してきた"))?.click();
  };
  p.body.querySelectorAll(".post-link").forEach(a => a.addEventListener("click", () => {
    opened = true;
    p.log.textContent = "Misskey の 投稿画面を 開いた。投稿したら この画面に もどってこよう。";
  }));
  document.addEventListener("visibilitychange", onBack);
  addEventListener("focus", onBack);
  const done = await choose(p.cmd, "", [
    { label: "報告してきた", value: true, note: `ほうび ${reward} G` },
    { label: "やめる", value: BACK },
  ]);
  document.removeEventListener("visibilitychange", onBack);
  removeEventListener("focus", onBack);
  if (done !== true) { p.log.textContent = ""; return; }

  state.gold += reward;
  if (r.daily) {
    markDaily();
    p.log.textContent = `王「よくぞ 知らせた。日々の 働きに 褒美 ${reward} G を 取らせよう。また 明日も 顔を 見せるが よい」`;
  } else {
    state.flags.reported ??= {};
    state.flags.reported[r.id] = true;
    p.log.textContent = `王「よくぞ 知らせてくれた！ 褒美として ${reward} G を 取らせよう」`;
  }
  renderParty();
  if (endingDue()) startEnding();      // 藍を 止めた 報告（boss:b5f）を した → クリア画面と スタッフロール
}

/* ================= ゲームクリア ================= */
const ENDING_REWARD = 1000;
/** 藍を 止めて、その 報告（Misskey への 投稿）も すんだのに まだ クリアして いない */
const endingDue = () => state.flags.aiStopped && state.flags.reported?.["boss:b5f"] && !state.flags.cleared;
/** クリアの 記録と 褒美 → セーブ → エンディング（もどって こない：タイトルに もどる） */
function startEnding() {
  state.flags.cleared = true;
  state.gold += ENDING_REWARD;
  renderParty();
  save();
  runEnding({ reward: ENDING_REWARD });
  return new Promise(() => {});        // 町の 画面は ここで 止めておく
}
