// 3Dダンジョンの表示と移動
// loadMap() で階を切り替えると、壁・床・天井を作り直す。

import * as THREE from "three";
import { say } from "./ui.js";
import { CHEST_IMG } from "./chestart.js";
import { playSe } from "./bgm.js";

const NONE = 0, WALL = 1, DOOR = 2, LOCKED = 3, ONEWAY = 4, GATE = 5;
// 格子戸：壁の 位置に #。鉄の 格子だけの 戸で、閉まっていても 向こうが 見える。開くと 天井へ 上がって 通れる
//   開いている 格子戸は 階ごとに state.flags.gates に 残る（スイッチで 開け閉めする 予定）
// 一方通行の 扉：壁の 位置に 通れる 向きの 矢印（^ 北へ・> 東へ・v 南へ・< 西へ）。
//   通れる 側（矢印の 根もと）から 見ると 扉、反対側から 見ると 壁
const ARROW_DIR = { "^": 0, ">": 1, "v": 2, "<": 3 };
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];          // 北 東 南 西
const DIR_NAME = ["北", "東", "南", "西"];
// 地図の 記号：'-' '|' 壁 / 'D' 扉 / 'L' 鍵の かかった 扉（その階の 鍵で 開く）
// H は すり抜ける 壁（Hidden）：見た目も ぶつかり方も 壁と 同じ あつかいで、loadMap で 通れる 辺に 登録する
// $ は 壁の スイッチ：壁と 同じく 通れない。レバーの 絵が ある 側から 進むと main.js の onSwitch が 呼ばれる
// m は メッセージの 壁：壁と 同じく 通れない。文字の 板が ある 側から 進むと 各階の messages の 文が 出る
const edgeType = ch => (ch === "-" || ch === "|" || ch === "H" || ch === "$" || ch === "m") ? WALL : ch === "D" ? DOOR : ch === "L" ? LOCKED
  : ch === "#" ? GATE : ARROW_DIR[ch] !== undefined ? ONEWAY : NONE;
