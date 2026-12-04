// モンスターの読み込み口
// モンスターの中身と出現テーブルは、階ごとのファイルにある：
//   monster1.js（1階） … monster5.js（5階）、boss.js（各階のボス）
// ここでは、それらを1つにまとめて id で引けるようにしているだけ。
//
// ── 各ファイルの書き方 ──
//   export const monsters   = [ … ];  その階のモンスター（弱い順に5体）
//   export const encounters = [ … ];  その階の出現テーブル（weight が大きいほど出やすい）
//
// ── モンスターの項目 ──
//   id       ほかと重ならない名前（英数字）
//   name     表示名
//   img      仮の絵のファイル。img/monster/{id}.webp が あれば そちらが 使われる（js/monsterart.js）
//   tint     （任意）絵の色を変える CSS フィルター。同じ絵で色違いのモンスターを作れる
//            （img/monster/{id}.webp の 専用の 絵には かけない）
//            例: "hue-rotate(120deg)"  色相を回す / "brightness(.6)" 暗くする
//   size     （任意）絵の大きさの倍率（ボスなど）。ふつうの 200px に かける（1.1 → 220px、ボス 1.25 → 250px）
//            1グループだけの ときは 240px より 小さくは しない（css/style.css の .b-enemies）
//   level    レベル（命中・回避・眠りやすさに影響）
//   hp       [最小, 最大] 出現ごとにランダム
//   def      防御力（ダメージから引かれる）
//   agi      素早さ（行動順・回避）
//   atk      [最小, 最大] 攻撃のダメージ
//   attacks  （任意）1ターンの攻撃回数
//   hitBonus （任意）命中の上乗せ
//   poison   （任意）攻撃が当たったとき毒にする確率（%）
//   sleepResist （任意）眠りへの耐性（100 なら眠らない）
//   spell    （任意）特技。chance% の確率で、攻撃の代わりに使う
//            { name, chance, target: "one" | "all", dmg: [最小, 最大], status: "sleep" | "poison", statusChance }
//            dmg は防御力を無視する（「ぼうぎょ」中なら半分）
//   exp      倒したときの経験値
//   gold     [最小, 最大] 落とすゴールド

import * as floor1 from "./monster1.js";
import * as floor2 from "./monster2.js";
import * as floor3 from "./monster3.js";
import * as floor4 from "./monster4.js";
import * as floor5 from "./monster5.js";
import * as boss from "./boss.js";

/** 階ごとの出現テーブル（FLOOR_ENCOUNTERS[0] が1階） */
export const FLOOR_ENCOUNTERS = [floor1, floor2, floor3, floor4, floor5].map(f => f.encounters);

/** すべてのモンスターを id で引けるようにしたもの */
export const MONSTERS = Object.fromEntries(
  [floor1, floor2, floor3, floor4, floor5, boss]
    .flatMap(f => f.monsters)
    .map(m => [m.id, m])
);
