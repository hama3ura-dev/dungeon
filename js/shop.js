// 武器屋：買う・売る・鑑定する・装備する

import { state } from "./state.js";
import { JOBS } from "./jobs.js";
import { ITEMS, SHOP_STOCK } from "./items/index.js";
import {
  giveItem, removeItem, recalc, sellPrice, buyPrice, identifyFee, itemName, itemDesc,
  canEquip, toggleEquip, isEquipment, MAX_ITEMS,
} from "./inventory.js";
import { choose, BACK, yesNo, fixAvatars, renderParty } from "./ui.js";
import { charHeaderHtml, itemsHtml, equipMenu } from "./itemmenu.js";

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
    ]);
    if (c === BACK) return;
    await charShop(p, c);
  }
}

async function charShop(p, c) {
  const draw = () => {
    p.body.innerHTML = charHeaderHtml(c) + itemsHtml(c) + `<p class="gold">所持金 ${state.gold} G</p>`;
    fixAvatars(p.body);
    renderParty();
  };

  while (true) {
    draw();
    const full = c.items.length >= MAX_ITEMS;
    const unknown = c.items.filter(i => i.known === false);

    const cmd = await choose(p.cmd, `${c.name}の 買い物`, [
      { label: "買う",     value: "buy",      disabled: full, note: full ? "持ち物が いっぱい" : "" },
      { label: "売る",     value: "sell",     disabled: !c.items.some(i => sellPrice(i) > 0) },
      { label: "鑑定する", value: "identify", disabled: !unknown.length, note: unknown.length ? `未鑑定 ${unknown.length}個` : "" },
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
        id = await choose(p.cmd, `${kind.label}を 買う？（所持金 ${state.gold} G）`, [
          ...SHOP_STOCK.filter(kind.match).map(id => {
            const d = ITEMS[id];
            const it = { id };
            const usable = !isEquipment(it) || canEquip(c, it);
            return { label: d.name, value: id, disabled: state.gold < buyPrice(id),
                     note: `${buyPrice(id)}G　${itemDesc(it)}${usable ? "" : "　※装備できない"}` };
          }),
          { label: "もどる", value: BACK },
        ]);
        if (id !== BACK) break;
      }
      if (id === BACK) continue;
      state.gold -= buyPrice(id);
      giveItem(c, id);
      const it = c.items[c.items.length - 1];
      p.log.textContent = `店主「まいどあり！ ${ITEMS[id].name}だ」`;
      if (isEquipment(it) && canEquip(c, it)) {
        draw();
        if (await yesNo(p.cmd, "すぐに 装備する？")) {
          toggleEquip(c, it);
          p.log.textContent = `${c.name}は ${itemName(it)}を そうびした。`;
        }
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
      removeItem(c, it);
      state.gold += price;
      p.log.textContent = `店主「${name}か。${price} G で 買い取ろう」`;
    }

    /* ---------- 鑑定 ---------- */
    if (cmd === "identify") {
      const it = await choose(p.cmd, `どれを 鑑定する？（所持金 ${state.gold} G）`, [
        ...unknown.map(i => ({ label: itemName(i), value: i, disabled: state.gold < identifyFee(i), note: `鑑定料 ${identifyFee(i)}G` })),
        { label: "もどる", value: BACK },
      ]);
      if (it === BACK) continue;
      state.gold -= identifyFee(it);
      it.known = true;
      delete it.fail;                       // 盗賊が 鑑定に 失敗した 記録（menu.js）
      recalc(c);
      p.log.textContent = `店主「ふむ……こいつは『${itemName(it)}』だな。${itemDesc(it)}」`;
    }

    /* ---------- 装備 ---------- */
    if (cmd === "equip") await equipMenu(p, c, draw);
  }
}
