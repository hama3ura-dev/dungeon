// 戦闘シーン
// ダンジョンの絵の上に #battle-layer を重ねて表示し、終わったら消してダンジョンに戻る。
// 計算式は rules.js、モンスターは monsters/、呪文は spells/、アイテムは items/ にある。

import { state, alive, frontRow, sendFallenBack } from "./state.js";
import { RULES, expNeeded, battleStr, elementRate, ELEMENTS } from "./rules.js";
import { MONSTERS } from "./monsters/index.js";
import { spellsFor } from "./spells/index.js";
import { ITEMS } from "./items/index.js";
import { itemName, isTool, isBattleUsable, isEquipment, removeItem, giveItem, hasRanged } from "./inventory.js";
import { rand, chance, pick, pickWeighted } from "./util.js";
import { choose, BACK, renderParty, waitOrSkip } from "./ui.js";
import { setMonsterArt } from "./monsterart.js";
import { CHEST_IMG } from "./chestart.js";
import { playSe, playBgm } from "./bgm.js";

const layer = document.getElementById("battle-layer");
let ui = {};
let groups = [];          // [{ def, members: [モンスター, ...] }]

/**
 * 戦闘を開始する。
 * @param encounter [{ id: "slime", count: 3 }, ...]
 * @param opts.intro    最初に出すメッセージ（ボス戦など）
 * @param opts.treasure { rate: 0.35, table: [{ id, weight }, ...], item: 0.5, gold: [最小, 最大] } 勝ったときの宝箱
 *                       （item の 確率で 表の 品、のこりは ゴールド）
 * @param opts.noFlee   true なら逃げられない
 * @param opts.room     true なら 玄室の 戦闘（モンスターが みんな にげても 宝箱は 残る）
 * @param opts.intro が ある 戦闘（ボス・宝箱の 番人）では、モンスターは にげない
 * @returns "win" | "fled" | "lost"（モンスターが みんな にげた ときも "win"。経験値・ゴールドは 倒した 分だけ。
 *          宝箱は 玄室（opts.room）なら 残る、通路では なし）
 */
export async function startBattle(encounter, opts = {}) {
  chestShown = false;
  enemiesMayFlee = !opts.intro;          // ボス戦・宝箱の 番人では モンスターは にげない
  groups = encounter.map(e => ({
    def: MONSTERS[e.id],
    members: Array.from({ length: e.count }, () => makeMonster(MONSTERS[e.id])),
  }));
  for (const g of groups) zukanEntry(g.def.id).seen = true;   // 図鑑：出会った（にげても 残る）

  layer.innerHTML = `
    <div class="b-enemies"></div>
    <div class="b-bottom">
      <div class="window b-log" aria-live="polite"></div>
      <div class="window cmd"></div>
    </div>`;
  ui = {
    enemies: layer.querySelector(".b-enemies"),
    log: layer.querySelector(".b-log"),
    cmd: layer.querySelector(".cmd"),
  };
  softScroll(ui.cmd);
  ui.enemies.addEventListener("click", e => {
    const fig = e.target.closest("figure.pickable");
    if (fig && groupPick) groupPick(Number(fig.dataset.gid));
  });
  layer.hidden = false;
  refresh();

  if (opts.intro) await log(opts.intro, 900);
  const names = groups.map(g => `${g.def.name}×${g.members.length}`).join("、");
  await log(`${names} が あらわれた！`, 800);

  let surprise = opts.intro ? null : RULES.surprise(state.party.filter(alive), allEnemies());
  const lookout = surprise === "enemy" && state.party.find(c => alive(c) && c.noAmbush);   // けいかいのおまもり
  if (lookout) { surprise = null; await log(`${lookout.name}の おまもりが けはいを つげた！`, 700); }
  if (surprise === "party") await log("モンスターは まだ こちらに きづいていない！", 700);
  if (surprise === "enemy") await log("ふいを つかれた！", 700);

  let fleeFails = 0;                     // この 戦闘で 逃げるのに 失敗した 回数（失敗する たびに 逃げやすく なる）
  for (let round = 1; ; round++) {
    /* --- 1. 味方のコマンド入力 --- */
    let plan = (round === 1 && surprise === "enemy") ? [] : await commandPhase(opts);
    refresh();

    /* --- 2. 逃走 --- */
    if (plan[0]?.type === "flee") {
      await log(`${plan[0].actor.name}たちは にげだした…`, 500);
      const party = state.party.filter(alive);
      const thief = party.find(c => c.job === "thief" && !c.status.sleep);
      if (thief) await log(`${thief.name}が にげみちを さがしている。`, 450);
      if (chance(RULES.fleeChance(party, allEnemies().filter(alive), fleeFails))) {
        playSe("flee");
        groups = [];                                   // にげきったら モンスターの 絵を 消す（finish の refresh でも 描かない）
        refresh();
        await log("うまく にげきった！", 700);
        return finish("fled", opts);
      }
      fleeFails++;
      await log("しかし まわりこまれてしまった！", 600);
      plan = [];
    }

    /* --- 3. 敵の行動を決める --- */
    //    弱った・相手が ずっと 強い モンスターは、その ターン にげようと する ことが ある（wantsToFlee）
    const enemyPlan = (round === 1 && surprise === "party") ? [] :
      allEnemies().filter(m => alive(m) && !m.status.sleep)
        .map(m => ({ type: wantsToFlee(m) ? "escape" : "fight", actor: m }));

    /* --- 4. 素早さ順に並べて実行 --- */
    for (const p of plan) if (p.type === "defend") p.actor.defending = true;
    const order = [...plan, ...enemyPlan]
      .map(p => ({ p, ini: RULES.initiative(p.actor) }))
      .sort((a, b) => b.ini - a.ini)
      .map(x => x.p);

    for (const action of order) {
      await run(action);
      const result = check();
      if (result) return finish(result, opts);
    }

    /* --- 5. ターンの終わり（眠り・毒） --- */
    await endOfRound();
    const result = check();
    if (result) return finish(result, opts);
  }
}

