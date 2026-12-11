// 武器屋：買う・売る・鑑定する・鍛える・装備する

import { state } from "./state.js";
import { JOBS } from "./jobs.js";
import { ITEMS, SHOP_STOCK } from "./items/index.js";
import {
  giveItem, removeItem, recalc, sellPrice, buyPrice, identifyFee, itemName, itemDesc,
  canEquip, canWearNow, shieldToDrop, toggleEquip, isEquipment, MAX_ITEMS,
  isForgeable, forgeFee, MAX_PLUS,
} from "./inventory.js";
import { choose, BACK, confirmWindow, messageWindow, setCardTap, interruptChoose, fixAvatars, renderParty } from "./ui.js";
import { charHeaderHtml, itemsHtml, equipMenu } from "./itemmenu.js";
import { playSe } from "./bgm.js";

// 「買う」の 種類（SHOP_STOCK を この 順に 分けて 見せる）
const BUY_KINDS = [
  { label: "武器",           match: id => ITEMS[id].type === "weapon" && !ITEMS[id].ranged },
  { label: "飛び道具",       match: id => ITEMS[id].type === "weapon" && !!ITEMS[id].ranged },
  { label: "よろい",         match: id => ITEMS[id].type === "armor" },
  { label: "たて",           match: id => ITEMS[id].type === "shield" },
  { label: "そうしょくひん", match: id => ITEMS[id].type === "accessory" },
  { label: "どうぐ",         match: id => ITEMS[id].type === "tool" },
];

export async function shop(p) {
  p.setTitle("武器屋《鉄と火花》");
  p.greet(state.party.length ? "店主「らっしゃい！ 買うのかい、売るのかい？」"
                             : "店主「客がいねえな。酒場で パーティーを 組んできな」");

  while (true) {
    // 買い物が できるのは パーティーの 仲間だけ（酒場で 待機中の 人は 選べない）
    p.body.innerHTML = `<p>だれが 買い物を する？</p><p class="gold">所持金 ${state.gold} G</p>`;
    const c = await choose(p.cmd, "", [
      ...state.party.map(c => ({ label: c.name, value: c, char: c, note: `${JOBS[c.job].name}　持ち物 ${c.items.length}/${MAX_ITEMS}` })),
      { label: "店を出る", value: BACK },
    ], { glow: false });   // 入った ときは カードを 光らせない（カーソルを 当てた ときだけ オレンジ）
    if (c === BACK) return;
    if (!p.log.dataset.greet) p.log.textContent = "";   // 前の 人の 店主の 言葉は 消す（入った ときの あいさつは choose が 消す）
    // 買い物の 途中で 下の カードを タップすると、その人が 入り直した 形で 交代する
    let who = c;
    while (who) who = await charShop(p, who);
  }
}

/* 買い物の 途中で 別の 人に 交代する 合図（choose() を 打ち切って 投げる） */
class SwitchShopper { constructor(to) { this.to = to; } }

/** c の 買い物。もどる で null、カードで 交代したら その人を 返す */
async function charShop(p, c) {
  const restore = setCardTap(x => {
    if (x !== c && state.party.includes(x)) interruptChoose(p.cmd, new SwitchShopper(x));
  });
  try {
    await shopping(p, c);
    return null;
  } catch (e) {
    if (!(e instanceof SwitchShopper)) throw e;
    p.log.textContent = `店主「おっ、次は ${e.to.name}かい。らっしゃい！」`;
    return e.to;
  } finally {
    restore();
  }
}

