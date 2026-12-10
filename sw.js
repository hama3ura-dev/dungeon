// サービスワーカー：ブラウザが「アプリとして 入れられる（アイコンを 作れる）」と 判断する ために 置いている。
// ファイルを 覚えておく（キャッシュ する）ことは しない。
// この サイトの ファイルは 読むたびに サーバーへ「変わっていないか」を 確かめる（cache: "no-cache"）。
//   → アプリを 閉じて 開き直せば、いつも 最新の ファイルで 動く（GitHub Pages の 10分の キャッシュを 待たない）
//   → 変わっていない ファイルは「変更なし（304）」の 短い 返事だけなので、読み込みは ほとんど 遅く ならない
// ネットに つながらない ときは、ブラウザに 残っている ファイルで 動かす
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin || req.headers.has("range")) return;   // ほかの サイト・音の 部分読みは ふつうに
  e.respondWith(
    fetch(req, { cache: "no-cache" }).catch(() => fetch(req, { cache: "force-cache" }))
  );
});