/* ================= モンスター ================= */
function makeMonster(def) {
  const hp = rand(def.hp[0], def.hp[1]);
  return {
    id: def.id, name: def.name, isEnemy: true, def: def.def, level: def.level,
    weak: def.weak ?? [], resist: def.resist ?? [],          // 属性の 弱点・効きにくい 属性（js/rules.js の ELEMENTS）
    hp, maxHp: hp,
    str: def.str ?? 10, agi: def.agi, luk: def.luk ?? 5, int: def.int ?? 8, pie: def.pie ?? 8,
    weapon: { min: def.atk[0], max: def.atk[1] },
    attacks: def.attacks ?? 1, hitBonus: def.hitBonus ?? 0,
    poison: def.poison ?? 0, drain: def.drain ?? 0, sleepResist: def.sleepResist ?? 0, poisonResist: def.poisonResist ?? 0,
    silenceResist: def.silenceResist ?? 0,
    spell: def.spell ?? null,
    spells: def.spells ?? null, castChance: def.castChance ?? 50,   // 呪文（いくつも 持てる。MPを 使う）
    mp: def.mp ?? 0, maxMp: def.mp ?? 0,
    exp: def.exp, gold: rand(def.gold[0], def.gold[1]),
    flee: def.flee ?? 25,                                    // にげる 確率（%。0 なら にげない）
    status: {},
  };
}
const allEnemies = () => groups.flatMap(g => g.members);

/* ---------- モンスターが にげる ----------
   条件（どちらか）：HPが 最大の 1/4 以下 ／ パーティーの 平均レベルが モンスターの レベル + FLEE_LEVEL_GAP 以上。
   条件に あう ターンに、モンスターの flee%（省略で 25%）で にげる。flee: 0 の モンスターは にげない。
   にげた モンスターは 戦闘から いなくなり、その 経験値・ゴールドは もらえない */
let enemiesMayFlee = true;
const FLEE_LEVEL_GAP = 5;
function wantsToFlee(m) {
  if (!enemiesMayFlee || !m.flee) return false;
  const party = state.party.filter(alive);
  const avg = party.reduce((s, c) => s + c.level, 0) / Math.max(1, party.length);
  const weak = m.hp <= m.maxHp / 4;
  const outmatched = avg >= m.level + FLEE_LEVEL_GAP;
  return (weak || outmatched) && chance(m.flee);
}
const groupOf = m => groups.find(g => g.members.includes(m));
const aliveGroups = () => groups.filter(g => g.members.some(alive));
let groupPick = null;   // 敵を 選んでいる あいだ：モンスターの 絵を タップしたときの 処理（chooseGroup）

/* ================= 表示 ================= */
let chestShown = false;    // 宝箱の 絵を 出している あいだは 敵の 絵を 描きなおさない

/** 敵の 場所に 宝箱の 絵を 出す（"closed" / "open"）。null で 消す */
function showChest(kind) {
  chestShown = !!kind;
  if (!kind) { ui.enemies.innerHTML = ""; return; }
  ui.enemies.innerHTML = `<figure class="b-chest ${kind}"><img src="${CHEST_IMG[kind]}" alt="たからばこ"></figure>`;
}

function refresh(activeIdx = -1) {
  renderParty(undefined, state.party, activeIdx);
  if (chestShown) return;
  ui.enemies.innerHTML = "";
  for (const g of groups) {
    const living = g.members.filter(alive);
    if (!living.length) continue;
    const fig = document.createElement("figure");
    fig.dataset.gid = groups.indexOf(g);
    const sleeping = living.filter(m => m.status.sleep).length;
    const poisoned = living.filter(m => m.status.poison).length;
    const silenced = living.filter(m => m.status.silence).length;
    const marks = [sleeping ? `${sleeping}匹ねむり` : "", poisoned ? `${poisoned}匹どく` : "", silenced ? `${silenced}匹ちんもく` : ""].filter(Boolean).join("・");
    fig.innerHTML = `<img alt="">
      <figcaption>${g.def.name} ×${living.length}${marks ? `<small>（${marks}）</small>` : ""}</figcaption>`;
    const img = fig.querySelector("img");
    setMonsterArt(img, g.def);                                       // img/monster/{id}.webp が あれば それ
    if (g.def.size) img.style.setProperty("--size", g.def.size);   // ボスなどを大きく
    ui.enemies.append(fig);
  }
  markPickable();
}

/**
 * コマンド欄を ブラウザの スクロール（overflow: auto）を 使わずに 動かす。
 * Windows の Chrome で、この 欄が スクロールできると 画面の 上に 真っ黒な 箱が 出る ため（css の #battle-layer .cmd）。
 *   ホイール：上下に 動く ／ 指：なぞって 動く（なぞった ときは ボタンを 押さない）／ 矢印キー：ui.js の choose が scrollIntoView で 動かす
 *   右の 細い 棒：どこまで 見ているか。棒の 上・下を 押すと 1画面ぶん 動く
 */