// すり抜ける 壁は 2通りで 書ける：
//   ・地図の 壁の 位置に H（両方から 通れる）
//   ・各階の secretWalls に 座標と 向き（oneWay: true で 片方からだけ 通れる。地図は ふつうの 壁 - | の まま）
const DIR_KEY = { N: 0, E: 1, S: 2, W: 3 };
// 地図の 書きまちがいの チェック用：マスの 位置・壁の 位置に 置ける 文字
const CELL_OK = /^[ SGEPZRMWX>@a-z]$/;
const EDGE_OK = /^[ \-|DLH#$m^>v<]$/;
// マスの 記号：a〜z は 宝箱（中身は 各階の chests に書く）、R は 玄室（main.js が 戦闘を 起こす。見た目は ふつうの 床）
//   E エレベーター（床に 金属の 台）／ P ダメージ床（床に 色の ついた 絵。色は 各階の damageFloor.color）
//   Z ダークゾーン（外からは 黒い かたまり。中に いると 何も 見えず、オートマップにも 残らない）
//   M メッセージの 床（床に 白い 枠。乗ると 各階の messages の 文が 出る。main.js の onMoved）
//   X 岩（マス まるごと 壁）。となりの 通路との 間は 壁の 文字が なくても 壁に なる（loadMap の sealRock）。
//     扉や ワープで 中に 入ると main.js が「いしのなかにいる」→ 全滅
//   W ワープ（見た目は ふつうの 床。乗ると 各階の warps に 書いた 場所へ 飛ぶ。別の 階へも。main.js の warpTrap）
const isChest = ch => ch >= "a" && ch <= "z";

/**
 * @param onMoved 1歩動いた・向きを変えた・階に入ったときに呼ばれる
 *                ({ map, x, y, dir, moved, visited })
 */
export function createDungeon({ onMoved, onPass, onSwitch, onMessage }) {
  /* ================= 描画の準備（全階で共通） ================= */
  const stage = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.className = "gl";
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 0.6, 4.2);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.02, 50);
  // 目の 位置：マスの まんなかより 少し うしろ（向いている 方の 反対）に 下げる。
  // まんなかだと 目の前の 壁まで 0.5マスで、スマホでは 画面が 壁で いっぱいに なるため
  const EYE_BACK = 0.2;
  /** マスの 中心（cx, cz）と 向き（ry）から カメラを 置く */
  function placeCamera(cx, cz, ry = camera.rotation.y) {
    camera.rotation.y = ry;
    camera.position.set(cx + Math.sin(ry) * EYE_BACK, 0, cz + Math.cos(ry) * EYE_BACK);
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 縦長の画面でも左右が狭くなりすぎないよう、横の視野角を 75° に保つ
    camera.fov = camera.aspect < 1
      ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(37.5)) / camera.aspect))
      : 75;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);

  /* ================= テクスチャ =================
     img/wall.png・img/door.png・img/floor.png・img/ceil.png があればそれを使い、
     なければコードで描いたドット絵を使う */
  let W = 1, H = 1;                                    // 今の階の広さ（床と天井の繰り返し回数）
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function setupTex(t, kind) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = maxAniso;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (kind === "floor" || kind === "ceil") t.repeat.set(W, H);
    t.needsUpdate = true;
    return t;
  }
  // [0] 南北向きの面 / [1] 東西向きの面（少し暗くして立体感を出す）
  const mats = {
    wall:  [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],
    door:  [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],
    lock:  [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],   // 鍵の かかった 扉
    switch_up:   [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],   // 壁の スイッチ（レバーが 上）
    switch_down: [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],   // 壁の スイッチ（レバーを おろした あと）
    wall_msg:    [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()],   // メッセージの 壁（文字を 刻んだ 石の 板）
    floor: [new THREE.MeshBasicMaterial()],
    ceil:  [new THREE.MeshBasicMaterial()],
  };
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x2a2521 });
  // 扉の まわりの れんが：扉の 絵の うち 木の 扉の 枠より 外にだけ 階の 色味を 掛ける（木の 扉は そのままの 色）
  //   枠は 絵（64×64）の x 10〜54・y 6〜下の はし。img/door.png・img/lock.png で 差し替える ときも 扉は この 中に 描く
  const frameTint = { value: new THREE.Color(0xffffff) };
  for (const m of [...mats.door, ...mats.lock]) {
    m.onBeforeCompile = sh => {
      sh.uniforms.frameTint = frameTint;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 frameTint;")
        .replace("#include <map_fragment>", `#include <map_fragment>
  if (vMapUv.x < 10.0 / 64.0 || vMapUv.x > 54.0 / 64.0 || vMapUv.y > 58.0 / 64.0) diffuseColor.rgb *= frameTint;`);
    };
  }
  function applyTex(kind, tex) {
    for (const m of mats[kind]) { m.map = tex; m.needsUpdate = true; }
  }
  const loader = new THREE.TextureLoader();
  for (const kind of Object.keys(TEX_GEN)) {
    applyTex(kind, setupTex(new THREE.CanvasTexture(TEX_GEN[kind]()), kind));
    loader.load(`img/${kind}.png`, tex => applyTex(kind, setupTex(tex, kind)), undefined, () => {});
  }
  /* 階段の 絵：下り＝床に 描いた「地下へ 降りる 石段」、上り＝天井へ 続く 石段（立体）。
     img/stairs_down.png（床の絵）・img/stairs_up.png（上り階段の 石）が あれば それを使う */
  const stairMats = {
    down:  new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    top:   new THREE.MeshBasicMaterial(),       // 段の 上の面
    front: new THREE.MeshBasicMaterial(),       // 段の 前と 横の面（暗め）
    hole:  new THREE.MeshBasicMaterial({ color: 0x030303 }),   // 上り階段の 上の 天井の 穴
  };
  const stairTex = kind => {
    const t = new THREE.CanvasTexture(STAIR_GEN[kind]());
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.anisotropy = maxAniso;
    return t;
  };
  // 宝箱：ドット絵（js/chestart.js の 閉じた 絵・開いた 絵）を いつも こちらを 向く 板（スプライト）で 出す
  const chestTex = {};
  for (const kind of ["closed", "open"]) {
    const t = loader.load(CHEST_IMG[kind]);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;         // ドットを ぼかさない
    chestTex[kind] = t;
  }

  /* 床の しかけ：エレベーターの 台・ダメージ床（床に 少し 浮かせて 貼る 板）、ダークゾーンの 黒い かたまり */
  const floorDecal = () => new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const trapMats = { elevator: floorDecal(), damage: floorDecal(), dark: new THREE.MeshBasicMaterial({ color: 0x000000 }) };
  trapMats.elevator.map = stairTex("elevator");
  trapMats.damage.map = stairTex("damage");
  loader.load("img/elevator.png", t => { trapMats.elevator.map = setupTex(t, "trap"); trapMats.elevator.needsUpdate = true; }, undefined, () => {});
  loader.load("img/damage.png", t => { trapMats.damage.map = setupTex(t, "trap"); trapMats.damage.needsUpdate = true; }, undefined, () => {});
  // メッセージの 床：白い 線の 枠だけ（中は 透明で 床が 見える）。img/message.png（背景 透明）で 差し替え
  trapMats.message = floorDecal();
  trapMats.message.map = stairTex("message");
  loader.load("img/message.png", t => { trapMats.message.map = setupTex(t, "trap"); trapMats.message.needsUpdate = true; }, undefined, () => {});
  const darkGeo = new THREE.BoxGeometry(1, 1, 1);
  // 格子戸：格子の ところだけ 絵が ある 透明な 板（両面）。img/gate.png（背景 透明）で 差し替え
  trapMats.gate = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  trapMats.gate.map = stairTex("gate");
  loader.load("img/gate.png", t => { trapMats.gate.map = setupTex(t, "trap"); trapMats.gate.needsUpdate = true; }, undefined, () => {});
  const gateGeo = new THREE.PlaneGeometry(1, 1);

  stairMats.down.map = stairTex("down");
  stairMats.top.map = stairMats.front.map = stairTex("up");
  loader.load("img/stairs_down.png", t => { stairMats.down.map = setupTex(t, "stairs"); stairMats.down.needsUpdate = true; }, undefined, () => {});
  loader.load("img/stairs_up.png", t => {
    stairMats.top.map = stairMats.front.map = setupTex(t, "stairs");
    stairMats.top.needsUpdate = stairMats.front.needsUpdate = true;
  }, undefined, () => {});

  /** 階ごとの色味：壁・扉・床・天井に色を掛ける */
  function setTint(hex) {
    const c = new THREE.Color(hex);
    mats.wall[0].color.copy(c);
    mats.wall[1].color.copy(c).multiplyScalar(0.72);
    for (const k of ["switch_up", "switch_down", "wall_msg"]) {   // スイッチ・メッセージの 壁は 壁と 同じ 色味（まわりの れんがが なじむように）
      mats[k][0].color.copy(c);
      mats[k][1].color.copy(c).multiplyScalar(0.72);
    }
    frameTint.value.copy(c);                  // 扉の まわりの れんがは 壁と 同じ 色味（木の 扉は そのまま）
    mats.door[0].color.set(0xffffff);
    mats.door[1].color.set(0xb4b0aa);
    mats.lock[0].color.set(0xffffff);
    mats.lock[1].color.set(0xb4b0aa);
    mats.floor[0].color.copy(c).lerp(new THREE.Color(0xffffff), 0.5);
    mats.ceil[0].color.copy(c).multiplyScalar(0.8);
    stairMats.down.color.copy(mats.floor[0].color);
    stairMats.top.color.copy(c).lerp(new THREE.Color(0xffffff), 0.5);
    stairMats.front.color.copy(c).multiplyScalar(0.42);
  }

  /* ================= 階の読み込み ================= */
  const T = 0.04;
  const wallGeo = new THREE.BoxGeometry(1 + T, 1, T);    // 面の順: +x,-x,+y,-y,+z,-z
  let level = new THREE.Group();
  scene.add(level);
  let map = null, L = [], start = null, goal = null, goalMesh = null;
  let locked = true;                 // この階の 鍵の かかった 扉が 閉まっているか
  let lockMeshes = [], chestMeshes = {}, openedChests = new Set();
  let secret = new Map();            // すり抜ける 壁（辺の 名前 → { x, y, d, oneWay }）
  let passed = new Set();            // 通った ことの ある 一方通行の 扉・すり抜ける 壁（辺の 名前。オートマップに 出す）
  let gateMeshes = {}, gatesOpen = new Set();   // 格子戸（辺の 名前 → 板）と 開いている 格子戸
  let switchDefs = new Map(), switchMeshes = {}, switchesOn = new Set();   // 壁の スイッチ（辺の 名前 → 決まり）・板・おろした スイッチ
  let msgWalls = new Map(), msgFloors = new Map();   // メッセージの 壁（辺の 名前 → { 4: 文, 5: 文 }）・床（"x,y" → 文）
  let warpDefs = new Map();          // ワープ（"x,y" → 各階の warps の 1行）
  const GATE_UP = 0.96;              // 開いた 格子戸の 高さ（天井の 中へ 上がり、下の はしだけ 少し 見える）
  // 壁の 板の 面4 は 南（縦の 辺では 東）の マスを 向く。マス から 見て 北・西の 壁なら 面4、南・東の 壁なら 面5
  const faceOf = d => (d === 0 || d === 3) ? 4 : 5;

  /** 階の 状態を 合わせる：locked（鍵が かかったまま か）、opened（開けた 宝箱の 文字）、passed（通った 辺）、gates（開いている 格子戸） */
  function setFloorState({ locked: lk = true, opened = [], passed: ps = [], gates = [], switches = [] } = {}) {
    setLocked(lk);
    switchesOn = new Set(switches);
    for (const k of Object.keys(switchMeshes)) paintSwitch(k);
    passed = new Set(ps);
    gatesOpen = new Set(gates);
    for (const [k, g] of Object.entries(gateMeshes)) g.position.y = g.userData.targetY = gatesOpen.has(k) ? GATE_UP : 0;
    openedChests = new Set(opened);
    for (const [ch, g] of Object.entries(chestMeshes)) g.userData.setOpen(openedChests.has(ch));
    updateHud();
  }
  /** スイッチの 板に、レバーの 向き（上・下）の 絵を 貼る。レバーの ある 側だけ スイッチの 絵、反対側は 壁 */
  function paintSwitch(key) {
    const m = switchMeshes[key], def = switchDefs.get(key);
    if (!m) return;
    const v = m.userData.vertical ? 1 : 0;
    const lever = mats[switchesOn.has(key) ? "switch_down" : "switch_up"][v], wall = mats.wall[v];
    const side = def?.face4;                       // true：面4（南／東の マス）側に レバー、false：面5 側、undefined：両側
    m.material = [edgeMat, edgeMat, edgeMat, edgeMat, side === false ? wall : lever, side === true ? wall : lever];
  }
  /** スイッチを おろした（main.js から）：絵を 下向きに */
  function setSwitchOn(key) {
    switchesOn.add(key);
    paintSwitch(key);
    updateHud();
  }

  /** 格子戸を 開ける・閉める（key：辺の 名前）。ゆっくり 上がる／下りる。スイッチから 使う */
  function setGateOpen(key, open) {
    if (open) gatesOpen.add(key); else gatesOpen.delete(key);
    const g = gateMeshes[key];
    if (g) g.userData.targetY = open ? GATE_UP : 0;
    playSe("door");
    updateHud();
  }
  function setLocked(v) {
    locked = v;
    for (const m of lockMeshes) {
      const face = mats[v ? "lock" : "door"][m.userData.vertical ? 1 : 0];
      m.material = [edgeMat, edgeMat, edgeMat, edgeMat, face, face];
    }
    if (map) updateHud();
  }
  function setChestOpened(ch) {
    openedChests.add(ch);
    chestMeshes[ch]?.userData.setOpen(true);
    updateHud();
  }

  /** 宝箱：マスの まん中の 床に 置く（いつも こちらを 向く 絵）。setOpen(true) で 開いた 絵に する */
  function chest(x, y) {
    const mat = new THREE.SpriteMaterial({ map: chestTex.closed, transparent: true, alphaTest: 0.1 });
    const s = new THREE.Sprite(mat);
    const size = 0.46;
    s.scale.set(size, size, 1);
    s.position.set(x, -0.5 + size / 2 - 0.03, y);
    s.userData.base = { x, z: y };            // マスの まん中（近すぎる ときは keepChestsAhead が 奥へ ずらす）
    s.userData.setOpen = open => { mat.map = open ? chestTex.open : chestTex.closed; mat.needsUpdate = true; };
    return s;
  }

  /* 宝箱が 目の 前 CHEST_NEAR より 近く ならない ように、向いて いる 方へ ずらす（宝箱の マスに 立つと
     目は マスの まん中から EYE_BACK しか はなれて いないので、そのままだと 画面いっぱいに 大きく 見える）。
     ずらすのは CHEST_SHIFT まで（マスの 外には 出さない） */
  const CHEST_NEAR = 0.62, CHEST_SHIFT = 0.42;
  function keepChestsAhead() {
    const fx = -Math.sin(camera.rotation.y), fz = -Math.cos(camera.rotation.y);   // 向いて いる 方
    for (const c of Object.values(chestMeshes)) {
      const { x, z } = c.userData.base;
      const ahead = (x - camera.position.x) * fx + (z - camera.position.z) * fz;
      const d = Math.min(CHEST_SHIFT, Math.max(0, CHEST_NEAR - ahead));
      c.position.x = x + fx * d;
      c.position.z = z + fz * d;
    }
  }

  const cellAt = (x, y) => L[2*y+1][2*x+1];
  /* 座標：中では 地図の 文字の 行の 順（いちばん 上の 行が 0）で 数え、外（画面の X・Y、各階の アトリビュートエリア、main.js）とは
     y を 上下 さかさに して やりとりする（外の y は いちばん 下（南）の 行が 0、北へ 行くほど 大きい）。x は 同じ（西が 0） */
  const flipY = y => H - 1 - y;
  function edge(x, y, d) {
    if (d === 0) return edgeType(L[2*y][2*x+1]);
    if (d === 1) return edgeType(L[2*y+1][2*x+2]);
    if (d === 2) return edgeType(L[2*y+2][2*x+1]);
    return edgeType(L[2*y+1][2*x]);
  }
  /** 辺の 記号（そのままの 文字） */
  function edgeChar(x, y, d) {
    return d === 0 ? L[2*y][2*x+1] : d === 1 ? L[2*y+1][2*x+2] : d === 2 ? L[2*y+2][2*x+1] : L[2*y+1][2*x];
  }
  /** 辺の 名前（両側の どちらの マスから 見ても 同じ）："h:x:yy" 横の 辺／"v:xx:y" 縦の 辺 */
  function edgeKey(x, y, d) {
    return d === 0 ? `h:${x}:${y}` : d === 2 ? `h:${x}:${y + 1}` : d === 1 ? `v:${x + 1}:${y}` : `v:${x}:${y}`;
  }
  /** すり抜ける 壁を (x, y) から 向き d へ 通れるか（oneWay なら 書いた マスからだけ） */
  function secretOk(x, y, d) {
    const s = secret.get(edgeKey(x, y, d));
    return !!s && (!s.oneWay || (s.x === x && s.y === y && s.d === d));
  }
  /** 地図の 書きまちがいを ブラウザの コンソールに 出す（壁の 文字を マスの 位置に 置いた など。ゲームは そのまま 動く） */
  function checkLayout(id) {
    const bad = [];
    for (let r = 0; r < L.length; r++) for (let c = 0; c < L[r].length; c++) {
      const ch = L[r][c];
      if (r % 2 === 1 && c % 2 === 1) {
        if (!CELL_OK.test(ch)) bad.push(`マス (${(c - 1) / 2},${flipY((r - 1) / 2)}) に "${ch}"（マスに 置けない 文字）`);
      } else if (r % 2 !== c % 2) {
        if (!EDGE_OK.test(ch)) bad.push(`壁の 位置（${r + 1}行目 ${c + 1}文字目）に "${ch}"（壁の 位置に 置けない 文字）`);
      }
    }
    if (map.layout.some(l => l.length !== map.layout[0].length)) bad.push("行の 長さが そろっていない");
    if (bad.length) console.warn(`地図の 書きまちがい（${id}）\n` + bad.join("\n"));
  }
  /** 岩（X）の マスと、となりの 岩でない マスとの 間が 空いていたら 壁に する（扉などは そのまま。通ると 岩の 中へ） */
  function sealRock() {
    const R = L.map(l => [...l]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (cellAt(x, y) !== "X") continue;
      const r = 2 * y + 1, c = 2 * x + 1;
      const sides = [[r - 1, c, x, y - 1, "-"], [r, c + 1, x + 1, y, "|"], [r + 1, c, x, y + 1, "-"], [r, c - 1, x - 1, y, "|"]];
      for (const [er, ec, nx, ny, wall] of sides) {
        const inside = nx >= 0 && ny >= 0 && nx < W && ny < H;
        if (R[er][ec] === " " && !(inside && cellAt(nx, ny) === "X")) R[er][ec] = wall;
      }
    }
    L = R.map(a => a.join(""));
  }
  function findCell(ch) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cellAt(x, y) === ch) return { x, y };
    return null;
  }

  /** 階段の 向き：壁に 向かって 上る（下る）。反対側が 通路に なっている 壁を 選ぶ */
  function stairDir(c) {
    for (let d = 0; d < 4; d++) if (edge(c.x, c.y, d) === WALL && edge(c.x, c.y, (d + 2) % 4) !== WALL) return d;
    for (let d = 0; d < 4; d++) if (edge(c.x, c.y, d) === WALL) return d;
    return 0;
  }

  /* 階段は「北（-z）へ 向かって 上る・下る」形で 作り、向き d に 回す */
  const turn = d => -d * Math.PI / 2;

  /** 下り階段：床に 描いた 石段の 絵（手前が 入り口、奥へ 行くほど 深く 暗い） */
  function downStairs(c, d) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), stairMats.down);
    m.rotation.order = "YXZ";
    m.rotation.set(-Math.PI / 2, turn(d), 0);
    m.position.set(c.x, -0.5, c.y);
    return m;
  }

  /** 上り階段：マスの 奥半分に 石段を 積み、天井の 穴へ 続く */
  function upStairs(c, d) {
    const g = new THREE.Group();
    const N = 8, front = 0.02, back = -0.48, w = 0.9;
    const step = (front - back) / N;
    for (let i = 0; i < N; i++) {
      const zf = front - i * step, hgt = (i + 1) / N;
      const box = new THREE.BoxGeometry(w, hgt, zf - back);
      const f = stairMats.front, t = stairMats.top;
      const mesh = new THREE.Mesh(box, [f, f, t, f, f, f]);      // 面の順: +x,-x,+y,-y,+z,-z
      mesh.position.set(0, -0.5 + hgt / 2, (zf + back) / 2);
      g.add(mesh);
    }
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), stairMats.hole);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, 0.497, -0.23);
    g.add(hole);
    g.rotation.y = turn(d);
    g.position.set(c.x, 0, c.y);
    return g;
  }

  /**
   * 階を読み込んで、その階に立つ
   * @param pos { at: "S" | ">" } その記号のマスに立つ / { x, y, dir } その位置 / 省略で S
   */
  function loadMap(m, pos, visitedList) {
    map = m;
    H = (m.layout.length - 1) / 2;
    W = (m.layout[0].length - 1) / 2;
    L = m.layout.map(l => l.padEnd(2 * W + 1, " "));
    checkLayout(m.id);
    sealRock();
    start = findCell("S") ?? { x: 0, y: 0 };
    goal = findCell("G");

    // 前の階の物を片付ける
    scene.remove(level);
    level.traverse(o => { if (o.geometry && o.geometry !== wallGeo && o.geometry !== darkGeo && o.geometry !== gateGeo) o.geometry.dispose(); });
    level = new THREE.Group();
    scene.add(level);

    // 壁と扉（鍵の かかった 扉は あとで 見た目を 切りかえられるように 覚えておく）
    // 壁の スイッチ（地図の $ と、各階の switches：{ x, y, dir, opens: [{ x, y, dir }] }）
    //   x・y・dir：レバーの ある マスと、その マスから 見た 壁の 向き。opens：開ける 格子戸（#）の 場所
    switchDefs = new Map();
    switchMeshes = {};
    for (const s of m.switches ?? []) {
      const d = DIR_KEY[s.dir];
      if (d === undefined || edgeChar(s.x, flipY(s.y), d) !== "$") { console.warn("switches：地図の $ が ない 場所", s); continue; }
      const opens = [];
      for (const o of s.opens ?? []) {
        const od = DIR_KEY[o.dir];
        if (od === undefined || edgeChar(o.x, flipY(o.y), od) !== "#") { console.warn("switches の opens：地図の # が ない 場所", o); continue; }
        opens.push(edgeKey(o.x, flipY(o.y), od));
      }
      // 面4 は 南（縦の 辺では 東）の マスを 向く。北の 壁・西の 壁に ある スイッチは、その マスから 見て 面4
      switchDefs.set(edgeKey(s.x, flipY(s.y), d), { face4: d === 0 || d === 3, opens, text: s.text });
    }
    // メッセージ（各階の messages）：dir が ない ＝ 床の M、dir が ある ＝ 壁の m（その マスから dir の 壁を 見ると 読める）
    msgWalls = new Map();
    msgFloors = new Map();
    for (const s of m.messages ?? []) {
      if (s.dir == null) {
        if (cellAt(s.x, flipY(s.y)) !== "M") { console.warn("messages：地図の M が ない マス", s); continue; }
        msgFloors.set(`${s.x},${flipY(s.y)}`, s.text ?? "");
        continue;
      }
      const d = DIR_KEY[s.dir];
      if (d === undefined || edgeChar(s.x, flipY(s.y), d) !== "m") { console.warn("messages：地図の m が ない 場所", s); continue; }
      const k = edgeKey(s.x, flipY(s.y), d);
      if (!msgWalls.has(k)) msgWalls.set(k, {});
      msgWalls.get(k)[faceOf(d)] = s.text ?? "";
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (cellAt(x, y) === "M" && !msgFloors.has(`${x},${y}`)) console.warn(`messages：(${x},${flipY(y)}) の M の 文が ない`);
    // ワープ（各階の warps：{ x, y, to: { map, x, y, dir }, text }）。飛ぶ 先の 階と 場所は main.js が たしかめる
    warpDefs = new Map();
    for (const w of m.warps ?? []) {
      if (cellAt(w.x, flipY(w.y)) !== "W") { console.warn("warps：地図の W が ない マス", w); continue; }
      if (!w.to || w.to.x == null || w.to.y == null) { console.warn("warps：飛ぶ 先（to の x・y）が ない", w); continue; }
      warpDefs.set(`${w.x},${flipY(w.y)}`, w);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (cellAt(x, y) === "W" && !warpDefs.has(`${x},${y}`)) console.warn(`warps：(${x},${flipY(y)}) の W の 飛ぶ 先が ない`);
    lockMeshes = [];
    gateMeshes = {};
    function addEdge(type, x, z, vertical, ch, key) {
      if (type === GATE) {
        // 格子戸：格子の 絵だけの 透明な 板。開いていれば 天井へ 上げておく
        const g = new THREE.Mesh(gateGeo, trapMats.gate);
        g.position.set(x, gatesOpen.has(key) ? GATE_UP : 0, z);
        g.userData.targetY = g.position.y;
        if (vertical) g.rotation.y = Math.PI / 2;
        gateMeshes[key] = g;
        level.add(g);
        return;
      }
      const kind = type === DOOR ? "door" : type === LOCKED ? (locked ? "lock" : "door") : "wall";
      const face = mats[kind][vertical ? 1 : 0];
      // 面の 4番目（+z）は 南の マス（縦の 辺では 回すので 東の マス）を、5番目（-z）は 北（西）の マスを 向く
      let f4 = face, f5 = face;
      if (type === ONEWAY) {
        // 一方通行の 扉：通れる 側（矢印の 根もと）に 扉の 絵、反対側に 壁の 絵
        const door = mats.door[vertical ? 1 : 0], wall = mats.wall[vertical ? 1 : 0];
        const fromSouthOrEast = ch === "^" || ch === "<";
        f4 = fromSouthOrEast ? door : wall;
        f5 = fromSouthOrEast ? wall : door;
      }
      if (ch === "m") {
        // メッセージの 壁：文の ある 側だけ 文字の 板の 絵（messages に 書いていない 側は ふつうの 壁）
        const def = msgWalls.get(key), plate = mats.wall_msg[vertical ? 1 : 0];
        if (def?.[4] != null) f4 = plate;
        if (def?.[5] != null) f5 = plate;
      }
      const mesh = new THREE.Mesh(wallGeo, [edgeMat, edgeMat, edgeMat, edgeMat, f4, f5]);
      mesh.position.set(x, 0, z);
      if (vertical) mesh.rotation.y = Math.PI / 2;
      if (type === LOCKED) { mesh.userData.vertical = vertical; lockMeshes.push(mesh); }
      if (ch === "$") { mesh.userData.vertical = vertical; switchMeshes[key] = mesh; paintSwitch(key); }
      level.add(mesh);
    }
    for (let yy = 0; yy <= H; yy++) for (let x = 0; x < W; x++) {
      const t = edgeType(L[2*yy][2*x+1]);
      if (t) addEdge(t, x, yy - 0.5, false, L[2*yy][2*x+1], `h:${x}:${yy}`);
    }
    for (let y = 0; y < H; y++) for (let xx = 0; xx <= W; xx++) {
      const t = edgeType(L[2*y+1][2*xx]);
      if (t) addEdge(t, xx - 0.5, y, true, L[2*y+1][2*xx], `v:${xx}:${y}`);
    }

    // すり抜ける 壁（各階の secretWalls：{ x, y, dir: "N"|"E"|"S"|"W", oneWay }）。見た目は ふつうの 壁の まま
    secret = new Map();
    // 地図の H（両方から 通れる）
    for (let yy = 0; yy <= H; yy++) for (let x = 0; x < W; x++)
      if (L[2*yy][2*x+1] === "H") secret.set(`h:${x}:${yy}`, { oneWay: false });
    for (let y = 0; y < H; y++) for (let xx = 0; xx <= W; xx++)
      if (L[2*y+1][2*xx] === "H") secret.set(`v:${xx}:${y}`, { oneWay: false });
    // 表の secretWalls（片方からだけ 通れる 壁も 書ける）
    for (const s of m.secretWalls ?? []) {
      const d = DIR_KEY[s.dir];
      if (d === undefined || edge(s.x, flipY(s.y), d) !== WALL) { console.warn("secretWalls：壁の ない 場所", s); continue; }
      secret.set(edgeKey(s.x, flipY(s.y), d), { x: s.x, y: flipY(s.y), d, oneWay: !!s.oneWay });
    }

    // 床と天井
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mats.floor[0]);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2 - 0.5, -0.5, H / 2 - 0.5);
    level.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mats.ceil[0]);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(W / 2 - 0.5, 0.5, H / 2 - 0.5);
    level.add(ceil);
    for (const kind of ["floor", "ceil"]) mats[kind][0].map?.repeat.set(W, H);

    // 階段（S 下り＝床に 地下へ 降りる 石段の 絵、> 上り＝天井へ 続く 石段）と 藍の部屋の 光の玉
    const down = findCell("S"), up = findCell(">");
    if (down) level.add(downStairs(down, stairDir(down)));
    if (up) level.add(upStairs(up, stairDir(up)));

    // 宝箱
    chestMeshes = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = cellAt(x, y);
      if (!isChest(ch)) continue;
      const c = chest(x, y);
      chestMeshes[ch] = c;
      level.add(c);
    }
    // 床の しかけ：E エレベーター・P ダメージ床（床の 絵）、Z ダークゾーン（黒い かたまり）
    trapMats.damage.color.set(m.damageFloor?.color ?? 0xc04a30);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = cellAt(x, y);
      if (ch === "E" || ch === "P") {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), ch === "E" ? trapMats.elevator : trapMats.damage);
        d.rotation.x = -Math.PI / 2;
        d.position.set(x, -0.5, y);
        level.add(d);
      } else if (ch === "M") {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), trapMats.message);
        d.rotation.x = -Math.PI / 2;
        d.position.set(x, -0.5, y);
        level.add(d);
      } else if (ch === "Z") {
        const b = new THREE.Mesh(darkGeo, trapMats.dark);
        b.position.set(x, 0, y);
        level.add(b);
      }
    }
    goalMesh = null;
    if (goal) {
      goalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.12),
        new THREE.MeshBasicMaterial({ color: 0xffd75a, fog: false }));
      goalMesh.position.set(goal.x, -0.05, goal.y);
      level.add(goalMesh);
    }

    setTint(m.wallTint ?? 0xffffff);
    baseFar = m.fogFar ?? 4.2;
    applyFog();
    document.getElementById("floor").textContent = m.name;
    setPos(pos, visitedList);
  }

  /* ================= 見える 遠さ（霧） =================
     ふだんは 約4マス先で 真っ暗に なる。ほしあかりのランタン などで sight マス だけ 先まで 見える */
  let baseFar = 4.2, sightBonus = 0, inDark = false;
  // ダークゾーン（Z）の 中では 霧を 目の前まで 寄せて、何も 見えなく する
  function applyFog() {
    // 目を うしろに 下げた ぶん（EYE_BACK）霧も 遠くに して、見える マス数は 変えない
    scene.fog.near = inDark ? 0 : 0.6 + EYE_BACK;
    scene.fog.far = inDark ? 0.01 : baseFar + sightBonus + EYE_BACK;
  }
  function checkDark() {
    const d = map ? cellAt(px, py) === "Z" : false;
    if (d !== inDark) { inDark = d; applyFog(); }
  }
  function setSight(n) { sightBonus = Math.max(0, n || 0); applyFog(); }

  /* ================= プレイヤーと移動 ================= */
  let px = 0, py = 0, dir = 0, yaw = 0;
  let seen = new Set();
  const visit = (x, y) => { if (cellAt(x, y) !== "X") seen.add(x + "," + y); };   // 岩の 中は 地図に 残らない（ダークゾーンは 灰色の ■で 残る）
  let anim = null, queued = null, paused = false;
  const MOVE_MS = 200, TURN_MS = 160, BUMP_MS = 180;
  const ease = t => t * t * (3 - 2 * t);

  function setPos(p, visitedList) {
    let cell = null, d = map.startDir ?? 0;
    if (p?.at) cell = findCell(p.at);
    else if (p && p.x != null) { cell = { x: p.x, y: flipY(p.y) }; d = p.dir ?? d; }
    if (p?.dir != null) d = p.dir;
    cell ??= start;
    // 階段に着いたとき、壁の方を向いていたら通路の方へ向き直す
    if (p?.dir == null) {
      for (let i = 0; i < 4 && edge(cell.x, cell.y, d) === WALL; i++) d = (d + 1) % 4;
    }
    px = cell.x; py = cell.y; dir = d;
    yaw = -dir * Math.PI / 2;
    if (visitedList) seen = new Set(visitedList);
    visit(px, py);
    checkDark();
    anim = null; queued = null;
    placeCamera(px, py, yaw);
    updateHud();
    notify(false);
  }

  function notify(moved) {
    onMoved?.({ map: map.id, x: px, y: flipY(py), dir, moved, visited: [...seen] });
  }

  /**
   * 前の マスへ 下がる（向きは そのまま。玄室から 逃げたとき 扉の 前に もどる）。
   * 下がった 先の マスの できごと（戦闘・階段・宝箱）は 起こさない
   */
  function retreat(x, y) {
    if (!map) return;
    y = flipY(y);
    queued = null;
    anim = { type: "move", fx: px, fy: py, tx: x, ty: y, t0: performance.now(), dur: MOVE_MS, quiet: true };
    px = x; py = y; visit(px, py);
    checkDark();
    updateHud();
  }

  /** 一方通行の 扉・すり抜ける 壁を 通った：オートマップに 出す（矢印・灰色の 線）。main.js が セーブに 残す */
  function markPassed(key) {
    if (passed.has(key)) return;
    passed.add(key);
    onPass?.({ map: map.id, passed: [...passed] });
  }

  function act(a) {
    if (paused || !map || bigOpen) return;            // 大きな 地図を 見ている 間は 動かない
    if (anim) { queued = a; return; }
    doAction(a);
  }

  function doAction(a) {
    const now = performance.now();
    if (a === "left" || a === "right") {
      const from = yaw;
      if (a === "left") { dir = (dir + 3) % 4; yaw += Math.PI / 2; }
      else              { dir = (dir + 1) % 4; yaw -= Math.PI / 2; }
      anim = { type: "turn", from, to: yaw, t0: now, dur: TURN_MS };
    } else {
      const md = a === "fwd" ? dir : a === "back" ? (dir + 2) % 4 : a === "sl" ? (dir + 3) % 4 : (dir + 1) % 4;
      const e = edge(px, py, md);
      const nx = px + DX[md], ny = py + DY[md];
      const slip = e === WALL && secretOk(px, py, md);                          // すり抜ける 壁
      const oneWayOk = e === ONEWAY && ARROW_DIR[edgeChar(px, py, md)] === md;  // 一方通行の 扉を 通れる 向き
      const gateShut = e === GATE && !gatesOpen.has(edgeKey(px, py, md));        // 閉まっている 格子戸
      if ((e === WALL && !slip) || (e === ONEWAY && !oneWayOk) || (e === LOCKED && locked) || gateShut
          || nx < 0 || ny < 0 || nx >= W || ny >= H) {
        anim = { type: "bump", d: md, t0: now, dur: BUMP_MS };
        // 一方通行の 扉は、通れない 側からは ふつうの 壁と 同じ（見た目も 壁）
        const sw = edgeChar(px, py, md) === "$" ? edgeKey(px, py, md) : null;
        const def = sw && switchDefs.get(sw);
        const leverHere = sw && (def?.face4 === undefined || def.face4 === (md === 0 || md === 3));   // レバーの ある 側から 進んだか
        // メッセージの 壁：文の ある 側から 進んだら 文を 出す（読んだ 印を オートマップに）
        const mk = edgeChar(px, py, md) === "m" ? edgeKey(px, py, md) : null;
        const msg = mk && msgWalls.get(mk)?.[faceOf(md)];
        if (msg != null) { onMessage?.({ map: map.id, text: msg }); markPassed(`m:${mk}:${faceOf(md)}`); }
        else if (leverHere) onSwitch?.({ map: map.id, key: sw, on: switchesOn.has(sw), opens: def?.opens ?? [], text: def?.text });
        else if (gateShut) say("格子戸が 閉まっている。向こうは 見えるのに 通れない……", 2400);
        else say(e === LOCKED ? "扉に 鍵が かかっている。この階の どこかに 鍵が あるはずだ。" : "壁にぶつかった。", e === LOCKED ? 2600 : undefined);
      } else {
        anim = { type: "move", fx: px, fy: py, tx: nx, ty: ny, t0: now, dur: MOVE_MS };
        if (e === DOOR || e === LOCKED || e === ONEWAY) playSe("door");   // 扉を け破る「バタン」
        // 一方通行の 扉も ふつうの 扉と 同じ 文（玄室から にげて 1マス もどる ときに つじつまが 合うように、特別な 知らせは 出さない）
        if (e === DOOR || e === ONEWAY) say("扉をくぐった。");
        if (e === LOCKED) say("鍵の あいた 扉を くぐった。");
        if (slip) say("壁を すり抜けた！", 1800);
        if (e === ONEWAY || slip) markPassed(edgeKey(px, py, md));
        px = nx; py = ny; visit(px, py);
        checkDark();
      }
    }
    updateHud();
  }

  function tick() {
    if (goalMesh) goalMesh.rotation.y += 0.02;
    // 格子戸：開け閉めの とき ゆっくり 上がる・下りる（約 0.8秒）
    for (const g of Object.values(gateMeshes)) {
      const t = g.userData.targetY;
      if (g.position.y !== t) g.position.y = Math.abs(t - g.position.y) < 0.02 ? t : g.position.y + Math.sign(t - g.position.y) * 0.02;
    }
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.t0) / anim.dur);
      const k = ease(t);
      // 回る ときは マスの 中心の まわりを 回る（目が うしろに 下がって いるため）
      if (anim.type === "turn") placeCamera(px, py, anim.from + (anim.to - anim.from) * k);
      if (anim.type === "move") placeCamera(anim.fx + (anim.tx - anim.fx) * k, anim.fy + (anim.ty - anim.fy) * k);
      if (anim.type === "bump") {
        const o = Math.sin(t * Math.PI) * 0.12;
        placeCamera(px + DX[anim.d] * o, py + DY[anim.d] * o);
      }
      if (t >= 1) {
        const done = anim;
        anim = null;
        // 動き終わってから main.js に知らせる（ここで戦闘や階段が始まると paused になる）
        if (done.type !== "bump") notify(done.type === "move" && !done.quiet);   // quiet（retreat）は 場所だけ 知らせる
        if (queued && !paused) { const q = queued; queued = null; doAction(q); }
        else queued = null;
      }
    }
    keepChestsAhead();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);

  /* ================= HUD とオートマップ ================= */
  const posEl = document.getElementById("pos");
  const mm = document.getElementById("minimap");
  const mg = mm.getContext("2d");

  /**
   * 地図を 描く（右上の 小さな 地図と、地図ボタンの 大きな 地図で 共通）。
   * g：描く canvas の context、S：canvas の 一辺（ピクセル）、big：大きな 地図なら true（まだ 行っていない 所も うすく 見せる）
   */
  function drawMap(g, S, big = false) {
    const pad = big ? Math.round(S * 0.03) : 4;
    const cs = Math.floor((S - pad * 2) / Math.max(W, H));
    const ox = Math.floor((S - cs * W) / 2), oy = Math.floor((S - cs * H) / 2);
    const wallW = Math.max(2, cs / 12), doorW = Math.max(3, cs / 8);
    g.clearRect(0, 0, S, S);
    if (big) {                                         // 階の 広さが わかるように、行っていない マスも うすい 格子で
      g.fillStyle = "#1c1814";
      g.fillRect(ox, oy, cs * W, cs * H);
      g.strokeStyle = "#2a2520"; g.lineWidth = 1;
      for (let i = 0; i <= W; i++) { g.beginPath(); g.moveTo(ox + i * cs, oy); g.lineTo(ox + i * cs, oy + cs * H); g.stroke(); }
      for (let i = 0; i <= H; i++) { g.beginPath(); g.moveTo(ox, oy + i * cs); g.lineTo(ox + cs * W, oy + i * cs); g.stroke(); }
    }
    const arrows = [], marks = [];
    for (const key of seen) {
      const [x, y] = key.split(",").map(Number);
      const X = ox + x * cs, Y = oy + y * cs;
      const ch = cellAt(x, y);
      g.fillStyle = ch === "S" ? "#2f4a6a" : ch === ">" ? "#2f5a38" : ch === "G" ? "#6b5520"
        : ch === "E" ? "#4a4f6e" : ch === "P" ? "#6a2a24" : "#3b342b";      // E エレベーター・P ダメージ床
      g.fillRect(X, Y, cs, cs);
      if (ch === "Z") {                                // ダークゾーン：踏んだ マスに 灰色の ■
        const s = Math.max(4, Math.round(cs * 0.7));
        g.fillStyle = "#7a7772";
        g.fillRect(X + (cs - s) / 2, Y + (cs - s) / 2, s, s);
      }
      if (isChest(ch)) {                               // 宝箱：金色の 四角（開けたら 灰色）
        const s = Math.max(3, Math.round(cs * 0.44));
        g.fillStyle = openedChests.has(ch) ? "#6b645a" : "#f2c14e";
        g.fillRect(X + (cs - s) / 2, Y + (cs - s) / 2, s, s);
      }
      if (big && (ch === "S" || ch === ">" || ch === "G" || ch === "E")) {   // 階段などに 文字
        g.fillStyle = "#e9e0cf"; g.font = `${Math.round(cs * 0.5)}px sans-serif`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(ch === "S" ? "下" : ch === ">" ? "上" : ch === "E" ? "昇" : "藍", X + cs / 2, Y + cs / 2 + 1);
      }
      if (ch === "M" || ch === "W") {                  // メッセージの 床 M・ワープ W：踏んだ マスに 文字（小さな 地図にも）
        g.fillStyle = ch === "M" ? "#f4f0e6" : "#b48cff"; g.font = `bold ${Math.max(7, Math.round(cs * 0.62))}px sans-serif`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(ch, X + cs / 2, Y + cs / 2 + 1);
      }
      const segs = [[X, Y, X + cs, Y], [X + cs, Y, X + cs, Y + cs], [X, Y + cs, X + cs, Y + cs], [X, Y, X, Y + cs]];
      for (let d = 0; d < 4; d++) {
        const e = edge(x, y, d);
        if (!e) continue;
        const [x1, y1, x2, y2] = segs[d];
        const key = edgeKey(x, y, d);
        let look = e === WALL ? "wall" : e === LOCKED && locked ? "lock" : "door";
        if (e === WALL && secret.has(key) && passed.has(key)) look = "slip";     // 通った すり抜ける 壁は 灰色の 線
        if (e === GATE) look = gatesOpen.has(key) ? "gateOpen" : "gate";         // 格子戸：青みの 鉄色の 点線（開くと うすい 点線）
        if (e === ONEWAY) {
          // 一方通行の 扉：通ったら 扉＋矢印。まだなら 見た目どおり（通れる 側の マスに 行っていれば 扉、でなければ 壁）
          const ad = ARROW_DIR[edgeChar(x, y, d)];
          const fromHere = ad === d;
          const fromCellSeen = fromHere || seen.has(`${x + DX[d]},${y + DY[d]}`);
          look = passed.has(key) ? "door" : fromCellSeen ? "door" : "wall";
          if (passed.has(key)) arrows.push([(x1 + x2) / 2, (y1 + y2) / 2, ad]);
        }
        // 壁の スイッチ：レバーの ある 側の マスに 行っていれば、壁の 内がわに 小さな 印（上＝金色、おろした あと＝灰色）
        if (edgeChar(x, y, d) === "$") {
          const def = switchDefs.get(key);
          if (def?.face4 === undefined || def.face4 === (d === 0 || d === 3)) {
            const s = Math.max(3, Math.round(cs * 0.22)), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            marks.push([mx - DX[d] * s * 0.9 - s / 2, my - DY[d] * s * 0.9 - s / 2, s, switchesOn.has(key) ? "#8a847a" : "#e0b84a"]);
          }
        }
        // メッセージの 壁：読んだ ことの ある 側に 白い 印
        if (edgeChar(x, y, d) === "m" && passed.has(`m:${key}:${faceOf(d)}`)) {
          const s = Math.max(3, Math.round(cs * 0.22)), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          marks.push([mx - DX[d] * s * 0.9 - s / 2, my - DY[d] * s * 0.9 - s / 2, s, "#f4f0e6"]);
        }
        g.strokeStyle = { wall: "#e9e0cf", lock: "#ff5a4a", door: "#e7a650", slip: "#7d776d", gate: "#8fb0d0", gateOpen: "#4a5a6a" }[look];
        g.lineWidth = look === "wall" || look === "slip" ? wallW : doorW;
        if (look === "gate" || look === "gateOpen") g.setLineDash([Math.max(2, cs / 8), Math.max(2, cs / 10)]);
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.setLineDash([]);
      }
    }
    for (const [mx, my, s, color] of marks) { g.fillStyle = color; g.fillRect(mx, my, s, s); }
    // 通った 一方通行の 扉の 矢印（となりの マスの 色で 隠れないよう 最後に 描く）
    const ar = Math.max(3, cs * 0.24);
    g.fillStyle = "#ffd27a";
    for (const [mx, my, d] of arrows) {
      const a = d * Math.PI / 2;
      g.beginPath();
      g.moveTo(mx + Math.sin(a) * ar, my - Math.cos(a) * ar);
      g.lineTo(mx + Math.sin(a + 2.3) * ar, my - Math.cos(a + 2.3) * ar);
      g.lineTo(mx + Math.sin(a - 2.3) * ar, my - Math.cos(a - 2.3) * ar);
      g.closePath(); g.fill();
    }
    if (inDark) return;                                // ダークゾーンの 中では 自分の 位置も 出さない
    const cx = ox + (px + 0.5) * cs, cy = oy + (py + 0.5) * cs, r = Math.max(3, cs * 0.34);
    const a = dir * Math.PI / 2;
    g.fillStyle = "#ff6b4a";
    g.beginPath();
    g.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
    g.lineTo(cx + Math.sin(a + 2.5) * r, cy - Math.cos(a + 2.5) * r);
    g.lineTo(cx + Math.sin(a - 2.5) * r, cy - Math.cos(a - 2.5) * r);
    g.closePath(); g.fill();
  }
  const drawMinimap = () => drawMap(mg, mm.width);

  /* ---------- 大きな 地図（地図ボタン・Space・M キー）。画面いっぱいに 広げて 見る ---------- */
  const big = document.getElementById("bigmap");
  const bc = big.querySelector("canvas"), bg = bc.getContext("2d");
  let bigOpen = false;
  function openBigMap() {
    if (!map) return;
    big.hidden = false;
    bigOpen = true;
    queued = null;
    big.querySelector(".bm-title").textContent = map.name;
    // 入る 大きさ（凡例と 説明の ぶんを 引く）。くっきり 見えるよう 画面の 解像度で 描く
    const room = Math.max(120, Math.min(big.clientWidth - 20, big.clientHeight - 110));
    const dpr = Math.min(devicePixelRatio || 1, 3);
    bc.style.width = bc.style.height = `${room}px`;
    bc.width = bc.height = Math.round(room * dpr);
    drawMap(bg, bc.width, true);
  }
  function closeBigMap() { big.hidden = true; bigOpen = false; }
  big.addEventListener("click", closeBigMap);

  function updateHud() {
    // ダークゾーンの 中では 場所も 向きも わからない
    posEl.innerHTML = inDark ? `X:？ Y:？　<span class="facing">まっくら</span>`
      : `X:${px} Y:${flipY(py)}　<span class="facing">${DIR_NAME[dir]}向き</span>`;
    drawMinimap();
  }

  /* ================= 画面の移動ボタン ================= */
  for (const b of document.querySelectorAll(".pad button")) {
    let timer = 0;
    const stop = () => { clearInterval(timer); b.classList.remove("on"); };
    b.addEventListener("pointerdown", ev => {
      ev.preventDefault();
      b.setPointerCapture?.(ev.pointerId);
      b.classList.add("on");
      act(b.dataset.act);
      clearInterval(timer);
      timer = setInterval(() => act(b.dataset.act), 230);
    });
    b.addEventListener("pointerup", stop);
    b.addEventListener("pointercancel", stop);
    b.addEventListener("lostpointercapture", stop);
  }

  return {
    loadMap,
    act,
    retreat,            // 前の マスへ 下がる（できごとは 起こさない）
    setSight,           // 景色が 何マス 先まで 余分に 見えるか（ほしあかりのランタン）
    cellAt: (x, y) => cellAt(x, flipY(y)),
    floorMessage: (x, y) => msgFloors.get(`${x},${flipY(y)}`),   // メッセージの 床（M）の 文（各階の messages）
    warpAt: (x, y) => warpDefs.get(`${x},${flipY(y)}`),          // ワープ（W）の 決まり（各階の warps）
    // 同じ 階の 中で 飛ぶ（ワープ）。飛んだ 先の マスは 地図に 残る。先の マスの できごとは 起こさない
    warp(x, y, d) { setPos({ x, y, dir: d }); },
    setPaused(v) { paused = v; queued = null; },
    setRendering(on) { renderer.setAnimationLoop(on ? tick : null); },
    setGoalVisible(v) { if (goalMesh) goalMesh.visible = v; },
    toggleMap() { bigOpen ? closeBigMap() : openBigMap(); },   // 大きな 地図を 開く・とじる
    closeMap: closeBigMap,
    mapOpen: () => bigOpen,
    setFloorState,      // 階に 入ったとき：鍵と 開けた 宝箱の 状態を 合わせる
    setLocked,          // 鍵を 手に入れたら false
    setChestOpened,     // 宝箱を 開けたら その文字
    setGateOpen,        // 格子戸を 開ける・閉める（辺の 名前, true/false）。スイッチから 使う
    setSwitchOn,        // 壁の スイッチを おろした 絵に する（辺の 名前）
  };
}

