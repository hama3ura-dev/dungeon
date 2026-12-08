// パーティーの並びかえ（酒場とキャンプで使う）
// 並び順の先頭2人（生きている人）が前列。「動かす人」→「入れかえる場所」の順に選ぶ。

import { state, alive } from "./state.js";
import { JOBS } from "./jobs.js";
import { choose, BACK, renderParty } from "./ui.js";

const slotName = i => `${i + 1}番目${i < 2 ? "（前列）" : "（後列）"}`;

/**
 * @param p     openPanel の戻り値（cmd と log を使う）
 * @param redraw 並びが変わったあとに画面を描き直す関数（任意）
 */
export async function reorderParty(p, redraw) {
  while (state.party.length >= 2) {
    const party = state.party;
    const a = await choose(p.cmd, "だれを 動かす？", [
      ...party.map((c, i) => ({
        label: c.name, value: i, char: c,
        note: `${slotName(i)}　${JOBS[c.job].name} Lv${c.level}${alive(c) ? "" : "　戦闘不能"}`,
      })),
      { label: "おわる", value: BACK },
    ], { hint: "動かす 仲間の カードを タップ", glow: false });
    if (a === BACK) return;

    const b = await choose(p.cmd, `${party[a].name}を どこへ 動かす？（そこに いる人と 入れかわる）`, [
      ...party.map((c, i) => ({
        label: slotName(i), value: i, disabled: i === a, char: c,
        note: i === a ? "今の 場所" : `${c.name}と 入れかわる`,
      })),
      { label: "もどる", value: BACK },
    ], { hint: "入れかわる 相手の カードを タップ", glow: false });
    if (b === BACK) continue;

    const ids = state.partyIds;
    [ids[a], ids[b]] = [ids[b], ids[a]];
    p.log.textContent = `${party[a].name}と ${party[b].name}が 入れかわった。`;
    renderParty();
    redraw?.();
  }
}