function softScroll(box) {
  const bar = document.createElement("div");
  bar.className = "cmd-bar";
  bar.hidden = true;
  const thumb = document.createElement("i");
  bar.append(thumb);
  box.after(bar);
  const maxTop = () => box.scrollHeight - box.clientHeight;
  const update = () => {
    const max = maxTop();
    bar.hidden = max <= 1;
    if (bar.hidden) return;
    const h = box.offsetHeight - 16;
    bar.style.top = `${box.offsetTop + 8}px`;
    bar.style.height = `${h}px`;
    const th = Math.max(24, h * box.clientHeight / box.scrollHeight);
    thumb.style.height = `${th}px`;
    thumb.style.top = `${(h - th) * Math.min(1, box.scrollTop / max)}px`;
  };
  box.addEventListener("scroll", update);
  new MutationObserver(update).observe(box, { childList: true });
  new ResizeObserver(update).observe(box);
  box.addEventListener("wheel", e => {
    if (maxTop() <= 0) return;
    e.preventDefault();
    box.scrollTop += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? box.clientHeight : 1);
  }, { passive: false });
  let startY = null, startTop = 0, dragged = false;
  box.addEventListener("touchstart", e => { startY = e.touches[0].clientY; startTop = box.scrollTop; dragged = false; }, { passive: true });
  box.addEventListener("touchmove", e => {
    if (startY === null) return;
    const d = startY - e.touches[0].clientY;
    if (Math.abs(d) > 8) dragged = true;
    if (dragged) { e.preventDefault(); box.scrollTop = startTop + d; }
  }, { passive: false });
  box.addEventListener("touchend", () => { startY = null; });
  box.addEventListener("click", e => {          // なぞって 動かした あとの タップは ボタンを 押さない
    if (!dragged) return;
    dragged = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  bar.addEventListener("click", e => {
    const r = thumb.getBoundingClientRect();
    if (e.clientY < r.top) box.scrollTop -= box.clientHeight * 0.8;
    else if (e.clientY > r.bottom) box.scrollTop += box.clientHeight * 0.8;
  });
  update();
}

function flash(target) {
  if (!target.isEnemy) {
    const partyEl = document.getElementById("party");
    partyEl.classList.remove("shake");
    void partyEl.offsetWidth;
    partyEl.classList.add("shake");
    return;
  }
  const fig = ui.enemies.querySelector(`figure[data-gid="${groups.indexOf(groupOf(target))}"]`);
  if (!fig) return;
  fig.classList.remove("hit");
  void fig.offsetWidth;
  fig.classList.add("hit");
}

/** 戦闘の メッセージを 1行 足す。text は 文字か、[文字, { hit: 数 }, 文字 …] の 配列（hit は 赤の 太字） */
async function log(text, ms = 520) {
  const line = document.createElement("div");
  for (const part of [text].flat()) {
    if (typeof part === "string") { line.append(part); continue; }
    const s = document.createElement("b");
    s.className = "hit";
    s.textContent = part.hit;
    line.append(s);
  }
  ui.log.append(line);
  while (ui.log.children.length > 5) ui.log.firstChild.remove();
  await waitOrSkip(ms);
}

/* ================= コマンド入力 ================= */
async function commandPhase(opts) {
  const actors = state.party.filter(c => alive(c) && !c.status.sleep);
  const plan = [];
  let i = 0;
  while (i < actors.length) {
    const c = actors[i];
    refresh(state.party.indexOf(c));
    const isFront = frontRow(state.party).includes(c);
    const canFight = isFront || hasRanged(c);          // 飛び道具なら 後列からも 届く
    const spells = spellsFor(c).filter(s => s.mp <= c.mp);
    const tools = c.items.filter(it => isBattleUsable(it) && !ITEMS[it.id].campOnly);   // 道具 ＋ 装備中の いかずちのつえ など（きかんのまきものは のぞく）

    // 2列に 左から 順に ならぶ：左の 列に たたかう・ぼうぎょ・にげる、右の 列に じゅもん・どうぐ・（1人目は AUTO ／ 2人目からは もどる）
    const options = [
      { label: "たたかう", value: "fight", disabled: !canFight,
        note: canFight ? (isFront ? "" : "飛び道具で") : "後列からは 届かない" },
      { label: "じゅもん", value: "spell", disabled: !spells.length },
      { label: "ぼうぎょ", value: "defend", note: "ダメージ 半分" },
      { label: "どうぐ",   value: "item",  disabled: !tools.length },
      { label: "にげる",   value: "flee", disabled: !!opts.noFlee, note: opts.noFlee ? "にげられない！" : "" },
    ];
    if (i > 0) options.push({ label: "もどる", value: BACK });
    else options.push({ label: "AUTO", value: "auto", cls: "auto", note: "この ターンは みんな こうげき" });

    // はじめの カーソル：たたかう。届かない（後列）ときは ぼうぎょ（Enter を 押して いくだけで 1ターン すすむ ように）
    const cmd = await choose(ui.cmd, `${c.name}は どうする？`, options, { focus: canFight ? "fight" : "defend" });

    if (cmd === BACK) { i--; plan.pop(); continue; }
    if (cmd === "auto") return autoPlan(actors);
    if (cmd === "flee") return [{ type: "flee", actor: c }];
    if (cmd === "defend") { plan.push({ type: "defend", actor: c }); i++; continue; }

    if (cmd === "fight") {
      const gs = aliveGroups();      // 敵が 1グループだけなら 選ばずに 決める
      const g = gs.length === 1 ? gs[0] : await chooseGroup("どれを こうげきする？");
      if (g === BACK) continue;
      plan.push({ type: "fight", actor: c, group: g });
      i++;
      continue;
    }

    if (cmd === "spell") {
      const spell = await choose(ui.cmd, `${c.name}の じゅもん（MP ${c.mp}）`, [
        ...spells.map(s => ({ label: s.name, value: s, note: `MP${s.mp}　${s.short ?? s.desc}` })),   // ボタンには 短い 説明（js/spells/）
        { label: "もどる", value: BACK },
      ]);
      if (spell === BACK) continue;
      const target = await chooseSpellTarget(spell);
      if (target === BACK) continue;
      plan.push({ type: "spell", actor: c, spell, target });
      i++;
      continue;
    }

    if (cmd === "item") {
      const item = await choose(ui.cmd, `${c.name}の どうぐ`, [
        ...tools.map(it => {
          const bu = !isTool(it) && ITEMS[it.id].battleUse;
          return { label: itemName(it), value: it, note: bu ? `${bu.name}：${bu.desc}` : ITEMS[it.id].desc };
        }),
        { label: "もどる", value: BACK },
      ]);
      if (item === BACK) continue;
      const target = isTool(item) ? await chooseAlly() : null;    // 装備の 力は 敵全体など（選ばない）
      if (target === BACK) continue;
      plan.push({ type: "item", actor: c, item, target });
      i++;
    }
  }
  return plan;
}

/**
 * AUTO：この ターンだけ、みんなの 行動を まとめて 決める（次の ターンは また 1人目の メニューから 選べる）。
 * 攻撃が 届く 人（前列・飛び道具）は いちばん 左の グループを たたかう、届かない 人は ぼうぎょ。呪文・道具は 使わない
 */
function autoPlan(actors) {
  const left = aliveGroups()[0];
  return actors.map(c => (frontRow(state.party).includes(c) || hasRanged(c)) && left
    ? { type: "fight", actor: c, group: left }
    : { type: "defend", actor: c });
}

/**
 * 敵の グループを 選ぶ。ボタンでも、モンスターの 絵を タップしても 選べる
 * （絵を タップすると 同じ グループの ボタンを 押したのと 同じ）
 */
async function chooseGroup(title) {
  const gs = aliveGroups();
  const pr = choose(ui.cmd, title, [
    ...gs.map(g => ({ label: `${g.def.name} ×${g.members.filter(alive).length}`, value: g, note: knownElements(g.def.id) })),
    { label: "もどる", value: BACK },
  ]);
  const buttons = [...ui.cmd.querySelectorAll("button")];   // gs と 同じ 順に ならんでいる
  groupPick = gid => buttons[gs.indexOf(groups[gid])]?.click();
  markPickable();
  try { return await pr; }
  finally { groupPick = null; markPickable(); }
}

/** 選べる モンスターの 絵を 光らせる（groupPick が あるあいだ） */
function markPickable() {
  for (const fig of ui.enemies.querySelectorAll("figure")) fig.classList.toggle("pickable", !!groupPick);
}

function chooseAlly(title = "だれに つかう？") {
  return choose(ui.cmd, title, [
    ...state.party.filter(alive).map(c => ({
      label: c.name, value: c, char: c, note: `HP ${c.hp}/${c.maxHp}${c.status.poison ? "　どく" : ""}` })),
    { label: "もどる", value: BACK },
  ]);
}

function chooseSpellTarget(spell) {
  switch (spell.target) {
    case "enemyOne":
    case "enemyGroup": {
      const gs = aliveGroups();      // 敵が 1グループだけなら 選ばずに 決める
      return gs.length === 1 ? gs[0] : chooseGroup("どれに となえる？");
    }
    case "ally": return chooseAlly("だれに となえる？");
    default: return "all";            // enemyAll / allyAll
  }
}

/* ================= 行動の実行 ================= */
async function run(a) {
  const c = a.actor;
  if (!alive(c)) return;
  if (c.status.sleep) { await log(`${c.name}は ねむっている…`, 380); return; }

  if (a.type === "defend") {
    await log(`${c.name}は みを まもっている。`, 380);
    return;
  }

  if (a.type === "escape") {                         // モンスターが にげる：グループから はずす
    const g = groupOf(c);
    g.members.splice(g.members.indexOf(c), 1);
    refresh();
    playSe("enemyflee");
    await log(`${c.name}は にげだした！`, 500);
    return;
  }

  if (a.type === "fight") {
    if (c.isEnemy) {
      // 呪文 → 特技 → 打撃 の 順に ためす
      if (c.spells && !c.status.silence && chance(c.castChance)) {   // ちんもく中は 呪文を 唱えない
        const s = chooseEnemyCast(c);
        if (s) { await enemyCast(c, s); return; }
      }
      if (c.spell && chance(c.spell.chance)) { await enemySpell(c); return; }
      const targets = frontRow(state.party);       // 敵の打撃は前列にしか届かない
      if (targets.length) await attack(c, pick(targets));
    } else {
      const g = a.group.members.some(alive) ? a.group : aliveGroups()[0];
      if (g) await attack(c, pick(g.members.filter(alive)));
    }
    return;
  }

  if (a.type === "spell") {
    const s = a.spell;
    if (c.mp < s.mp) { await log(`${c.name}は MPが たりない！`); return; }
    c.mp -= s.mp;
    refresh();
    playSe("spell");
    await log(`${c.name}は ${s.name}を となえた！`);
    const targets = spellTargets(s, a.target);
    if (!targets.length) { await log("しかし あいてが いなかった。"); return; }
    await s.effect(battleCtx, c, targets);
    return;
  }

  if (a.type === "item") {
    if (!c.items.includes(a.item)) { await log(`${c.name}は もう それを もっていない。`); return; }
    const name = itemName(a.item);
    const bu = !isTool(a.item) && ITEMS[a.item.id].battleUse;
    if (bu) {                                           // 装備の 力：MPを 使わず、なくならない
      if (!a.item.eq) { await log(`${c.name}は もう それを そうびしていない。`); return; }
      playSe("spell");
      await log(`${c.name}は ${name}を ふりかざした！ ${bu.name}！`);
      await bu.use(battleCtx, c);
      return;
    }
    removeItem(c, a.item);
    await log(`${c.name}は ${name}を つかった！`);
    await ITEMS[a.item.id].use(battleCtx, c, a.target);
  }
}

function spellTargets(spell, target) {
  switch (spell.target) {
    case "enemyOne": {
      const g = target.members.some(alive) ? target : aliveGroups()[0];
      return g ? [pick(g.members.filter(alive))] : [];
    }
    case "enemyGroup": {
      const g = target.members.some(alive) ? target : aliveGroups()[0];
      return g ? g.members.filter(alive) : [];
    }
    case "enemyAll": return allEnemies().filter(alive);
    case "ally":     return alive(target) ? [target] : [];
    case "allyAll":  return state.party.filter(alive);
    default: return [];
  }
}

async function attack(att, tgt) {
  // 吸血（モンスターの drain%）：その 攻撃で 与えた ダメージの ぶん、自分の HPが 回復する
  const drain = att.isEnemy && att.drain && chance(att.drain);
  await log(drain ? `${att.name}は ${tgt.name}に かみついた！` : `${att.name}の こうげき！`, 380);
  const times = RULES.attacks(att);
  for (let n = 0; n < times && alive(tgt); n++) {
    if (!chance(RULES.hitChance(att, tgt))) {
      await log(`${tgt.name}は ひらりと かわした。`);
      continue;
    }
    let dmg = RULES.damage(att, tgt);
    if (chance(RULES.critChance(att))) {
      dmg *= 2;
      await log("かいしんの いちげき！", 400);
    }
    if (tgt.defending) dmg = Math.max(1, Math.floor(dmg / 2));
    const before = tgt.hp;
    await hurt(tgt, dmg, att.isEnemy ? null : att.weapon.element);   // 属性の ある 武器（ほのおのつるぎ など）
    if (drain) {                                      // 実際に 減った ぶん（HPより 多くは すえない）だけ 回復
      const got = Math.min(before - tgt.hp, att.maxHp - att.hp);
      if (got > 0) { att.hp += got; playSe("heal"); await log(`${att.name}は ちを すって HPが ${got} かいふくした！`); }
    }
    if (att.poison && alive(tgt) && chance(att.poison)) {
      if (guarded(tgt, "poison")) { await guardLog(tgt); continue; }
      tgt.status.poison = true;
      refresh();
      await log(`${tgt.name}は どくに おかされた！`);
    }
  }
}

/** モンスターの特技（ブレスや呪文）。防御力は無視、「ぼうぎょ」中は半分。前列・後列どちらにも届く */
async function enemySpell(c) {
  const s = c.spell;
  playSe(s.se ?? (s.name.endsWith("いき") ? "breath" : "spell"));   // 「〜いき」の 特技は ブレスの 音。se で 音を 決める ことも できる
  await log(`${c.name}は ${s.name}を はなった！`, 500);
  const living = state.party.filter(alive);
  const targets = s.target === "all" ? living : [pick(living)];
  const before = targets.reduce((n, t) => n + t.hp, 0);
  await hitParty(s, targets);
  if (s.drain && alive(c)) {                         // 吸い取る 特技（ファントムの いのちをすう）：実際に 減った ぶんだけ 回復
    const got = Math.min(before - targets.reduce((n, t) => n + Math.max(0, t.hp), 0), c.maxHp - c.hp);
    if (got > 0) { c.hp += got; refresh(); playSe("heal"); await log(`${c.name}は いのちを すって HPが ${got} かいふくした！`); }
  }
}

/** 特技・呪文の 効き目を 味方に（ダメージ・眠り・毒） */
async function hitParty(s, targets) {
  for (const t of targets) {
    if (!alive(t)) continue;
    if (s.dmg) {
      let dmg = rand(s.dmg[0], s.dmg[1]);
      if (t.defending) dmg = Math.max(1, Math.floor(dmg / 2));
      await hurt(t, dmg);
    }
    if (s.status && alive(t) && chance(s.statusChance ?? 100)) {
      if (guarded(t, s.status)) { await guardLog(t); continue; }
      if (s.status === "sleep" && chance(t.level * 3)) { await log(`${t.name}は たえた！`, 380); continue; }
      t.status[s.status] = true;
      refresh();
      await log(s.status === "sleep" ? `${t.name}は ねむってしまった！` : `${t.name}は どくに おかされた！`);
    }
  }
}

/* ---------- モンスターの 呪文（spells） ----------
   モンスターの データに spells: [{ name, mp, target, dmg | status | heal | buffDef, weight }] と mp・castChance を 書く。
   castChance% の ターンに、MPが 足りて 役に 立つ 呪文から 1つ 選んで 唱える（どれも ダメなら 特技か 打撃）
     target："one" 味方1人 / "all" 味方全員 / "ally" 一番 弱った 仲間の モンスター / "allyAll" モンスター全員 / "self" 自分
   ダメージは 防御力を 無視（「ぼうぎょ」中は 半分）。眠りは 味方の レベル×3% で たえる */
const enemyAllies = () => allEnemies().filter(alive);
function castUseful(c, s) {
  const party = state.party.filter(alive);
  if (s.heal) {
    const pool = s.target === "self" ? [c] : enemyAllies();
    return pool.some(m => m.hp < m.maxHp * 0.6);                 // 弱った 仲間が いるときだけ 回復
  }
  if (s.buffDef) return enemyAllies().some(m => !m.defBonus);     // 重ねがけ しない
  if (s.status && !s.dmg) return party.some(t => !t.status[s.status]);
  return party.length > 0;
}
function chooseEnemyCast(c) {
  const ok = c.spells.filter(s => (s.mp ?? 0) <= c.mp && castUseful(c, s));
  return ok.length ? pickWeighted(ok) : null;
}
async function enemyCast(c, s) {
  c.mp -= s.mp ?? 0;
  playSe("spell");
  await log(`${c.name}は ${s.name}を となえた！`, 500);
  if (s.target === "one" || s.target === "all") {
    const living = state.party.filter(alive);
    return hitParty(s, s.target === "all" ? living : [pick(living)]);
  }
  const allies = enemyAllies();
  const targets = s.target === "self" ? [c]
    : s.target === "ally" ? [allies.reduce((a, m) => (m.hp / m.maxHp < a.hp / a.maxHp ? m : a))]
    : allies;
  for (const t of targets) {
    if (s.heal) await battleCtx.heal(t, rand(s.heal[0], s.heal[1]));
    if (s.buffDef) await battleCtx.buffDef(t, s.buffDef);
  }
}

/** 戦った モンスターの 属性の 効き方を 覚える（state.flags.elements["slime"] = { weak: ["thunder"], resist: [] }）。
    敵を 選ぶ ボタンに「弱点：雷」と 出る。セーブに 残る */
function learnElement(tgt, element, kind) {
  if (!tgt.isEnemy || !tgt.id) return;
  state.flags.elements ??= {};
  const k = (state.flags.elements[tgt.id] ??= { weak: [], resist: [] });
  if (!k[kind].includes(element)) k[kind].push(element);
}
function knownElements(id) {
  const k = state.flags.elements?.[id];
  if (!k) return "";
  const names = list => list.map(e => ELEMENTS[e]).join("・");
  return [k.weak.length ? `弱点：${names(k.weak)}` : "", k.resist.length ? `効きにくい：${names(k.resist)}` : ""].filter(Boolean).join("　");
}

/** 図鑑の 記録（state.flags.zukan["slime"] = { seen: true, kills: 3 }）。キーは モンスターの id なので、
    名前を 変えても 記録は 残る。パーティーに 関係なく ゲーム全体で 1つ。セーブに 残る（js/zukan.js が 画面に 出す） */
function zukanEntry(id) {
  state.flags.zukan ??= {};
  return (state.flags.zukan[id] ??= { seen: true, kills: 0 });
}

/** ダメージを 与える。element（"fire" など）が あれば 弱点 ×1.5・効きにくい ×0.5（js/rules.js の ELEMENT_RATE） */
async function hurt(tgt, n, element = null) {
  const rate = elementRate(tgt, element);
  if (rate !== 100) {
    n = Math.max(1, Math.floor(n * rate / 100));
    learnElement(tgt, element, rate > 100 ? "weak" : "resist");
    await log(rate > 100 ? "よく きいた！" : "あまり きかない…", 300);
  }
  const wasAlive = tgt.hp > 0;
  tgt.hp = Math.max(0, tgt.hp - n);
  if (tgt.isEnemy && wasAlive && tgt.hp === 0 && tgt.id) zukanEntry(tgt.id).kills++;   // 図鑑：倒した
  playSe(tgt.isEnemy ? "attack" : "damage");          // 敵に 当てた「ガッ」／ 味方が 受けた「ドスッ」
  flash(tgt);
  refresh();
  // 仲間が 受けた ダメージは 数字を 赤の 太字に（敵へは ふつうの 文字）
  await log(tgt.isEnemy ? `${tgt.name}に ${n} のダメージ！` : [`${tgt.name}に `, { hit: n }, " のダメージ！"]);
  if (tgt.hp === 0) {
    tgt.status = {};
    tgt.defending = false;
    if (!tgt.isEnemy) sendFallenBack();               // 倒れた 仲間は うしろへ（後列の 人が 前列に 出る）
    refresh();
    await log(tgt.isEnemy ? `${tgt.name}を たおした！` : `${tgt.name}は たおれた…`, 600);
  } else if (tgt.status.sleep && chance(50)) {
    tgt.status.sleep = false;
    refresh();
    await log(`${tgt.name}は めを さました！`);
  }
}

/* 呪文・道具から使う道具（spells/*.js と items/index.js の effect / use に渡される） */
const battleCtx = {
  log: text => log(text),
  enemies: () => allEnemies().filter(alive),           // 生きている 敵 全員（いかずちのつえ など）
  damage: (t, n, element) => hurt(t, Math.max(1, n), element),   // element："fire" "ice" "thunder" "holy"（なしなら 属性なし）
  async heal(t, n) {
    if (!alive(t)) { await log(`${t.name}には ききめがない…`); return; }
    const before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp + n);
    if (t.hp > before) playSe("heal");
    refresh();
    await log(`${t.name}の HPが ${t.hp - before} かいふくした。`);
  },
  async inflict(t, status, pct) {
    if (guarded(t, status)) { await guardLog(t); return; }
    if (chance(pct)) {
      t.status[status] = true;
      refresh();
      await log(STATUS_MSG[status] ? STATUS_MSG[status](t) : `${t.name}は どくに おかされた！`);
    } else {
      await log(`${t.name}には きかなかった。`);
    }
  },
  async cure(t, status) {
    if (!alive(t) || !t.status[status]) { await log(`${t.name}には ききめがなかった。`); return; }
    delete t.status[status];
    refresh();
    playSe("heal");                                   // どく・ねむりが なおったら 回復の 音
    await log(status === "sleep" ? `${t.name}は めを さました。` : `${t.name}の どくが きえた。`);
  },
  async buffDef(t, n) {
    t.defBonus = (t.defBonus ?? 0) + n;
    await log(`${t.name}の ぼうぎょりょくが ${n} あがった。`, 380);
  },
  // 力を rate%に する（戦闘の 間だけ）。重ねがけは できない：
  //   かかって いる ものと 同じか 弱い 呪文は 効かない。強い 呪文は 置きかわる（1.5倍 → 1.8倍。掛け算は しない）
  async buffStr(t, rate) {
    if (!alive(t)) { await log(`${t.name}には ききめがない…`); return; }
    if ((t.strRate ?? 0) >= rate) { await log(`${t.name}の ちからは これいじょう あがらない。`); return; }
    t.strRate = rate;
    await log(`${t.name}の ちからが ${t.str} から ${battleStr(t)} に あがった！`, 380);
  },
};