/* ================= 初期テクスチャ（コードで描くドット絵） ================= */
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeCanvas(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  draw(c.getContext("2d"));
  return c;
}
function grain(g, r, amt) {
  const img = g.getImageData(0, 0, 64, 64), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i+1] += n; d[i+2] += n;
  }
  g.putImageData(img, 0, 0);
}
function drawBricks(g, r) {
  g.fillStyle = "#2a2521"; g.fillRect(0, 0, 64, 64);
  for (let row = 0; row < 8; row++) {
    const y = row * 8, off = row % 2 ? 8 : 0;
    for (let bx = -16; bx < 64; bx += 16) {
      const v = 92 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${v+14},${v},${v-12})`;
      g.fillRect(bx + off + 1, y + 1, 14, 6);
      g.fillStyle = "rgba(255,240,220,.12)"; g.fillRect(bx + off + 1, y + 1, 14, 1);
      g.fillStyle = "rgba(0,0,0,.25)";       g.fillRect(bx + off + 1, y + 6, 14, 1);
    }
  }
}
/* 階段の 絵（128×128）。下り：絵の 下が 入り口、上へ 行くほど 深く 暗い */
function makeCanvas128(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  draw(g);
  return c;
}
function grainRect(g, r, amt, x, y, w, h) {
  const img = g.getImageData(x, y, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i+1] += n; d[i+2] += n;
  }
  g.putImageData(img, x, y);
}
const STAIR_GEN = {
  down: () => makeCanvas128(g => {
    const r = rng(41);
    // まわりの 石の ふち（石を 並べた 枠）
    g.fillStyle = "#1c1916"; g.fillRect(0, 0, 128, 128);
    const stone = (x, y, w, h) => {
      const v = 96 + Math.floor(r() * 26);
      g.fillStyle = `rgb(${v+8},${v+2},${v-8})`; g.fillRect(x + 1, y + 1, w - 2, h - 2);
      g.fillStyle = "rgba(255,240,220,.16)"; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + 1, y + h - 2, w - 2, 1);
    };
    for (let x = 0; x < 128; x += 16) { stone(x, 0, 16, 12); stone(x, 116, 16, 12); }
    for (let y = 12; y < 116; y += 13) { stone(0, y, 14, 13); stone(114, y, 14, 13); }
    // 穴の 中：両側の 壁（奥ほど 狭く 暗い）
    const top = 12, bottom = 116, left = 14, right = 114;
    const grad = g.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, "#000"); grad.addColorStop(1, "#2b2620");
    g.fillStyle = grad; g.fillRect(left, top, right - left, bottom - top);
    // 石段：手前（下）から 奥（上）へ、だんだん 細く 暗く なる
    const heights = [16, 14, 12, 11, 10, 9, 8];
    let y = bottom, inset = 2;
    heights.forEach((hgt, k) => {
      const v = Math.max(18, 150 - k * 20);
      const x0 = left + inset, x1 = right - inset;
      g.fillStyle = `rgb(${v+6},${v},${v-8})`;                     // 段の 上の面
      g.fillRect(x0, y - hgt, x1 - x0, hgt);
      g.fillStyle = `rgba(255,240,220,${0.22 - k * 0.03})`;         // 段の ふちの 光
      g.fillRect(x0, y - hgt, x1 - x0, 1);
      g.fillStyle = "rgba(0,0,0,.55)";                              // 次の 段との さかい目の 影
      g.fillRect(x0, y - hgt - 2, x1 - x0, 2);
      for (let j = 0; j < 2; j++) {                                 // 石の つぎ目
        const sx = x0 + Math.floor(((j + 1) / 3 + (r() - 0.5) * 0.12) * (x1 - x0));
        g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(sx, y - hgt, 1, hgt);
      }
      y -= hgt + 2;
      inset += 4;
    });
    // いちばん 奥は 闇
    const dark = g.createLinearGradient(0, top, 0, y + 4);
    dark.addColorStop(0, "rgba(0,0,0,1)"); dark.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = dark; g.fillRect(left, top, right - left, y + 4 - top);
    grainRect(g, r, 16, 0, 0, 128, 128);
  }),
  // 格子戸：鉄の 格子だけを 描く（すきまは 透明で、向こうの 通路が 見える）。img/gate.png（背景 透明）で 差し替え
  gate: () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const r = rng(71);
    const iron = (x, y, w, h, vertical) => {
      // 丸い 鉄の 棒：まん中を 明るく、ふちを 暗く
      const grad = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "#26282c"); grad.addColorStop(0.45, "#8a8f98"); grad.addColorStop(0.6, "#5d626b"); grad.addColorStop(1, "#1c1e22");
      g.fillStyle = grad; g.fillRect(x, y, w, h);
    };
    iron(0, 0, 128, 7, false);                            // 上の 枠
    iron(0, 121, 128, 7, false);                          // 下の 枠
    iron(0, 44, 128, 5, false);                           // 横の 桟（2本）
    iron(0, 86, 128, 5, false);
    for (let x = 3; x < 128; x += 16) iron(x, 0, 6, 124, true);   // 縦の 棒（8本）
    iron(0, 0, 5, 128, true); iron(123, 0, 5, 128, true);         // 左右の 枠
    for (let x = 3; x < 128; x += 16) {                   // 下の 先を とがらせた 鋲と、交わる ところの 鋲
      for (const y of [46, 88]) { g.fillStyle = "#9aa0aa"; g.fillRect(x + 1, y - 1, 4, 4); g.fillStyle = "#2a2c30"; g.fillRect(x + 3, y + 2, 2, 1); }
    }
    // 少し さびを 散らす
    const img = g.getImageData(0, 0, 128, 128), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const n = (r() - 0.5) * 22, rust = r() < 0.06 ? 1 : 0;
      d[i] += n + rust * 40; d[i + 1] += n + rust * 12; d[i + 2] += n - rust * 10;
    }
    g.putImageData(img, 0, 0);
    return c;
  },
  // メッセージの 床：白い 線の 四角い 枠だけ（中は 透明。img/message.png（背景 透明）で 差し替え）
  message: () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 5;
    g.strokeRect(12, 12, 104, 104);
    g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2;   // 内がわの 細い 線
    g.strokeRect(20, 20, 88, 88);
    return c;
  },
  // エレベーターの 台：金属の 床板に 丸い 魔法陣と 上下の 矢印（img/elevator.png で 差し替え）
  elevator: () => makeCanvas128(g => {
    const r = rng(61);
    g.fillStyle = "#3a3d48"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#5c6070"; g.fillRect(6, 6, 116, 116);
    g.fillStyle = "#474a57";
    for (let i = 14; i < 120; i += 12) g.fillRect(6, i, 116, 2);         // すべり止めの 筋
    g.fillStyle = "#9aa0b4";
    for (const [x, y] of [[12, 12], [112, 12], [12, 112], [112, 112]]) g.fillRect(x - 3, y - 3, 6, 6);   // 鋲
    g.strokeStyle = "#8fb6ff"; g.lineWidth = 4;
    g.beginPath(); g.arc(64, 64, 40, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 32, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#cfe0ff";                                              // 上下の 矢印
    g.beginPath(); g.moveTo(64, 34); g.lineTo(78, 54); g.lineTo(50, 54); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(64, 94); g.lineTo(78, 74); g.lineTo(50, 74); g.closePath(); g.fill();
    grainRect(g, r, 14, 0, 0, 128, 128);
  }),
  // ダメージ床：明るい 灰色の とげ・ひび（各階の damageFloor.color で 色を つける。img/damage.png で 差し替え）
  damage: () => makeCanvas128(g => {
    const r = rng(67);
    g.fillStyle = "#6e6e6e"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) {                                        // まだらの しみ
      const x = r() * 128, y = r() * 128, rad = 4 + r() * 12;
      g.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.18})`;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {       // とげ（三角）
      const cx = 16 + tx * 32 + (r() - 0.5) * 8, cy = 16 + ty * 32 + (r() - 0.5) * 8;
      g.fillStyle = "#ffffff";
      g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 7, cy + 6); g.lineTo(cx - 7, cy + 6); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.45)";
      g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 7, cy + 6); g.lineTo(cx, cy + 6); g.closePath(); g.fill();
    }
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 2;                    // ふちの 影
    g.strokeRect(2, 2, 124, 124);
    grainRect(g, r, 18, 0, 0, 128, 128);
  }),
  up: () => makeCanvas(g => {
    const r = rng(53);
    g.fillStyle = "#86807a"; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 3; i++) {                                    // 石の つぎ目
      const x = 10 + Math.floor(r() * 44);
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x, 0, 1, 64);
    }
    g.fillStyle = "rgba(255,245,230,.25)"; g.fillRect(0, 0, 64, 3);   // ふちの 光
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, 61, 64, 3);
    grain(g, r, 26);
  }),
};

