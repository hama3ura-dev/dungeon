// 3Dダンジョンの表示と移動
// loadMap() で階を切り替えると、壁・床・天井を作り直す。

import * as THREE from "three";
import { say } from "./ui.js";
import { CHEST_IMG } from "./chestart.js";
import { playSe } from "./bgm.js";

const NONE = 0, WALL = 1, DOOR = 2, LOCKED = 3;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];          // 北 東 南 西
const DIR_NAME = ["北", "東", "南", "西"];
// 地図の 記号：'-' '|' 壁 / 'D' 扉 / 'L' 鍵の かかった 扉（その階の 鍵で 開く）
const edgeType = ch => (ch === "-" || ch === "|") ? WALL : ch === "D" ? DOOR : ch === "L" ? LOCKED : NONE;
// マスの 記号：a〜z は 宝箱（中身は 各階の chests に書く）、R は 玄室（main.js が 戦闘を 起こす。見た目は ふつうの 床）
const isChest = ch => ch >= "a" && ch <= "z";

/**
 * @param onMoved 1歩動いた・向きを変えた・階に入ったときに呼ばれる
 *                ({ map, x, y, dir, moved, visited })
 */
export function createDungeon({ onMoved }) {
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
    floor: [new THREE.MeshBasicMaterial()],
    ceil:  [new THREE.MeshBasicMaterial()],
  };
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x2a2521 });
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

  /** 階の 状態を 合わせる：locked（鍵が かかったまま か）、opened（開けた 宝箱の 文字） */
  function setFloorState({ locked: lk = true, opened = [] } = {}) {
    setLocked(lk);
    openedChests = new Set(opened);
    for (const [ch, g] of Object.entries(chestMeshes)) g.userData.setOpen(openedChests.has(ch));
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
    s.userData.setOpen = open => { mat.map = open ? chestTex.open : chestTex.closed; mat.needsUpdate = true; };
    return s;
  }

  const cellAt = (x, y) => L[2*y+1][2*x+1];
  function edge(x, y, d) {
    if (d === 0) return edgeType(L[2*y][2*x+1]);
    if (d === 1) return edgeType(L[2*y+1][2*x+2]);
    if (d === 2) return edgeType(L[2*y+2][2*x+1]);
    return edgeType(L[2*y+1][2*x]);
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
    start = findCell("S") ?? { x: 0, y: 0 };
    goal = findCell("G");

    // 前の階の物を片付ける
    scene.remove(level);
    level.traverse(o => { if (o.geometry && o.geometry !== wallGeo) o.geometry.dispose(); });
    level = new THREE.Group();
    scene.add(level);

    // 壁と扉（鍵の かかった 扉は あとで 見た目を 切りかえられるように 覚えておく）
    lockMeshes = [];
    function addEdge(type, x, z, vertical) {
      const kind = type === DOOR ? "door" : type === LOCKED ? (locked ? "lock" : "door") : "wall";
      const face = mats[kind][vertical ? 1 : 0];
      const mesh = new THREE.Mesh(wallGeo, [edgeMat, edgeMat, edgeMat, edgeMat, face, face]);
      mesh.position.set(x, 0, z);
      if (vertical) mesh.rotation.y = Math.PI / 2;
      if (type === LOCKED) { mesh.userData.vertical = vertical; lockMeshes.push(mesh); }
      level.add(mesh);
    }
    for (let yy = 0; yy <= H; yy++) for (let x = 0; x < W; x++) {
      const t = edgeType(L[2*yy][2*x+1]);
      if (t) addEdge(t, x, yy - 0.5, false);
    }
    for (let y = 0; y < H; y++) for (let xx = 0; xx <= W; xx++) {
      const t = edgeType(L[2*y+1][2*xx]);
      if (t) addEdge(t, xx - 0.5, y, true);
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
  let baseFar = 4.2, sightBonus = 0;
  function applyFog() { scene.fog.far = baseFar + sightBonus; }
  function setSight(n) { sightBonus = Math.max(0, n || 0); applyFog(); }

  /* ================= プレイヤーと移動 ================= */
  let px = 0, py = 0, dir = 0, yaw = 0;
  let seen = new Set();
  const visit = (x, y) => seen.add(x + "," + y);
  let anim = null, queued = null, paused = false;
  const MOVE_MS = 200, TURN_MS = 160, BUMP_MS = 180;
  const ease = t => t * t * (3 - 2 * t);

  function setPos(p, visitedList) {
    let cell = null, d = map.startDir ?? 0;
    if (p?.at) cell = findCell(p.at);
    else if (p && p.x != null) { cell = { x: p.x, y: p.y }; d = p.dir ?? d; }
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
    anim = null; queued = null;
    camera.position.set(px, 0, py);
    camera.rotation.y = yaw;
    updateHud();
    notify(false);
  }

  function notify(moved) {
    onMoved?.({ map: map.id, x: px, y: py, dir, moved, visited: [...seen] });
  }

  /**
   * 前の マスへ 下がる（向きは そのまま。玄室から 逃げたとき 扉の 前に もどる）。
   * 下がった 先の マスの できごと（戦闘・階段・宝箱）は 起こさない
   */
  function retreat(x, y) {
    if (!map) return;
    queued = null;
    anim = { type: "move", fx: px, fy: py, tx: x, ty: y, t0: performance.now(), dur: MOVE_MS, quiet: true };
    px = x; py = y; visit(px, py);
    updateHud();
  }

  function act(a) {
    if (paused || !map || bigOpen) return;             // 大きな 地図を 見ている 間は 動かない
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
      if (e === WALL || (e === LOCKED && locked) || nx < 0 || ny < 0 || nx >= W || ny >= H) {
        anim = { type: "bump", d: md, t0: now, dur: BUMP_MS };
        say(e === LOCKED ? "扉に 鍵が かかっている。この階の どこかに 鍵が あるはずだ。" : "壁にぶつかった。", e === LOCKED ? 2600 : undefined);
      } else {
        anim = { type: "move", fx: px, fy: py, tx: nx, ty: ny, t0: now, dur: MOVE_MS };
        if (e === DOOR || e === LOCKED) playSe("door");   // 扉を け破る「バタン」
        if (e === DOOR) say("扉をくぐった。");
        if (e === LOCKED) say("鍵の あいた 扉を くぐった。");
        px = nx; py = ny; visit(px, py);
      }
    }
    updateHud();
  }

  function tick() {
    if (goalMesh) goalMesh.rotation.y += 0.02;
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.t0) / anim.dur);
      const k = ease(t);
      if (anim.type === "turn") camera.rotation.y = anim.from + (anim.to - anim.from) * k;
      if (anim.type === "move") {
        camera.position.x = anim.fx + (anim.tx - anim.fx) * k;
        camera.position.z = anim.fy + (anim.ty - anim.fy) * k;
      }
      if (anim.type === "bump") {
        const o = Math.sin(t * Math.PI) * 0.12;
        camera.position.x = px + DX[anim.d] * o;
        camera.position.z = py + DY[anim.d] * o;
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
    for (const key of seen) {
      const [x, y] = key.split(",").map(Number);
      const X = ox + x * cs, Y = oy + y * cs;
      const ch = cellAt(x, y);
      g.fillStyle = ch === "S" ? "#2f4a6a" : ch === ">" ? "#2f5a38" : ch === "G" ? "#6b5520" : "#3b342b";
      g.fillRect(X, Y, cs, cs);
      if (isChest(ch)) {                               // 宝箱：金色の 四角（開けたら 灰色）
        const s = Math.max(3, Math.round(cs * 0.44));
        g.fillStyle = openedChests.has(ch) ? "#6b645a" : "#f2c14e";
        g.fillRect(X + (cs - s) / 2, Y + (cs - s) / 2, s, s);
      }
      if (big && (ch === "S" || ch === ">" || ch === "G")) {   // 階段などに 文字
        g.fillStyle = "#e9e0cf"; g.font = `${Math.round(cs * 0.5)}px sans-serif`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(ch === "S" ? "下" : ch === ">" ? "上" : "藍", X + cs / 2, Y + cs / 2 + 1);
      }
      const segs = [[X, Y, X + cs, Y], [X + cs, Y, X + cs, Y + cs], [X, Y + cs, X + cs, Y + cs], [X, Y, X, Y + cs]];
      for (let d = 0; d < 4; d++) {
        const e = edge(x, y, d);
        if (!e) continue;
        const [x1, y1, x2, y2] = segs[d];
        const lockedDoor = e === LOCKED && locked;      // 鍵の かかった 扉は 赤
        g.strokeStyle = lockedDoor ? "#ff5a4a" : e === WALL ? "#e9e0cf" : "#e7a650";
        g.lineWidth = e === WALL ? wallW : doorW;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    }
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

  /* ---------- 大きな 地図（地図ボタン・M キー）。画面いっぱいに 広げて 見る ---------- */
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
    posEl.innerHTML = `X:${px} Y:${py}　<span class="facing">${DIR_NAME[dir]}向き</span>`;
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
    cellAt: (x, y) => cellAt(x, y),
    setPaused(v) { paused = v; queued = null; },
    setRendering(on) { renderer.setAnimationLoop(on ? tick : null); },
    setGoalVisible(v) { if (goalMesh) goalMesh.visible = v; },
    toggleMap() { bigOpen ? closeBigMap() : openBigMap(); },   // 大きな 地図を 開く・とじる
    closeMap: closeBigMap,
    mapOpen: () => bigOpen,
    setFloorState,      // 階に 入ったとき：鍵と 開けた 宝箱の 状態を 合わせる
    setLocked,          // 鍵を 手に入れたら false
    setChestOpened,     // 宝箱を 開けたら その文字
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

const TEX_GEN = {
  wall: () => makeCanvas(g => { const r = rng(7); drawBricks(g, r); grain(g, r, 18); }),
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