/** 装飾品で ふせぐ 状態か（どくよけのおまもり・めざめのすず など。味方だけ） */
const guarded = (t, status) => !t.isEnemy && (t.guard ?? []).includes(status);
const guardLog = t => log(`${t.name}は そうしょくひんの ちからで ふせいだ！`, 450);

const STATUS_MSG = {
  sleep: t => `${t.name}は ねむってしまった！`,
  poison: t => `${t.name}は どくに おかされた！`,
  silence: t => `${t.name}は じゅもんを ふうじられた！`,
};

/* ================= ターンの終わり ================= */
async function endOfRound() {
  for (const c of [...state.party, ...allEnemies()]) {
    if (alive(c) && c.status.sleep && chance(RULES.wakeChance)) {
      c.status.sleep = false;
      refresh();
      await log(`${c.name}は めを さました。`, 380);
    }
  }
  // 毒：味方も 敵も ターンの 終わりに ダメージ（js/rules.js の poisonDamage）。敵は 毒で 倒れる こともある
  for (const c of [...state.party, ...allEnemies()]) {
    if (alive(c) && c.status.poison) {
      await log(`${c.name}は どくで くるしんでいる。`, 380);
      await hurt(c, RULES.poisonDamage(c));
    }
  }
  for (const c of state.party) c.defending = false;
  refresh();
}