/** 壁の スイッチ：れんがの 壁に 鉄の 板と みぞ、レバー（up：上を 向いている／down：おろした あと） */
function drawSwitch(g, up) {
  const r = rng(17); drawBricks(g, r);
  g.fillStyle = "#24262a"; g.fillRect(20, 14, 24, 38);           // 鉄の 板（影）
  g.fillStyle = "#5b6068"; g.fillRect(21, 15, 22, 36);           // 鉄の 板
  g.fillStyle = "#7d838d"; g.fillRect(21, 15, 22, 2);            // 板の ふちの 光
  g.fillStyle = "#9aa0aa";                                       // 四すみの 鋲
  for (const [x, y] of [[23, 17], [39, 17], [23, 47], [39, 47]]) g.fillRect(x, y, 2, 2);
  g.fillStyle = "#15161a"; g.fillRect(30, 20, 4, 26);            // レバーの みぞ
  g.fillStyle = "#3a3d44"; g.fillRect(28, 31, 8, 4);             // 回る 軸
  // レバーの 棒と 赤い にぎり（上 または 下）
  const tip = up ? 10 : 54;
  g.fillStyle = "#8a8f98"; g.fillRect(31, Math.min(33, tip), 2, Math.abs(33 - tip));
  g.fillStyle = "#b0322a"; g.fillRect(28, up ? tip - 3 : tip - 2, 8, 6);
  g.fillStyle = "#e06a58"; g.fillRect(29, up ? tip - 2 : tip - 1, 6, 1);
  grain(g, r, 14);
}

