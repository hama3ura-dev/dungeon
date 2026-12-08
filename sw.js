// サービスワーカー：ブラウザが「アプリとして 入れられる（アイコンを 作れる）」と 判断する ために 置いている。
// ファイルを 覚えておく（キャッシュ する）ことは しない。いつも ネットから 新しい ファイルを 読む
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
