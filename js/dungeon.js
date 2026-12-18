// 3Dダンジョンの表示と移動
// loadMap() で階を切り替えると、壁・床・天井を作り直す。

import * as THREE from "three";
import { say } from "./ui.js";
import { CHEST_IMG } from "./chestart.js";
import { playSe } from "./bgm.js";
import { FLOORS } from "./maps/index.js";
import { state } from "./state.js";
import { TEX_GEN, OVERLAY_GEN, DECAL_GEN, BASE_KINDS, OVERLAY_KINDS, DECAL_KINDS, TINTED_OVERLAYS, tintColors, tinted, compose } from "./dungeontex.js";
import { loadAnimWebp, frameAt } from "./animwebp.js";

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
//   あかり（ほしあかり・ランタン）が あると 壁が ない ように 見える（片方からだけ 通れる 壁は 通れる 側から だけ）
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
//   Z ダークゾーン（外からは 黒い かたまり。中に いると 何も 見えず、オートマップにも 残らない。
//     あかり（ほしあかり・ランタン）が あれば 中では 3Dの 画面 ぜんたいが 65% の 黒で 見え、灰色の 枠が 出る。外からは 黒い まま）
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
  // ダークゾーンの 中で あかりが ある ときに 3Dの 画面 ぜんたいに かぶせる 黒（65%）。カメラの すぐ 前に 置く 板
  const darkVeil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65, depthTest: false, depthWrite: false, fog: false }));
  darkVeil.position.z = -0.05;
  darkVeil.renderOrder = 999;
  darkVeil.visible = false;
  camera.add(darkVeil);
  scene.add(camera);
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
     壁・床・天井・扉・鍵の 扉・レバー・文字の 板は 階ごとに 絵を 変えられる（決まりは js/dungeontex.js）。
       img/{種類}/{階の id}.webp → img/{種類}.png（全階 共通）→ コードで 描いた ドット絵 の 順に 探す。
     扉・鍵の 扉・レバー・文字の 板は 背景 透明の 絵で、その 階の 壁の 絵に 重ねて 1枚に して 貼る。
     格子戸・階段・エレベーター・ダメージ床・メッセージの 床も 同じ 探し方で 階ごとに 変えられる */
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
  const ART_KINDS = [...BASE_KINDS, ...OVERLAY_KINDS, ...DECAL_KINDS];
  const codeArt = {};                                  // コードで 描いた 絵（一度だけ 作る）
  for (const [k, f] of Object.entries({ ...TEX_GEN, ...OVERLAY_GEN, ...DECAL_GEN })) codeArt[k] = f();
  /** 床・階段・格子戸の 絵の 設定（くり返さない。ドットは ぼかさない） */
  function setupDecal(t) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    return t;
  }
  const codeFound = Object.fromEntries(ART_KINDS.map(k => [k, { src: codeArt[k], own: false }]));
  // 絵の ファイルを 読む（なければ null）。同じ ファイルは 一度だけ 読む
  const imgCache = new Map();
  function loadImg(url) {
    if (!imgCache.has(url)) imgCache.set(url, new Promise(res => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    }));
    return imgCache.get(url);
  }
  /** 1つの 種類の 絵を 探す → { src, own }（own：その 階 専用の 絵。色味は 絵に 焼きこみずみ） */
  async function findArt(kind, id) {
    const own = await loadImg(`img/${kind}/${id}.webp`);
    if (own) return { src: own, own: true };
    const common = await loadImg(`img/${kind}.png`);
    return { src: common ?? codeArt[kind], own: false };
  }
  // 階ごとに 見つけた 絵（読み終わった ものは foundReady に 入れて、次からは すぐ 使う）
  const foundCache = new Map(), foundReady = new Map();
  function findFloorArt(m) {
    if (!foundCache.has(m.id)) foundCache.set(m.id, Promise.all(ART_KINDS.map(k => findArt(k, m.id))).then(list => {
      const found = Object.fromEntries(ART_KINDS.map((k, i) => [k, list[i]]));
      foundReady.set(m.id, found);
      return found;
    }));
    return foundCache.get(m.id);
  }
  /** 見つけた 絵から その 階の テクスチャを 作る。重ねる 絵は 壁の 絵の 上に 描いて 1枚に する
   *  専用の 絵で ない（全階 共通・コードの 絵）ときは、ここで 階の 色味を 掛けてから 重ねる */
  function buildArt(m, found) {
    const tc = tintColors(m.wallTint ?? 0xffffff);
    const tex = {}, own = {};
    for (const k of BASE_KINDS) { tex[k] = setupTex(new THREE.Texture(found[k].src), k); own[k] = found[k].own; }
    const wall = found.wall.own ? found.wall.src : tinted(found.wall.src, tc.wall);
    for (const k of OVERLAY_KINDS) {
      const o = found[k];
      const over = !o.own && TINTED_OVERLAYS.has(k) ? tinted(o.src, tc.wall) : o.src;
      tex[k] = setupTex(new THREE.Texture(compose(wall, over)), k);
    }
    for (const k of DECAL_KINDS) { tex[k] = setupDecal(new THREE.Texture(found[k].src)); own[k] = found[k].own; }
    return { tex, own };
  }
  let curArt = null;
  /* 動く 絵（アニメーション WebP）：壁・床・天井と 格子戸・階段・床の しかけの 専用の 絵が 動く WebP なら、コマに 分けて tick で 貼りかえる。
     扉・鍵の 扉・レバー・文字の 板は 壁の 最初の コマに 重ねた まま（動かない）。js/animwebp.js */
  let anims = [];                                      // 今の 階で 動いて いる 絵 { tex, canvas, anim, cur }
  const animCache = new Map();                         // url → Promise（今の 階の ぶんだけ 覚える）
  function startAnims(m) {
    for (const [url, p] of animCache) if (!url.includes(`/${m.id}.webp`)) { p.then(a => a?.frames.forEach(f => f.close())); animCache.delete(url); }
    const art = curArt;
    for (const k of [...BASE_KINDS, ...DECAL_KINDS]) {
      if (!art.own[k]) continue;
      const url = `img/${k}/${m.id}.webp`;
      if (!animCache.has(url)) animCache.set(url, loadAnimWebp(url));
      animCache.get(url).then(anim => {
        if (!anim || curArt !== art || map !== m) return;
        const canvas = document.createElement("canvas");
        canvas.width = anim.width; canvas.height = anim.height;
        const tex = art.tex[k];
        tex.image = canvas;
        anims.push({ tex, canvas, anim, cur: -1 });
      });
    }
  }
  function stepAnims() {
    if (!anims.length) return;
    const now = performance.now();
    for (const a of anims) {
      const i = frameAt(a.anim, now);
      if (i === a.cur) continue;
      a.cur = i;
      const g = a.canvas.getContext("2d");
      g.clearRect(0, 0, a.canvas.width, a.canvas.height);
      g.drawImage(a.anim.frames[i], 0, 0);
      a.tex.needsUpdate = true;
    }
  }
  function applyArt(art) {
    if (curArt) for (const t of Object.values(curArt.tex)) t.dispose();   // 前の 階の 絵は 画面の 記憶から 消す
    anims = [];
    curArt = art;
    const decalMats = { gate: [trapMats.gate], elevator: [trapMats.elevator], damage: [trapMats.damage], message: [trapMats.message],
                        stairs_down: [stairMats.down], stairs_up: [stairMats.top, stairMats.front] };
    for (const k of ART_KINDS) for (const mm of mats[k] ?? decalMats[k]) { mm.map = art.tex[k]; mm.needsUpdate = true; }
  }
  /** 階に 入ったとき：その 階の 絵を 貼る。まだ 読みこみ中なら コードの 絵で 出して、読めたら 貼りかえる */
  let preloaded = false;
  function showArt(m) {
    const known = foundReady.get(m.id);
    applyArt(buildArt(m, known ?? codeFound));
    setTint(m);
    if (known) startAnims(m);
    else findFloorArt(m).then(found => {
      if (map !== m) return;
      applyArt(buildArt(m, found));
      setTint(m);
      startAnims(m);
    });
    if (!preloaded) { preloaded = true; for (const f of FLOORS) findFloorArt(f); }   // ほかの 階の 絵も 先に 読んでおく
  }
  const loader = new THREE.TextureLoader();
  /* 階段の 絵：下り＝床に 描いた「地下へ 降りる 石段」、上り＝天井へ 続く 石段（立体）。
     絵は 階ごと（img/stairs_down/{階の id}.webp・img/stairs_up/{階の id}.webp。showArt で 貼る） */
  const stairMats = {
    down:  new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    top:   new THREE.MeshBasicMaterial(),       // 段の 上の面
    front: new THREE.MeshBasicMaterial(),       // 段の 前と 横の面（暗め）
    hole:  new THREE.MeshBasicMaterial({ color: 0x030303 }),   // 上り階段の 上の 天井の 穴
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
  // メッセージの 床：白い 線の 枠だけ（中は 透明で 床が 見える）
  //   エレベーター・ダメージ床・メッセージの 床・格子戸の 絵は 階ごと（img/{種類}/{階の id}.webp。showArt で 貼る）
  trapMats.message = floorDecal();
  const darkGeo = new THREE.BoxGeometry(1, 1, 1);
  // あかり（ほしあかり・ランタン）が あって ダークゾーンの 中に いる とき：黒い かたまりは 消して 灰色の 枠だけ 出し、
  //   3Dの 画面 ぜんたいに 65% の 黒（darkVeil）を かぶせる。外から 見る ときは あかりが あっても ふつうの 黒い かたまりの まま
  const darkEdgeGeo = new THREE.EdgesGeometry(darkGeo);
  const darkEdgeMat = new THREE.LineBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.55 });
  // あかりが ある ときの すり抜ける 壁：壁が ない ように 見せる（片方からだけ 通れる 壁は 通れる 側の 面だけ 消す）
  const hiddenFace = new THREE.MeshBasicMaterial({ visible: false });
  // 格子戸：格子の ところだけ 絵が ある 透明な 板（両面。背景 透明の 絵）
  trapMats.gate = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const gateGeo = new THREE.PlaneGeometry(1, 1);


  /** 階ごとの色味：壁・床・天井に色を掛ける（その 階 専用の 絵は 色味が 焼きこみずみ なので 掛けない）。
   *  扉・レバー・文字の 板は 壁と 重ねる ときに 色味を 入れて あるので、東西の 面を 暗く する だけ。
   *  階段は 床と 同じ 色味、ダメージ床は 各階の damageFloor.color（専用の 絵なら 焼きこみずみ） */
  function setTint(m) {
    const c = new THREE.Color(m.wallTint ?? 0xffffff), white = new THREE.Color(0xffffff);
    const own = curArt?.own ?? {};
    const floorC = c.clone().lerp(white, 0.5);
    mats.wall[0].color.copy(own.wall ? white : c);
    mats.wall[1].color.copy(mats.wall[0].color).multiplyScalar(0.72);
    for (const k of ["switch_up", "switch_down", "wall_msg"]) {
      mats[k][0].color.set(0xffffff);
      mats[k][1].color.set(0xffffff).multiplyScalar(0.72);
    }
    mats.door[0].color.set(0xffffff);
    mats.door[1].color.set(0xb4b0aa);
    mats.lock[0].color.set(0xffffff);
    mats.lock[1].color.set(0xb4b0aa);
    mats.floor[0].color.copy(own.floor ? white : floorC);
    mats.ceil[0].color.copy(own.ceil ? white : c.clone().multiplyScalar(0.8));
    const frontC = c.clone().multiplyScalar(0.42);
    stairMats.down.color.copy(own.stairs_down ? white : floorC);
    stairMats.top.color.copy(own.stairs_up ? white : floorC);
    // 上り階段の 前の面：上の面より 暗い 色。専用の 絵は 上の面の 色（床の 色味）が 焼きこみずみ なので、その ぶんを 割る
    stairMats.front.color.copy(own.stairs_up ? new THREE.Color(frontC.r / floorC.r, frontC.g / floorC.g, frontC.b / floorC.b) : frontC);
    trapMats.damage.color.set(own.damage ? 0xffffff : m.damageFloor?.color ?? 0xc04a30);
  }

  /* ================= 階の読み込み ================= */
  const T = 0.04;
  const wallGeo = new THREE.BoxGeometry(1 + T, 1, T);    // 面の順: +x,-x,+y,-y,+z,-z
  let level = new THREE.Group();
  scene.add(level);
  let map = null, L = [], start = null, goal = null, goalMesh = null;
  let locked = true;                 // この階の 鍵を 持っていない か（鍵の 扉を 通れるか の 判定だけに 使う）
  let chestMeshes = {}, openedChests = new Set();
  let secret = new Map();            // すり抜ける 壁（辺の 名前 → { x, y, d, oneWay }）
  let wallMeshes = {}, secretMeshes = [], darkMeshes = [];   // 壁の 板（辺の 名前 → 板）・すり抜ける 壁の 板・ダークゾーンの かたまり
  let passed = new Set();            // 通った ことの ある 一方通行の 扉・すり抜ける 壁（辺の 名前。オートマップに 出す）
  let gateMeshes = {}, gatesOpen = new Set();   // 格子戸（辺の 名前 → 板）と 開いている 格子戸
  let switchDefs = new Map(), switchMeshes = {}, switchesOn = new Set();   // 壁の スイッチ（辺の 名前 → 決まり）・板・おろした スイッチ
  let msgWalls = new Map(), msgFloors = new Map();   // メッセージの 壁（辺の 名前 → { 4: 書いた もの, 5: … }）・床（"x,y" → 書いた もの）
  // 出す 文：その階の ボスを たおして いて afterBoss が 書いて あれば afterBoss、なければ text
  const msgText = s => s == null ? undefined
    : s.afterBoss != null && state.flags.bosses?.[map.id] ? s.afterBoss : (s.text ?? "");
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
  /** 鍵を 持っていない か（true：鍵の 扉を 通れない）。見た目は かわらない（鍵を 取っても 鍵の 扉の 絵の まま） */
  function setLocked(v) {
    locked = v;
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
    level.traverse(o => { if (o.geometry && o.geometry !== wallGeo && o.geometry !== darkGeo && o.geometry !== darkEdgeGeo && o.geometry !== gateGeo) o.geometry.dispose(); });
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
        msgFloors.set(`${s.x},${flipY(s.y)}`, s);
        continue;
      }
      const d = DIR_KEY[s.dir];
      if (d === undefined || edgeChar(s.x, flipY(s.y), d) !== "m") { console.warn("messages：地図の m が ない 場所", s); continue; }
      const k = edgeKey(s.x, flipY(s.y), d);
      if (!msgWalls.has(k)) msgWalls.set(k, {});
      msgWalls.get(k)[faceOf(d)] = s;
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
    gateMeshes = {};
    wallMeshes = {};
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
      const kind = type === DOOR ? "door" : type === LOCKED ? "lock" : "wall";   // 鍵の 扉は 鍵を 取っても 見た目は そのまま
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
      if (ch === "$") { mesh.userData.vertical = vertical; switchMeshes[key] = mesh; paintSwitch(key); }
      wallMeshes[key] = mesh;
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
    // あかりで 消す 板（片方からだけ 通れる 壁は、通れる マスから 見える 面：北・西の 壁なら 面4、南・東なら 面5）
    secretMeshes = [];
    for (const [key, s] of secret) {
      const mesh = wallMeshes[key];
      if (!mesh) continue;
      secretMeshes.push({ mesh, face: s.oneWay ? (s.d === 0 || s.d === 3 ? 4 : 5) : null, orig: mesh.material.slice() });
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
    darkMeshes = [];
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
        const frame = new THREE.LineSegments(darkEdgeGeo, darkEdgeMat);   // 灰色の 枠（あかりが あって 中に いる ときだけ）
        frame.visible = false;
        b.add(frame);
        darkMeshes.push(b);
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

    showArt(m);                        // その 階の 壁・床・扉などの 絵と 色味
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
    // あかり（ほしあかりの 呪文・ほしあかりのランタン）が あれば、ダークゾーンの 中でも 3Dの 画面 ぜんたいが 65% の 黒で 見える
    const lit = sightBonus > 0, blind = inDark && !lit;
    // 目を うしろに 下げた ぶん（EYE_BACK）霧も 遠くに して、見える マス数は 変えない
    scene.fog.near = blind ? 0 : 0.6 + EYE_BACK;
    scene.fog.far = blind ? 0.01 : baseFar + sightBonus + EYE_BACK;
    const see = inDark && lit;
    for (const b of darkMeshes) b.children[0].visible = see;   // 灰色の 枠
    trapMats.dark.visible = !see;          // 中に いる あいだは 黒い かたまりを 描かない（枠だけ）
    darkVeil.visible = see;
    // すり抜ける 壁：あかりが あれば 壁が ない ように 見える
    for (const s of secretMeshes) {
      if (s.face == null) s.mesh.visible = !lit;
      else s.mesh.material[s.face] = lit ? hiddenFace : s.orig[s.face];
    }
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
        // メッセージの 壁：文の ある 側から 進んでも 文を 出す（向いた ときにも 読む。readWall）
        if (readWall(md)) { /* 文を 出した */ }
        else if (leverHere) onSwitch?.({ map: map.id, key: sw, on: switchesOn.has(sw), opens: def?.opens ?? [], text: def?.text });
        else if (gateShut) say("格子戸が 閉まっている。向こうは 見えるのに 通れない……", 2400);
        else say(e === LOCKED ? "扉に 鍵が かかっている。この階の どこかに 鍵が あるはずだ。" : "壁にぶつかった。", e === LOCKED ? 2600 : undefined);
      } else {
        anim = { type: "move", fx: px, fy: py, tx: nx, ty: ny, t0: now, dur: MOVE_MS };
        if (e === DOOR || e === LOCKED || e === ONEWAY) playSe("door");   // 扉を け破る「バタン」
        // 一方通行の 扉も ふつうの 扉と 同じ 文（玄室から にげて 1マス もどる ときに つじつまが 合うように、特別な 知らせは 出さない）
        if (e === DOOR || e === ONEWAY) say("扉をくぐった。");
        if (e === LOCKED) say("鍵を 使って 扉を くぐった。");
        if (slip) say("壁を すり抜けた！", 1800);
        if (e === ONEWAY || slip) markPassed(edgeKey(px, py, md));
        px = nx; py = ny; visit(px, py);
        checkDark();
      }
    }
    updateHud();
  }

  /**
   * メッセージの 壁：今の マスから d の 向きの 壁に 文が あれば 出す（読んだ 印を オートマップに）。
   * 壁の ほうを 向いた とき（回る・進む の あと）と、壁に ぶつかった ときに 呼ぶ。出したら true
   */
  function readWall(d) {
    const mk = edgeChar(px, py, d) === "m" ? edgeKey(px, py, d) : null;
    const msg = mk ? msgText(msgWalls.get(mk)?.[faceOf(d)]) : undefined;
    if (msg == null) return false;
    onMessage?.({ map: map.id, text: msg });
    markPassed(`m:${mk}:${faceOf(d)}`);
    return true;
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
        // 文の ある 壁の ほうを 向いたら、ぶつからなくても 読む（続けて 動く とき・戦闘などが 始まった とき・床の 文が ある マスは 読まない）
        if (done.type !== "bump" && !done.quiet && !queued && !paused && cellAt(px, py) !== "M") readWall(dir);
        if (queued && !paused) { const q = queued; queued = null; doAction(q); }
        else queued = null;
      }
    }
    keepChestsAhead();
    stepAnims();                                       // 動く 絵（5階の 光の 点滅 など）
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
        let look = e === WALL ? "wall" : e === LOCKED ? "lock" : "door";   // 鍵の 扉は 鍵を 取っても 赤い 線の まま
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
    if (inDark || hideMe) return;                      // ダークゾーンの 中・ほかの 階を 見ている ときは 自分の 位置を 出さない
    const cx = ox + (px + 0.5) * cs, cy = oy + (py + 0.5) * cs, r = Math.max(3, cs * 0.34);
    const a = dir * Math.PI / 2;
    g.fillStyle = "#ff6b4a";
    g.beginPath();
    g.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
    g.lineTo(cx + Math.sin(a + 2.5) * r, cy - Math.cos(a + 2.5) * r);
    g.lineTo(cx + Math.sin(a - 2.5) * r, cy - Math.cos(a - 2.5) * r);
    g.closePath(); g.fill();
  }
  const drawMinimap = () => { if (!mm.hidden) drawMap(mg, mm.width); };

  /* ---------- 大きな 地図（地図ボタン・Space・M キー）。画面いっぱいに 広げて 見る ---------- */
  const big = document.getElementById("bigmap");
  const bc = big.querySelector("canvas"), bg = bc.getContext("2d");
  const floorDown = big.querySelector(".bm-floor .down"), floorUp = big.querySelector(".bm-floor .up");
  let bigOpen = false, viewIdx = 0, hideMe = false;
  function openBigMap() {
    if (!map) return;
    big.hidden = false;
    bigOpen = true;
    queued = null;
    viewIdx = Math.max(0, FLOORS.findIndex(f => f.id === map.id));   // 開いた ときは 今 いる 階
    // 入る 大きさ（凡例・階を めくる ボタン・大きさの ボタン・説明の ぶんを 引く）。くっきり 見えるよう 画面の 解像度で 描く
    const room = Math.max(120, Math.min(big.clientWidth - 20, big.clientHeight - 210));
    const dpr = Math.min(devicePixelRatio || 1, 3);
    bc.style.width = bc.style.height = `${room}px`;
    big.querySelector(".bm-floor").style.width = `${room}px`;   // [下] [上] を 地図の 左右の はしに
    bc.width = bc.height = Math.round(room * dpr);
    drawBigFloor();
  }
  /** 大きな 地図に viewIdx の 階を 描く。[下] は 1階で、[上] は 行った ことの ある 一番 上の 階（state.flags.deepest）で 出さない */
  function drawBigFloor() {
    const f = FLOORS[viewIdx], here = f.id === map.id;
    big.querySelector(".bm-title").textContent = here ? f.name : `${f.name}（見ているだけ）`;
    if (here) drawMap(bg, bc.width, true);
    else drawOtherFloor(f);
    const top = Math.min(FLOORS.length, Math.max(state.flags.deepest ?? 1, FLOORS.findIndex(x => x.id === map.id) + 1));
    floorDown.style.visibility = viewIdx > 0 ? "visible" : "hidden";
    floorUp.style.visibility = viewIdx + 1 < top ? "visible" : "hidden";
  }
  // [下] [上]：階を めくる（押しても 地図は とじない）
  for (const [btn, step] of [[floorDown, -1], [floorUp, 1]]) {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      if (btn.style.visibility === "hidden") return;
      viewIdx = Math.min(FLOORS.length - 1, Math.max(0, viewIdx + step));
      drawBigFloor();
    });
  }
  /**
   * ほかの 階の 地図を 描く：今の 階の 中身を 一時的に その階に 入れかえて drawMap で 描き、もとに もどす（3Dは さわらない）。
   * 歩いた マス・開けた 宝箱・通った 辺・格子戸・スイッチは セーブ（state.visited・state.flags）から
   */
  function drawOtherFloor(m) {
    const keep = { map, W, H, L, seen, openedChests, passed, gatesOpen, switchesOn, switchDefs, secret };
    try {
      map = m;
      H = (m.layout.length - 1) / 2;
      W = (m.layout[0].length - 1) / 2;
      L = m.layout.map(l => l.padEnd(2 * W + 1, " "));
      sealRock();
      const fl = state.flags;
      seen = new Set(state.visited?.[m.id] ?? []);
      openedChests = new Set(Object.keys(fl.chests ?? {}).filter(k => k.startsWith(m.id + ":")).map(k => k.slice(m.id.length + 1)));
      passed = new Set(fl.passed?.[m.id] ?? []);
      gatesOpen = new Set(fl.gates?.[m.id] ?? []);
      switchesOn = new Set(fl.switches?.[m.id] ?? []);
      switchDefs = new Map();
      for (const s of m.switches ?? []) {
        const d = DIR_KEY[s.dir];
        if (d !== undefined) switchDefs.set(edgeKey(s.x, flipY(s.y), d), { face4: d === 0 || d === 3 });
      }
      secret = new Map();
      for (let yy = 0; yy <= H; yy++) for (let x = 0; x < W; x++)
        if (L[2*yy][2*x+1] === "H") secret.set(`h:${x}:${yy}`, { oneWay: false });
      for (let y = 0; y < H; y++) for (let xx = 0; xx <= W; xx++)
        if (L[2*y+1][2*xx] === "H") secret.set(`v:${xx}:${y}`, { oneWay: false });
      for (const s of m.secretWalls ?? []) {
        const d = DIR_KEY[s.dir];
        if (d !== undefined) secret.set(edgeKey(s.x, flipY(s.y), d), { oneWay: !!s.oneWay });
      }
      hideMe = true;
      drawMap(bg, bc.width, true);
    } finally {
      hideMe = false;
      ({ map, W, H, L, seen, openedChests, passed, gatesOpen, switchesOn, switchDefs, secret } = keep);
    }
  }
  function closeBigMap() { big.hidden = true; bigOpen = false; }
  big.addEventListener("click", closeBigMap);         // どこを タップしても とじる（大きさの ボタンも えらんでから とじる）

  /* ---------- 右上の 地図の 大きさ：大MAP・小MAP（今まで）・無し。ブラウザに 覚える ---------- */
  const MM_KEY = "mygame-dungeon-minimap";
  // 画面での 一辺（canvas は くっきり 見えるよう 2倍で 描く）。
  //   大MAP は 左上の「X:15 Y:15　西向き」の 右に 少し すき間が 残る 大きさ（幅 375 の 画面で 212px）。
  //   せまい 画面では 左上の 文字に かからない ように 縮む（画面の 幅 − 163px）
  const MM_PX = { large: 212, small: 132 };
  const MM_CSS = { large: "min(212px, calc(100% - 163px))", small: "132px" };
  let mmSize = "small";
  try { const v = localStorage.getItem(MM_KEY); if (v === "large" || v === "small" || v === "off") mmSize = v; } catch { /* 使えなければ 小MAP */ }
  function applyMinimapSize() {
    mm.hidden = mmSize === "off";
    if (!mm.hidden) {
      const px = MM_PX[mmSize];
      mm.style.width = MM_CSS[mmSize];
      mm.style.height = "auto";                        // 正方形の まま（canvas の 縦横の 比）
      if (mm.width !== px * 2) mm.width = mm.height = px * 2;
      if (map) drawMinimap();
    }
    for (const b of big.querySelectorAll(".bm-size button")) b.setAttribute("aria-pressed", String(b.dataset.size === mmSize));
  }
  for (const b of big.querySelectorAll(".bm-size button")) {
    b.addEventListener("click", () => {
      mmSize = b.dataset.size;
      try { localStorage.setItem(MM_KEY, mmSize); } catch { /* 保存できなくても 動く */ }
      applyMinimapSize();                              // このあと 大きな 地図の click で とじて ダンジョンに もどる
    });
  }
  applyMinimapSize();
  // 右上の 地図を タップしても 大きな 地図（地図ボタンと 同じ。キャンプ・会話の あいだは 開かない）
  mm.addEventListener("click", () => { if (!paused && map && !bigOpen) openBigMap(); });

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
    floorMessage: (x, y) => msgText(msgFloors.get(`${x},${flipY(y)}`)),   // メッセージの 床（M）の 文（各階の messages）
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

