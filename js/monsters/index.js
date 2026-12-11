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
//   drain    （任意）打撃が 吸血に なる 確率（%）。吸血の ときは 与えた ダメージの ぶん 自分の HPが 回復する（バンパイア）
//   sleepResist （任意）眠りへの耐性（100 なら眠らない）
//   poisonResist（任意）毒への 耐性（100 なら 毒に ならない。ゴーレム・アンデッドなど）
//   silenceResist（任意）ちんもく（呪文を 封じる）への 耐性（100 なら 封じられない）
//   weak     （任意）弱点の 属性 ["fire", "holy"] など。その 属性の 呪文・武器で ダメージ 1.5倍
//   resist   （任意）効きにくい 属性。ダメージ 0.5倍（属性は "fire" 火 / "ice" 氷 / "thunder" 雷 / "holy" 聖）
//   spell    （任意）特技。chance% の確率で、攻撃の代わりに使う
//            { name, chance, target: "one" | "all", dmg: [最小, 最大], status: "sleep" | "poison", statusChance }
//            dmg は防御力を無視する（「ぼうぎょ」中なら半分）。前列・後列 どちらにも 届く
//            drain: true で 与えた ダメージの ぶん 自分の HPが 回復する（ファントムの いのちをすう）
//   spells   （任意）呪文。いくつも 持てて、MPを 使う。castChance% の ターンに 役に 立つ ものから 1つ 唱える
//            [{ name, mp, target, dmg: [最小, 最大] | status: "sleep" | "poison", statusChance | heal: [最小, 最大] | buffDef: 数, weight }]
//            target："one" 味方1人 / "all" 味方全員 / "ally" 一番 弱った モンスター / "allyAll" モンスター全員 / "self" 自分
//            回復は 弱った（HP 6割 未満）仲間が いるときだけ、防御アップは 重ねない。MPが なくなると 唱えない
//   mp       （任意）呪文に 使う MP
//   castChance（任意）呪文を 唱えようと する 確率（%。省略で 50）
//   flee     （任意）にげる 確率（%。省略で 25。0 なら にげない）。HPが 1/4 以下に なったか、
//            パーティーの 平均レベルが モンスターの level + 5 以上の ターンに、この 確率で にげる。
//            にげた モンスターの 経験値・ゴールドは もらえない。ボス戦・宝箱の 番人では にげない（js/battle.js）
//            今は アンデッド・ゴーレム・どくキノコ・ボスが 0、ゴブリン・けもの・コウモリが 40
//   exp      倒したときの経験値（生きている 仲間で 山分け。4人で 1つの 階 約30戦＝4レベル（ぜんぶ 探索の 約40戦なら 5レベル くらい）に なるように 合わせてある。js/rules.js の EXP_STEPS）
//   gold     [最小, 最大] 落とすゴールド

import * as floor1 from "./monster1.js";
import * as floor2 from "./monster2.js";
import * as floor3 from "./monster3.js";
import * as floor4 from "./monster4.js";
import * as floor5 from "./monster5.js";
import * as boss from "./boss.js";

/** 階ごとの出現テーブル（FLOOR_ENCOUNTERS[0] が1階） */
export const FLOOR_ENCOUNTERS = [floor1, floor2, floor3, floor4, floor5].map(f => f.encounters);

/** 階ごとの モンスター（図鑑の 並び。FLOOR_MONSTERS[0] が 1階）と、ボス（BOSSES[0] が 1階の ボス） */
export const FLOOR_MONSTERS = [floor1, floor2, floor3, floor4, floor5].map(f => f.monsters);
export const BOSSES = boss.monsters;

/** すべてのモンスターを id で引けるようにしたもの */
export const MONSTERS = Object.fromEntries(
  [floor1, floor2, floor3, floor4, floor5, boss]
    .flatMap(f => f.monsters)
    .map(m => [m.id, m])
);