function check() {
  if (!state.party.some(alive)) return "lost";
  if (!allEnemies().some(alive)) return allEnemies().length ? "win" : "gone";   // gone：1匹も 倒さずに みんな にげた
  return null;
}

/* ================= 戦闘の終了 ================= */
async function finish(result, opts) {
  // 「ぼうぎょ」は ターンの 終わりに 消すが、ターンの とちゅうで 敵が 全滅すると 残る。
  // 勝ったあとの 宝箱の 画面に「ぼうぎょ」が 出ないよう、ここで 先に 消す
  for (const c of state.party) c.defending = false;
  refresh();
  if (result === "gone") {                           // 1匹も 倒さずに みんな にげた：経験値・ゴールドは なし
    await log("モンスターは みんな にげていった。", 800);
    result = "win";                                  // 街・塔の 側では 勝ちと 同じ（玄室も 片づいた ことに なる）
    if (opts.room) {                                 // 玄室：宝箱だけ 置いていく
      await treasure(opts.treasure, state.party.filter(alive));
      if (!state.party.some(alive)) result = "lost";   // わなで 全滅することも ある
    }
  } else if (result === "win") {                     // 倒した 分の 経験値・ゴールド（にげた モンスターは 数えない）
    const exp = allEnemies().reduce((s, m) => s + m.exp, 0);
    const gold = allEnemies().reduce((s, m) => s + m.gold, 0);
    const winners = state.party.filter(alive);
    const share = Math.floor(exp / winners.length);
    state.gold += gold;
    playBgm(null);                                   // 戦闘の 曲を 止めて 勝利の ファンファーレ（曲は 戦闘の あと main.js が 階の 曲に もどす）
    playSe("victory");
    await log(`モンスターを やっつけた！`, 900);
    await log(`それぞれ ${share} の経験値と、${gold} ゴールドを てにいれた。`, 700);
    // レベルアップは宿屋で休んだときに行う。ここでは知らせるだけ
    for (const c of winners) {
      const ready = c.exp >= expNeeded(c);
      c.exp += share;
      if (!ready && c.exp >= expNeeded(c)) {
        refresh();
        await log(`${c.name}は 宿屋で 休めば レベルが あがる！`, 800);
      }
    }
    await treasure(opts.treasure, winners);
    if (!state.party.some(alive)) result = "lost";     // わなで 全滅することも ある
  }
  if (result === "lost") await log("パーティーは ぜんめつした…", 900);

  await choose(ui.cmd, "", [{ label: result === "lost" ? "……" : "つづける", value: true }]);

  // 戦闘中だけの効果を消す
  for (const c of state.party) {
    c.defending = false;
    c.defBonus = 0;
    delete c.strRate;
    if (c.status.sleep) delete c.status.sleep;
  }
  layer.hidden = true;
  layer.innerHTML = "";
  renderParty();
  return result;
}

