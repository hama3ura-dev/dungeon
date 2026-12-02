// 迷宮の階の一覧（上から順に）
// 新しい階を足すときは、ファイルを作ってここに1行足す

import b1f from "./b1f.js";
import b2f from "./b2f.js";
import b3f from "./b3f.js";
import b4f from "./b4f.js";
import b5f from "./b5f.js";
import b6f from "./b6f.js";

/** 階の配列（FLOORS[0] が地下1階） */
export const FLOORS = [b1f, b2f, b3f, b4f, b5f, b6f];

/** id で引けるようにしたもの */
export const MAPS = Object.fromEntries(FLOORS.map(m => [m.id, m]));
