# 次にやること（引き継ぎメモ）

最終更新：2026-11-30

別のPCの Claude Code で続きを作るときは、このフォルダを開いて次のように頼んでください。

> readme.txt と NEXT_STEPS.md を読んで、続きをお願いします

ゲームの構成・ルール・ファイルの役割・起動方法は **readme.txt** にまとめてあります。
このファイルには「ここまでの状況」と「次に検討していること」を書いています。

---

## ここまでにできていること

- 3Dダンジョン（three.js、ESモジュール、スマホ縦画面レイアウト）
- 街：酒場（召喚・編成・セーブ）／宿屋（回復・レベルアップ）／武器屋（売買・鑑定・装備）／寺院（蘇生）／お城（目的・クリア）
- 迷宮：地下1階〜地下6階（`js/maps/b1f.js`〜`b6f.js`）。上り階段 `S`・下り階段 `>`・祭壇 `G`（地下6階）
- モンスター：各階5体＋出現テーブル（`js/monsters/monster1.js`〜`monster6.js`）、ボス（`boss.js`）
  - 色違いは `tint`、特技（ブレス・呪文・眠り）は `spell` で指定
- 仲間の召喚：Misskey のプロフィールURLを入力 → 公開APIで名前とアイコン取得、`ユーザー名@サーバー` の SHA-256 で能力値と職業を決定（`js/sns.js`）
- レベルアップは宿屋に泊まったときだけ。街に戻っても自動回復はしない

---

## 次に検討していること：スマホでのキャラメイクを簡単にする

**課題**：スマホでフレンドのプロフィールURLをコピーして貼り付けるのは手間が多く、最初のハードルが高い。

**案**（まだ作っていない。作るかどうかを検討中）：

### 1. Misskey サーバー一覧を同梱してサーバー選択画面を作る
- 取得元：`https://instanceapp.misskey.page/instances.json`（Misskey公式の「サーバーを探す」と同じデータ）
  - 836サーバー、約5.3MB、CORS 許可あり（`Access-Control-Allow-Origin: *`）
  - 各サーバー：`url`, `name`, `icon`, `langs`, `nodeinfo.usage.users.total`（ユーザー数）など
- 5.3MB はスマホで毎回読むには重いので、**URL・名前・アイコン・ユーザー数だけ抜き出した小さなJSONを同梱**する（抜き出し用スクリプトも作る）
- 画面：大きいサーバーをアイコン付きボタンで6〜8個（misskey.io を先頭）＋検索欄＋ドメイン直接入力。前回選んだサーバーを記憶
- 2026-11-30 時点のユーザー数上位：misskey.io（約74.6万）、nijimiss.moe、labo.wovs.tk、misskey-square.net、takusuki.com、sushi.ski、torikago-suki.net、oekakiskey.com、misskey.day、misskey.art

### 2. Misskey でログイン（MiAuth）して自分のキャラクターを自動作成
- 流れ：サーバーを選ぶ → Misskey の画面で「許可」 → ゲームに戻る → 自分のアカウント名・アイコンでキャラクターを作成
- 権限は読み取りだけ：`read:account`, `read:following`
- アクセストークンはブラウザの localStorage にだけ保存し、外部には送らない。「ログアウト」で消せるようにする
- サーバーは不要（GitHub Pages のままで動く。戻り先URLを指定するだけ）

### 3. フォロー一覧から仲間を召喚
- API：`users/following`（1回最大100人、続きも取得可）
- フォロー中の人をアイコンの一覧で表示 → タップで召喚（登録済みには印、登録上限10人を表示）

### 4. 今の「URLから召喚」は残す
- ログインしたくない人、Misskey 以外の人のため

**目標**：misskey.io の人なら「酒場 → Misskeyでログイン → サーバーをタップ → 許可」の約4タップで、自分と仲間がそろう。

---

## 未確認・注意点

- **misskey.io への接続**：テスト用ブラウザ（Claude のブラウザ画面）からは、misskey.io の API の事前確認（CORS preflight）が拒否された。PowerShell からは正常に応答あり、ほかのサーバー（misskey.art、misskey.design）はブラウザからも取得できた。**実機のスマホで misskey.io が通るか確認が必要**
- **ゲームバランス**：動作確認はレベルを上げたテスト用パーティーで行ったため、レベル1から普通に遊んだときの強さ・経験値・ボスの強さは未調整
  - 調整する場所：各 `js/monsters/monsterN.js`、`js/rules.js`、`js/jobs.js`、宿屋の料金は `js/town.js`
- **実機のスマホ**：縦画面レイアウトは、ブラウザをスマホの大きさにして確認しただけ。実機では未確認
- **SNS の名前とアイコン**：フレンドの情報を使うので、本人の了解を取ってから使う。取得した情報はブラウザ内にだけ保存し、外部に送らない

---

## 開発メモ

- 起動（PowerShell）：`python -m http.server 8137 --directory "このフォルダのパス"` → http://localhost:8137/
- 変更後は Ctrl + F5 で再読み込み（古いJS・CSSが残ることがある）
- セーブデータの名前（localStorage）：`mygame-dungeon-save-v2`