async function shopping(p, c) {
  const draw = () => {
    p.body.innerHTML = charHeaderHtml(c) + itemsHtml(c) + `<p class="gold">所持金 ${state.gold} G</p>`;
    fixAvatars(p.body);
    renderParty();
  };

  while (true) {
    draw();
    const full = c.items.length >= MAX_ITEMS;
    const unknown = c.items.filter(i => i.known === false);
    const forgeable = c.items.filter(isForgeable);

    const cmd = await choose(p.cmd, `${c.name}の 買い物`, [
      { label: "買う",     value: "buy",      disabled: full, note: full ? "持ち物が いっぱい" : "" },
      { label: "売る",     value: "sell",     disabled: !c.items.some(i => sellPrice(i) > 0) },
      { label: "鑑定する", value: "identify", disabled: !unknown.length, note: unknown.length ? `未鑑定 ${unknown.length}個` : "" },
      { label: "鍛える",   value: "forge",    disabled: !forgeable.length },
      { label: "そうび",   value: "equip",    disabled: !c.items.some(isEquipment) },
      { label: "もどる",   value: BACK },
    ]);
    if (cmd === BACK) return;

    /* ---------- 買う ---------- */
    if (cmd === "buy") {
      // まず 種類を 選び、つぎに その 種類の 品物を 選ぶ（品物の「もどる」で 種類に もどる）
      let id = BACK;
      while (true) {
        const kind = await choose(p.cmd, `どれを 見る？（所持金 ${state.gold} G）`, [
          ...BUY_KINDS.map(k => {
            const ids = SHOP_STOCK.filter(k.match);
            return { label: k.label, value: k, disabled: !ids.length, note: `${ids.length}品` };
          }),
          { label: "もどる", value: BACK },
        ]);
        if (kind === BACK) break;
        // 品物を 選ぶ → 確かめる（いいえ なら 同じ 品物の 一覧に もどる）
        while (true) {
          id = await choose(p.cmd, `${kind.label}を 買う？（所持金 ${state.gold} G）`, [
            ...SHOP_STOCK.filter(kind.match).map(id => {
              const d = ITEMS[id];
              const it = { id };
              const usable = !isEquipment(it) || canEquip(c, it);
              const poor = state.gold < buyPrice(id);
              // お金は 足りるが この人が 装備できない 品は 青い 名前（足りない 品は 今までどおり 灰色）
              return { label: d.name, value: id, disabled: poor, cls: !poor && !usable ? "cant-equip" : "",
                       note: `${buyPrice(id)}G　${itemDesc(it)}${usable ? "" : "　※装備できない"}` };
            }),
            { label: "もどる", value: BACK },
          ], { focus: id === BACK ? null : id });   // いいえ で もどったら その 品物に カーソル
          if (id === BACK) break;
          if (await confirmWindow(`${ITEMS[id].name}を ${buyPrice(id)} G で 買いますか？`)) break;
        }
        if (id !== BACK) break;
      }
      if (id === BACK) continue;
      state.gold -= buyPrice(id);
      giveItem(c, id);
      const it = c.items[c.items.length - 1];
      // 買えた ことは 窓で 知らせる（下の 画面には 残さない）。装備できる 品は 同じ 窓で 装備も 聞く
      p.log.textContent = "";
      draw();                                  // 持ち物・所持金を 先に 新しく しておく
      const thanks = `店主「まいどあり！ ${ITEMS[id].name}だ」`;
      if (isEquipment(it) && canWearNow(c, it)) {
        const drop = shieldToDrop(c, it);
        if (await confirmWindow(`${thanks}\nすぐに 装備しますか？${drop ? `\n（両手もちなので ${itemName(drop)}は はずします）` : ""}`)) {
          toggleEquip(c, it);   // 確認窓で 決めたので、そうびした という メッセージは 出さない
        }
      } else {
        await messageWindow(thanks);
      }
    }

    /* ---------- 売る ---------- */
    if (cmd === "sell") {
      const it = await choose(p.cmd, "何を 売る？", [
        ...c.items.filter(i => sellPrice(i) > 0).map(i => ({
          label: `${i.eq ? "E " : ""}${itemName(i)}`, value: i,
          note: `${sellPrice(i)}G${i.known === false ? "　未鑑定品は 1G" : ""}` })),
        { label: "もどる", value: BACK },
      ]);
      if (it === BACK) continue;
      const price = sellPrice(it), name = itemName(it);
      p.log.textContent = `店主「${name}か。${price} G で 買い取ろう」`;
      if (!await confirmWindow(`${name}を ${price} G で 売りますか？${it.eq ? "\n（装備を はずして 売ります）" : ""}`)) {
        p.log.textContent = "店主「そうかい。また 来な」";
        continue;
      }
      removeItem(c, it);
      state.gold += price;
      p.log.textContent = "";                 // 売れた ことは 窓で 知らせる（下の 画面には 残さない）
      draw();                                  // 持ち物・所持金を 先に 新しく しておく
      await messageWindow(`店主「まいどあり！ ${name}は たしかに 買い取ったぜ」`);
    }

    /* ---------- 鑑定 ---------- */
    if (cmd === "identify") {
      const it = await choose(p.cmd, `どれを 鑑定する？（所持金 ${state.gold} G）`, [
        ...unknown.map(i => ({ label: itemName(i), value: i, disabled: state.gold < identifyFee(i), note: `鑑定料 ${identifyFee(i)}G` })),
        { label: "もどる", value: BACK },
      ]);
      if (it === BACK) continue;
      const fee = identifyFee(it);
      p.log.textContent = `店主「${itemName(it)}か。${fee} G で 見てやろう」`;
      if (!await confirmWindow(`${itemName(it)}を ${fee} G で 鑑定しますか？`)) {
        p.log.textContent = "店主「そうかい。また 来な」";
        continue;
      }
      state.gold -= fee;
      it.known = true;
      delete it.fail;                       // 盗賊が 鑑定に 失敗した 記録（menu.js）
      recalc(c);
      p.log.textContent = `店主「ふむ……こいつは『${itemName(it)}』だな。${itemDesc(it)}」`;
    }

    /* ---------- 鍛える（武器・鎧・盾を ＋1 ずつ、＋3 まで。値段は 定価の 3倍 → 9倍 → 18倍） ---------- */
    if (cmd === "forge") {
      const noteOf = i => i.known === false ? "鑑定してから"
        : (i.plus ?? 0) >= MAX_PLUS ? "これ以上 鍛えられない"
        : `+${(i.plus ?? 0) + 1} に ${forgeFee(i)}G`;
      const it = await choose(p.cmd, `どれを 鍛える？（所持金 ${state.gold} G）`, [
        ...forgeable.map(i => ({ label: itemName(i), value: i, note: noteOf(i),
          disabled: i.known === false || !forgeFee(i) || state.gold < forgeFee(i) })),
        { label: "もどる", value: BACK },
      ]);
      if (it === BACK) continue;
      const fee = forgeFee(it), next = (it.plus ?? 0) + 1;
      p.log.textContent = `店主「${itemName(it)}か。${fee} G で +${next} に してやろう」`;
      if (!await confirmWindow(`${itemName(it)}を ${fee} G で +${next} に 鍛えますか？`)) {
        p.log.textContent = "店主「そうかい。また 来な」";
        continue;
      }
      state.gold -= fee;
      it.plus = next;
      recalc(c);
      playSe("forge");                    // カーン、カーン
      p.log.textContent = `店主「カーン、カーン……できたぜ。『${itemName(it)}』だ。${itemDesc(it)}」`;
    }

    /* ---------- 装備 ---------- */
    if (cmd === "equip") await equipMenu(p, c, draw);
  }
}