/* ================= 戦闘のあとの 宝箱と わな ================= */

// わなの 種類（weight は 出やすさ、minFloor はその階から 出る、
// disarm は はずしやすさ：＋で やさしい、−で むずかしい（%、rules.js の trapDisarmChance に 足す））
const TRAPS = [
  { id: "needle", name: "どくばり", weight: 4, minFloor: 1, disarm:  10 },
  { id: "bomb",   name: "ばくだん", weight: 3, minFloor: 1, disarm: -15 },
  { id: "gas",    name: "どくガス", weight: 2, minFloor: 2, disarm:   0 },
  { id: "alarm",  name: "けいほう", weight: 2, minFloor: 2, disarm: -20 },
];

// 「けいほう」の わなが 鳴ったら true（main.js が 続けて 戦闘を 起こす）
let alarmRang = false;
export function takeAlarm() { const a = alarmRang; alarmRang = false; return a; }

/** わなが 作動する */
async function springTrap(trap, who, floor) {
  await log(`${trap.name}の わなが さどうした！`, 600);
  const living = state.party.filter(alive);
  if (trap.id === "needle") {
    const t = alive(who) ? who : pick(living);
    await hurt(t, rand(1, 3) * floor);
    if (alive(t) && guarded(t, "poison")) await guardLog(t);
    else if (alive(t)) { t.status.poison = true; refresh(); await log(`${t.name}は どくに おかされた！`); }
  } else if (trap.id === "bomb") {
    for (const t of living) await hurt(t, rand(2, 4) * floor);
  } else if (trap.id === "gas") {
    for (const t of living) {
      if (guarded(t, "poison")) { await guardLog(t); continue; }
      if (chance(25)) { await log(`${t.name}は いきを とめて ふせいだ。`, 380); continue; }
      t.status.poison = true;
      refresh();
      await log(`${t.name}は どくに おかされた！`, 380);
    }
  } else if (trap.id === "alarm") {
    alarmRang = true;
    await log("けたたましい 音が なりひびいた！ モンスターが あつまってくる…！", 900);
  }
}