const TEX_GEN = {
  wall: () => makeCanvas(g => { const r = rng(7); drawBricks(g, r); grain(g, r, 18); }),
  switch_up: () => makeCanvas(g => drawSwitch(g, true)),       // img/switch_up.png で 差し替え
  switch_down: () => makeCanvas(g => drawSwitch(g, false)),    // img/switch_down.png で 差し替え
  // メッセージの 壁：れんがに はめこんだ 石の 板と、刻んだ 文字の 列（img/wall_msg.png で 差し替え）
  wall_msg: () => makeCanvas(g => {
    const r = rng(23); drawBricks(g, r);
    g.fillStyle = "#1e1b18"; g.fillRect(9, 12, 46, 38);            // 板の 影
    g.fillStyle = "#a39d92"; g.fillRect(10, 13, 44, 36);           // 石の 板
    g.fillStyle = "#c4beb2"; g.fillRect(10, 13, 44, 2);            // 上の ふちの 光
    g.fillStyle = "#6e6860"; g.fillRect(10, 47, 44, 2);            // 下の ふちの 影
    for (let row = 0; row < 5; row++) {                            // 刻んだ 文字（短い 線の ならび）
      let x = 14;
      const y = 18 + row * 6, end = row === 4 ? 36 : 50;
      while (x < end) {
        const w = 2 + Math.floor(r() * 4);
        g.fillStyle = "#3a352f"; g.fillRect(x, y, w, 3);
        g.fillStyle = "rgba(255,250,240,.25)"; g.fillRect(x, y + 3, w, 1);
        x += w + 1 + Math.floor(r() * 2);
      }
    }
    grain(g, r, 14);
  }),
  door: () => makeCanvas(g => {
    const r = rng(11); drawBricks(g, r);
    g.fillStyle = "#3a332c"; g.fillRect(10, 6, 44, 58);
    g.fillStyle = "#6b4423"; g.fillRect(14, 10, 36, 54);
    g.fillStyle = "#4e3018";
    for (let x = 14; x < 50; x += 9) g.fillRect(x, 10, 1, 54);
    g.fillStyle = "#2d2c2e"; g.fillRect(14, 18, 36, 4); g.fillRect(14, 50, 36, 4);
    g.fillStyle = "#8a8a90";
    for (let x = 17; x < 50; x += 8) { g.fillRect(x, 19, 2, 2); g.fillRect(x, 51, 2, 2); }
    g.fillStyle = "#d9b45a"; g.fillRect(42, 36, 4, 4);
    grain(g, r, 14);
  }),
  // 鍵の かかった 扉：ふつうの 扉に 鉄の 帯と 金の 錠前
  lock: () => makeCanvas(g => {
    const r = rng(13); drawBricks(g, r);
    g.fillStyle = "#3a332c"; g.fillRect(10, 6, 44, 58);
    g.fillStyle = "#5a3a1e"; g.fillRect(14, 10, 36, 54);
    g.fillStyle = "#43290f";
    for (let x = 14; x < 50; x += 9) g.fillRect(x, 10, 1, 54);
    g.fillStyle = "#3c3b40"; g.fillRect(14, 16, 36, 5); g.fillRect(14, 30, 36, 5); g.fillRect(14, 50, 36, 5);
    g.fillStyle = "#c9a227"; g.fillRect(25, 36, 14, 12);            // 錠前
    g.strokeStyle = "#c9a227"; g.lineWidth = 2;
    g.beginPath(); g.arc(32, 36, 4.5, Math.PI, 0); g.stroke();       // つる
    g.fillStyle = "#2a1c08"; g.fillRect(31, 40, 2, 5);               // 鍵穴
    grain(g, r, 14);
  }),
  floor: () => makeCanvas(g => {
    const r = rng(23);
    g.fillStyle = "#171412"; g.fillRect(0, 0, 64, 64);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const v = 62 + Math.floor(r() * 16);
      g.fillStyle = `rgb(${v+6},${v},${v-6})`;
      g.fillRect(tx * 32 + 1, ty * 32 + 1, 30, 30);
    }
    grain(g, r, 22);
  }),
  ceil: () => makeCanvas(g => {
    const r = rng(31);
    g.fillStyle = "#24201c"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#1a1714"; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
    grain(g, r, 16);
  }),
};
