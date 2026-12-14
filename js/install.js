// デスクトップ・ホーム画面に アイコンを 作る（タイトル画面の リンクから 使う）
//
//  ・Chrome・Edge（パソコン・Android）：ブラウザの「アプリを インストール」の 画面を 出す
//  ・iPhone・iPad：共有ボタン →「ホーム画面に追加」の 手順を 出す（ページからは 作れない）
//  ・Mac の Safari：「ファイル」→「Dock に追加」の 手順を 出す
//  ・ほか（Firefox など）：Windows は ショートカットの ファイル（.url）を ダウンロードして もらう
//  アイコンの 絵は img/icon-192.png・icon-512.png（manifest.webmanifest）

let deferred = null;           // ブラウザが あとで 出せるように くれた インストールの 画面
let installed = false;

addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; });
addEventListener("appinstalled", () => { installed = true; deferred = null; });

// サービスワーカー（何も 覚えない。インストールできる 条件と、開くたびに 最新の ファイルを 読む ため）。http の 公開サーバーや file:// では 使えないので 黙って やめる
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register(new URL("../sw.js", import.meta.url)).catch(() => {});

/** アプリとして 開かれているか（もう アイコンから 起動している） */
export const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isMacSafari = /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua) && !isIOS;
const isAndroid = /Android/.test(ua);
const isWindows = /Windows/.test(ua);

/** ボタンの 下の 説明（スマホは ホーム画面、パソコンは デスクトップ） */
export const iconLabel = () => (isIOS || isAndroid ? "ホーム画面に アイコンを つくります" : "デスクトップに アイコンを つくります");

/** Windows の インターネット ショートカット（.url）を ダウンロード させる */
function downloadShortcut() {
  const url = location.origin + location.pathname;
  const text = `[InternetShortcut]\r\nURL=${url}\r\n`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/internet-shortcut" }));
  a.download = "Misskeyの塔.url";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * アイコンを 作る。結果の 説明文を 返す（画面に 出す）
 * @returns {Promise<string>}
 */
export async function makeIcon() {
  if (installed || isStandalone()) return "アイコンは もう 作って あります。";
  if (deferred) {
    const e = deferred;
    deferred = null;                       // 1回 しか 使えない
    e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === "accepted" ? "アイコンを 作りました。次からは アイコンから 遊べます。" : "やめました。";
  }
  if (isIOS) return "Safari の 共有ボタン（□に↑）→「ホーム画面に追加」で アイコンを 作れます。";
  if (isMacSafari) return "メニューの「ファイル」→「Dock に追加」で アイコンを 作れます。";
  if (isAndroid) return "ブラウザの メニュー（︙）→「ホーム画面に追加」で アイコンを 作れます。";
  if (isWindows) {
    downloadShortcut();
    return "ショートカット（Misskeyの塔.url）を ダウンロードしました。デスクトップに 移すと アイコンに なります。";
  }
  return "ブラウザの メニューの「ショートカットを 作成」や「インストール」で アイコンを 作れます。";
}