/** 宝箱：わなを しらべる・はずす・あける・立ち去る。武器・鎧・盾・装飾品は未鑑定で手に入る */
async function treasure(t, winners) {
  if (!t || !chance(t.rate * 100)) return;
  // 中身は 品か お金。item の 確率で 表から 1つ、のこりは その 階の ゴールド（品が 増えすぎない ように）
  const gold = t.gold && !chance((t.item ?? 1) * 100) ? rand(t.gold[0], t.gold[1]) : 0;
  const { id } = pickWeighted(t.table);
  const known = !["weapon", "armor", "shield", "accessory"].includes(ITEMS[id].type);
  const floor = t.floor ?? 1;
  const trap = chance(RULES.trapChance(floor))
    ? pickWeighted(TRAPS.filter(x => x.minFloor <= floor)) : null;
  const inspected = new Set();          // しらべた人（1人 1回まで）
  let hint = "";                        // しらべて わかったこと
  let trapKnown = false;                // しらべて わなの 種類が わかった（はずしやすく なる）

  showChest("closed");
  await log("たからばこを みつけた！", 600);
  const who = (title, rate) => {
    const done = c => title.startsWith("だれが しらべる") && inspected.has(c);
    // はじめの カーソルは 盗賊（わなが とくい）。2人 いれば パーティーの 並びで 先の 人
    const thief = state.party.find(c => alive(c) && c.job === "thief" && !done(c));
    return choose(ui.cmd, title, [
      ...state.party.filter(alive).map(c => ({ label: c.name, value: c, char: c,
        disabled: done(c), note: `${rate(c)}${done(c) ? "　もう しらべた" : ""}` })),
      { label: "もどる", value: BACK },
    ], { focus: thief, glow: false });   // 全員は 光らせず、カーソルの ある 盗賊だけ オレンジ
  };
  const skill = r => r >= 70 ? "とくい" : r >= 40 ? "ふつう" : "にがて";

  while (true) {
    const cmd = await choose(ui.cmd, `たからばこ${hint ? "（" + hint + "）" : ""}`, [
      { label: "わなを しらべる", value: "inspect", note: "盗賊が とくい" },
      { label: "わなを はずす",   value: "disarm",
        note: trapKnown ? `${trap.name}と わかって いるので はずしやすい` : "しっぱいすると わなが 作動（しらべて おくと はずしやすい）" },
      { label: "あける",         value: "open" },
      { label: "立ち去る",       value: "leave" },
    ]);
    if (cmd === "leave") { showChest(null); await log("たからばこを そのままにして 立ち去った。", 500); return; }

    if (cmd === "inspect") {
      const c = await who("だれが しらべる？", c => skill(RULES.trapInspectChance(c, floor)));
      if (c === BACK) continue;
      inspected.add(c);
      await log(`${c.name}は たからばこを しらべた……`, 500);
      if (chance(RULES.trapInspectChance(c, floor))) {
        hint = trap ? `${trap.name}の わな` : "わなは ない";
        trapKnown = !!trap;
        await log(trap ? `「${trap.name}」の わなが しかけてある！` : "わなは なさそうだ。", 600);
      } else {
        await log("よく わからなかった。", 500);
      }
      continue;
    }

    if (cmd === "disarm") {
      // わかって いれば わなの 難しさも 入れた 目安を 見せる（わからない ときは 人と 階だけ）
      const c = await who("だれが はずす？", c => skill(trapKnown ? RULES.trapDisarmChance(c, floor, trap, true)
                                                               : RULES.trapDisarmChance(c, floor)));
      if (c === BACK) continue;
      await log(`${c.name}は わなを はずそうとした……`, 500);
      if (!trap) await log("わなは かかっていなかった。", 500);
      else if (chance(RULES.trapDisarmChance(c, floor, trap, trapKnown))) await log(`${trap.name}の わなを はずした！`, 600);
      else if (chance(RULES.trapLuckChance(c))) {
        // 失敗したが、はずそうとした 人の 運で わなが 作動しなかった
        await log("しっぱいした！ ……しかし わなは うまく さどうしなかった。", 700);
        await log(`${c.name}は 運が よかった！`, 600);
      }
      else await springTrap(trap, c, floor);
      break;
    }

    if (cmd === "open") {
      const c = state.party.find(alive);
      if (trap) await springTrap(trap, c, floor);
      break;
    }
  }
  if (!state.party.some(alive)) return;

  showChest("open");
  await log("たからばこを あけた。", 400);
  if (gold) {
    state.gold += gold;
    await log(`${gold} ゴールドが はいっていた！`, 800);
    return;
  }
  // 受け取る 人：生きている 仲間から 1人 抽選 → その 人が いっぱいなら 先頭から 順に（1～4人の どれでも 動く）
  //   生きている 人が みんな いっぱいなら、たおれている 仲間の もちものに 先頭から 順に 入れる
  const living = state.party.filter(alive);
  const fallen = state.party.filter(c => !alive(c));
  const lucky = pick(living);
  const taker = [lucky, ...living.filter(c => c !== lucky), ...fallen].find(c => giveItem(c, id, known));
  if (!taker) { await log("しかし みんなの もちものが いっぱいだ…", 700); return; }
  const it = taker.items[taker.items.length - 1];
  const unknownNote = isEquipment(it) && !known ? "（武器屋か 盗賊が 鑑定できる）" : "";
  if (alive(taker)) await log(`${taker.name}は ${itemName(it)}を てにいれた。${unknownNote}`, 800);
  else await log(`みんなの もちものが いっぱいなので、たおれている ${taker.name}の もちものに ${itemName(it)}を 入れた。${unknownNote}`, 900);
}
