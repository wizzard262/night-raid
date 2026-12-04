// Night Raid: the 3D table (three.js r128). Draws the camp, the men and the overlays; knows nothing of the rules
// beyond what it is told in sync(). The camera looks down at Hedgerow's 53°, or straight down (T).
var Board = (function () {
  const D = DATA;
  const COLS = D.COLS, ROWS = D.ROWS;
  const wx = c => c - COLS / 2 + 0.5;
  const wz = r => r - ROWS / 2 + 0.5;

  // the squares a man can reach, by pace
  const PACE_COL = { crawl: 0x8fc76f, sneak: 0xe6d15a, run: 0xec8a3a };

  // What's drawn on top of what on the ground (Steve, v25: the move squares mustn't hide the light or the sight cones):
  // the move squares first, then the lamp's pool and the searchlight, then the guards' sight cones
  const LAYER = { tiles: 1, light: 2, cones: 3 };

  const COL = {
    ground: 0x1a231c, yard: 0x222b23, hutWall: 0x3b423c, roof: 0x4a3f36, crate: 0x4a3e2a,
    tommy: 0x8fc76f, jerry: 0x8d949b, helmet: 0x4f5650, amber: 0xe9b13c, red: 0xe15c44,
    lamp: 0xf3db92, noise: 0x84c0e2, tree: 0x18301f, trunk: 0x3a2c20, wire: 0x7a817a, dog: 0x7a5a3a
  };

  let renderer, scene, camera, stage, spot;
  const handlers = { click: null, hover: null, turn: null, thud: null, step: null };
  let lastState = null;

  // =====================================================================
  // Small helpers
  // =====================================================================
  const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0 }, extra || {}));

  function box(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent || scene).add(m);
    return m;
  }

  // A flat shape lying on the ground, from points in board squares
  function flatShape(points, color, opacity, y, additive) {
    const shape = new THREE.Shape(points.map(([gx, gy]) => new THREE.Vector2(gx - COLS / 2, -(gy - ROWS / 2))));
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  }

  // The edge of a flat shape, as a line on the ground (a sight cone's outline)
  function flatOutline(points, color, opacity, y) {
    const pts = points.map(([gx, gy]) => new THREE.Vector3(gx - COLS / 2, y, gy - ROWS / 2));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    return new THREE.LineLoop(geo, mat);
  }

  function flatRing(inner, outer, color, opacity, x, z, y) {
    const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    return m;
  }

  // The squares next to a target (where the sapper can set its charge): one square all round it
  function targetSurround(t) {
    const cols = t.cells.map(([c]) => c), rows = t.cells.map(([, r]) => r);
    return { c0: Math.min(...cols) - 1, c1: Math.max(...cols) + 1, r0: Math.min(...rows) - 1, r1: Math.max(...rows) + 1 };
  }

  // A flat square frame on the ground round board squares c0..c1, r0..r1 (edges included), `width` thick
  function flatFrame(c0, r0, c1, r1, width, color, opacity, y) {
    const x0 = c0 - COLS / 2, x1 = c1 + 1 - COLS / 2;
    const z0 = r0 - ROWS / 2, z1 = r1 + 1 - ROWS / 2;
    // the shape is drawn in x and -z, then laid flat
    const outer = new THREE.Shape([[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]].map(([a, b]) => new THREE.Vector2(a, b)));
    const hole = new THREE.Path([[x0 + width, -z0 - width], [x0 + width, -z1 + width], [x1 - width, -z1 + width], [x1 - width, -z0 - width]].map(([a, b]) => new THREE.Vector2(a, b)));
    outer.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(outer), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  }

  function flatDisc(radius, color, opacity, x, z, y) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    return m;
  }

  // A dashed line on the ground through squares, with an arrowhead at the end
  function dashedPath(cells, color, y, parent) {
    const g = new THREE.Group();
    if (cells.length < 2) return g;
    const geo = new THREE.BufferGeometry().setFromPoints(cells.map(([c, r]) => new THREE.Vector3(wx(c), y, wz(r))));
    const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.9 }));
    line.computeLineDistances();
    g.add(line);
    const a = cells[cells.length - 2], b = cells[cells.length - 1];
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 8), new THREE.MeshBasicMaterial({ color }));
    head.position.set(wx(b[0]), y, wz(b[1]));
    head.lookAt(wx(b[0]) + (b[0] - a[0]), y, wz(b[1]) + (b[1] - a[1]));
    head.rotateX(Math.PI / 2);
    g.add(head);
    (parent || scene).add(g);
    return g;
  }

  // Text on a little card that always faces the camera
  function label(text, opts) {
    const o = Object.assign({ color: "#e1e4d6", bg: null, font: '600 46px "Barlow Condensed", sans-serif', h: 0.34, circle: false }, opts || {});
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    ctx.font = o.font;
    const w = o.circle ? 64 : Math.ceil(ctx.measureText(text).width) + 28;
    cv.width = w;
    cv.height = 64;
    ctx.font = o.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (o.bg) {
      ctx.fillStyle = o.bg;
      ctx.beginPath();
      if (o.circle) ctx.arc(32, 32, 29, 0, Math.PI * 2);
      else ctx.rect(0, 6, w, 52);
      ctx.fill();
    }
    ctx.fillStyle = o.color;
    ctx.fillText(text, w / 2, 35);
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(o.h * w / 64, o.h, 1);
    sp.renderOrder = 20;
    return sp;
  }

  function radialTexture(rgb, middle) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const ctx = cv.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},${middle || 0.55})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }

  // A guard's sight cone on the ground, cut short by anything solid
  function conePts(ox, oy, face, half, range) {
    const pts = [[ox, oy]];
    for (let a = face - half; a <= face + half + 0.001; a += 1.5) {
      const rad = a * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad);
      let t = 0;
      while (t < range) {
        const nt = t + 0.08;
        if (Rules.blocksSight(Math.floor(ox + dx * nt), Math.floor(oy + dy * nt))) break;
        t = nt;
      }
      pts.push([ox + dx * t, oy + dy * t]);
    }
    return pts;
  }

  // =====================================================================
  // Figures
  // =====================================================================
  // Change a man's model when his pose changes (painted miniatures on flocked bases, js/models.js);
  // kit is the weapon in his hands and which pose for it (Models.kitOfMan, Models.kitOfGuard)
  function setModel(e, side, pose, manId, kit, ringSide) {
    const look = side + ":" + pose + ":" + (kit ? kit.weapon + kit.variant : "");
    if (e.pose === look) return;
    if (e.model) e.fig.remove(e.model);
    e.model = Models.figure(side, pose, kit, ringSide);
    if (manId) e.model.traverse(o => { o.userData.manId = manId; });
    e.fig.add(e.model);
    e.pose = look;
  }

  function dogFigure(color) {
    const g = new THREE.Group();
    const mat = std(color);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.5), mat);
    body.position.y = 0.26;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.2), mat);
    head.position.set(0, 0.4, 0.3);
    [[-0.07, 0.17], [0.07, 0.17], [-0.07, -0.17], [0.07, -0.17]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), mat);
      leg.position.set(x, 0.08, z);
      g.add(leg);
    });
    body.castShadow = true;
    g.add(body, head);
    g.userData.inner = g;
    return g;
  }

  const faceToY = deg => Math.PI / 2 - deg * Math.PI / 180;

  // Repeatable random numbers, so the woods are the same each game
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

  // =====================================================================
  // The camp (built once)
  // =====================================================================
  const hutObjs = [];
  let lampParts = [];
  let sky = null;           // the sky's light: brightens as dawn comes       // the lamp's bulb, light and pool: off once it's shot out

  function buildCamp() {
    sky = new THREE.HemisphereLight(0x6f86a8, 0x14180f, 0.55);
    scene.add(sky);
    const moon = new THREE.DirectionalLight(0x9fb4d8, 0.55);
    moon.position.set(-10, 18, -6);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 50 });
    moon.shadow.bias = -0.0015;
    scene.add(moon);

    // the board: a flocked mat with worn paths (Steve's pick: a wargames table), and grass round it
    const around = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 8, ROWS + 8), std(0x1a2414));
    around.rotation.x = -Math.PI / 2;
    around.position.y = -0.01;
    around.receiveShadow = true;
    scene.add(around);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), std(0xffffff, { map: Models.groundTexture(D), roughness: 1 }));
    mat.rotation.x = -Math.PI / 2;
    mat.receiveShadow = true;
    scene.add(mat);
    scene.add(Models.tufts(D, tuftSkip, 700));

    // faint squares
    const pts = [];
    for (let c = 0; c <= COLS; c++) pts.push(new THREE.Vector3(c - COLS / 2, 0.01, -ROWS / 2), new THREE.Vector3(c - COLS / 2, 0.01, ROWS / 2));
    for (let r = 0; r <= ROWS; r++) pts.push(new THREE.Vector3(-COLS / 2, 0.01, r - ROWS / 2), new THREE.Vector3(COLS / 2, 0.01, r - ROWS / 2));
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05 })));

    // level 1's fence all round, or a level's wire square by square
    if (D.fence) buildWire();
    if (D.wire.length) buildWireCells();
    buildWoods();
    buildHuts();
    // levels 2 and 3 (Steve, v32): the river and the bridge, rooms with doors, sandbags, the targets
    buildRiver();
    buildRooms();

    // crates
    D.crates.forEach(([c, r]) => {
      const k = Models.crate();
      k.position.x = wx(c);
      k.position.z = wz(r);
      scene.add(k);
    });
    // sandbags
    D.sandbags.forEach(([c, r]) => {
      const bags = Models.sandbags();
      bags.position.set(wx(c), 0, wz(r));
      scene.add(bags);
    });

    // the targets for the charges: the radar dish, the bridge piers, the rocket ramps
    D.targets.forEach(buildTarget);

    // tower: legs, platform, rails, the searchlight (level 1)
    if (D.tower) buildTower();
    // the searchlight's light itself: on the tower, or on the patrol boat (it follows the boat)
    if (D.searchlight) {
      spot = new THREE.SpotLight(COL.lamp, 3, 16, 0.13, 0.45, 1.2);
      const sx = D.searchlight.boat ? 0 : D.searchlight.x - COLS / 2, sz = D.searchlight.boat ? 0 : D.searchlight.y - ROWS / 2;
      spot.position.set(sx, D.searchlight.boat ? 0.9 : 3.1, sz);
      scene.add(spot, spot.target);
      if (!D.searchlight.boat) {
        const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 12), std(0x777b77, { emissive: COL.lamp, emissiveIntensity: 0.6 }));
        lampHead.position.copy(spot.position);
        scene.add(lampHead);
      }
    }

    // lamp post and its pool of light
    if (D.lamp) buildLamp();

    // the alarm bell
    if (D.bell) {
      const [bc, br] = D.bell;
      box(0.07, 1.3, 0.07, std(0x4b4b45), wx(bc), 0.65, wz(br));
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.17, 0.22, 12, 1, true), std(COL.amber, { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
      bell.position.set(wx(bc), 1.25, wz(br));
      scene.add(bell);
    }

    // the weather: mist hangs low and close, rain falls (Steve, v32)
    buildWeather();
  }

  // The middle of a group of squares, in board units
  function middleOf(cells) {
    const cs = cells.map(([c]) => c), rs = cells.map(([, r]) => r);
    return { x: (Math.min(...cs) + Math.max(...cs) + 1) / 2 - COLS / 2, z: (Math.min(...rs) + Math.max(...rs) + 1) / 2 - ROWS / 2, w: Math.max(...cs) - Math.min(...cs) + 1 };
  }

  // A target for a charge: the radar dish on a stand, a bridge pier on each of its squares, or a rocket ramp
  function buildTarget(t) {
    const mid = middleOf(t.cells);
    if (t.model === "dish") {
      const dx = mid.x, dz = mid.z;
      box(0.2, 1.2, 0.2, std(0x555b56), dx, 0.6, dz);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), std(0x9aa09a, { side: THREE.DoubleSide, metalness: 0.3, roughness: 0.6 }));
      dish.position.set(dx, 0.75, dz + 0.35);
      dish.rotation.x = -Math.PI / 1.6;
      dish.castShadow = true;
      scene.add(dish);
    }
    if (t.model === "pier") {
      t.cells.forEach(([c, r]) => {
        const p = Models.pier();
        p.position.set(wx(c), 0, wz(r));
        scene.add(p);
      });
    }
    if (t.model === "ramp") {
      const ramp = Models.ramp(mid.w);
      ramp.position.set(mid.x, 0, mid.z);
      scene.add(ramp);
    }
  }

  // Level 1's watchtower: four legs, a platform and rails
  function buildTower() {
    const mid = middleOf(D.tower);
    const legMat = std(0x4b4237);
    [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].forEach(([dx, dz]) => box(0.1, 2.7, 0.1, legMat, mid.x + dx, 1.35, mid.z + dz));
    box(1.8, 0.1, 1.8, legMat, mid.x, 2.7, mid.z);
    box(1.8, 0.4, 0.05, legMat, mid.x, 2.95, mid.z - 0.9);
    box(1.8, 0.4, 0.05, legMat, mid.x, 2.95, mid.z + 0.9);
  }

  // A lamp post and its pool of light (shot out, it all goes)
  function buildLamp() {
    const lx = D.lamp.x - COLS / 2, lz = D.lamp.y - ROWS / 2;
    box(0.07, 2.0, 0.07, std(0x4a3a26), lx, 1.0, lz);
    box(0.4, 0.03, 0.03, std(0x2e3236), lx + 0.18, 1.98, lz);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 14, 1, true), std(0x2e4a3a, { side: THREE.DoubleSide, metalness: 0.4, roughness: 0.5 }));
    shade.position.set(lx + 0.36, 1.92, lz);
    scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c0 }));
    bulb.position.set(lx + 0.36, 1.88, lz);
    scene.add(bulb);
    const lampLight = new THREE.PointLight(COL.lamp, 1.6, 5, 2);
    lampLight.position.set(lx + 0.36, 1.8, lz);
    scene.add(lampLight);
    // the pool: brighter (Steve, v25), drawn over the move squares, with a ring where the light stops
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(D.lamp.r * 2.2, D.lamp.r * 2.2), new THREE.MeshBasicMaterial({ map: radialTexture("243,219,146", 0.85), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.05, lz);
    pool.renderOrder = LAYER.light;
    scene.add(pool);
    const poolEdge = flatRing(D.lamp.r - 0.07, D.lamp.r, COL.lamp, 0.55, lx, lz, 0.052);
    poolEdge.renderOrder = LAYER.light;
    scene.add(poolEdge);
    lampParts = [bulb, lampLight, pool, poolEdge];
  }

  // The river (level 2): a glinting sheet of water on each river square, and the bridge's deck and rails over it
  function buildRiver() {
    if (!D.water.length) return;
    const water = std(0x1d3a48, { roughness: 0.25, metalness: 0.3, transparent: true, opacity: 0.85 });
    D.water.forEach(([c, r]) => {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), water);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(wx(c), 0.02, wz(r));
      sheet.receiveShadow = true;
      scene.add(sheet);
    });
    if (!D.deck.length) return;
    // the deck: planks across the river, a rail along each side
    const t = Models.textures();
    const planks = std(0xffffff, { map: t.planks, roughness: 0.9 });
    const deck = middleOf(D.deck);
    const rows = D.deck.map(([, r]) => r);
    const depth = Math.max(...rows) - Math.min(...rows) + 1;
    box(deck.w + 0.4, 0.12, depth, planks, deck.x, 0.08, deck.z);
    const rail = std(0x3a2c20);
    [-1, 1].forEach(side => {
      const z = deck.z + side * (depth / 2 - 0.05);
      box(deck.w + 0.4, 0.06, 0.06, rail, deck.x, 0.55, z);
      for (let i = 0; i <= deck.w; i++) box(0.06, 0.45, 0.06, rail, deck.x - deck.w / 2 + i, 0.33, z);
    });
  }

  // Rooms with doors (levels 2 and 3): low walls you can see over from above, no roof, a wooden floor, and a door
  // frame with the door ajar on each door square. The walls fade when someone is behind them, like the huts
  function buildRooms() {
    if (!D.walls.length) return;
    const t = Models.textures();
    const wallMat = std(0xffffff, { map: t.brick, roughness: 1, transparent: true });
    const floorMat = std(0xffffff, { map: t.planks, roughness: 1 });
    const doorMat = std(0x4a3420, { transparent: true });
    const room = { meshes: [], mats: [wallMat, doorMat], op: 1, hidden: false };
    // each wall square: a block of brick
    D.walls.forEach(([c, r]) => {
      const m = box(1, 0.95, 1, wallMat, wx(c), 0.475, wz(r));
      m.userData.hut = room;
      room.meshes.push(m);
    });
    // each door square: a frame, and the door half open
    D.doors.forEach(([c, r]) => {
      const across = Rules.blocksMove(c - 1, r) && Rules.blocksMove(c + 1, r);
      const frame = new THREE.Group();
      [-0.45, 0.45].forEach(o => frame.add(box(0.1, 0.95, 0.1, doorMat, across ? o : 0, 0.475, across ? 0 : o, frame)));
      frame.add(box(across ? 1 : 0.1, 0.1, across ? 0.1 : 1, doorMat, 0, 0.9, 0, frame));
      const leaf = box(0.06, 0.8, 0.8, doorMat, 0, 0.42, 0, frame);
      leaf.position.set(across ? -0.42 : 0.3, 0.42, across ? 0.3 : -0.42);
      leaf.rotation.y = across ? 0.4 : Math.PI / 2 + 0.4;
      frame.position.set(wx(c), 0, wz(r));
      scene.add(frame);
      frame.traverse(o => { if (o.isMesh) { o.userData.hut = room; room.meshes.push(o); } });
    });
    hutObjs.push(room);
    // the floor and the name of each room
    (D.rooms || []).forEach(rm => {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(rm.w - 2, rm.h - 2), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(rm.x + rm.w / 2 - COLS / 2, 0.015, rm.y + rm.h / 2 - ROWS / 2);
      floor.receiveShadow = true;
      scene.add(floor);
      const name = label(rm.name, { font: '400 42px "Special Elite", monospace', h: 0.42 });
      name.position.set(rm.x + rm.w / 2 - COLS / 2, 1.6, rm.y - ROWS / 2 + 0.2);
      scene.add(name);
    });
  }

  // A level's wire, square by square (level 3): a post on each, three strands to the next
  function buildWireCells() {
    const strand = Models.wireMat();
    const has = new Set(D.wire.map(([c, r]) => c + "," + r));
    D.wire.forEach(([c, r]) => {
      const p = Models.post();
      p.position.x += wx(c);
      p.position.z = wz(r);
      scene.add(p);
      // strands to the neighbours to the east and south (so each run is drawn once)
      [[1, 0], [0, 1]].forEach(([dx, dy]) => {
        if (!has.has((c + dx) + "," + (r + dy))) return;
        [0.3, 0.62, 0.94].forEach(h => scene.add(Models.wire(new THREE.Vector3(wx(c), h, wz(r)), new THREE.Vector3(wx(c + dx), h, wz(r + dy)), strand, 0.035)));
      });
    });
  }

  // The weather (Steve, v32): river mist hangs close and pale; heavy rain falls in streaks
  let rain = null;
  function buildWeather() {
    if (D.weather.midCut || D.weather.farCut) scene.fog = new THREE.Fog(0x1a2228, 14, 34);
    if (D.weather.noiseScale >= 1) return;
    const count = 1400;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * (COLS + 6), y = Math.random() * 9, z = (Math.random() - 0.5) * (ROWS + 6);
      pos.set([x, y, z, x + 0.05, y - 0.35, z + 0.02], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.35, depthWrite: false }));
    scene.add(rain);
  }

  // Each frame: the rain falls, and starts again at the top
  function updateRain(dt) {
    if (!rain) return;
    const pos = rain.geometry.attributes.position.array;
    for (let i = 0; i < pos.length; i += 6) {
      pos[i + 1] -= dt * 9; pos[i + 4] -= dt * 9;
      pos[i] += dt * 1.2; pos[i + 3] += dt * 1.2;
      if (pos[i + 4] < 0) {
        pos[i + 1] += 9; pos[i + 4] += 9;
        pos[i] -= 1.2; pos[i + 3] -= 1.2;
      }
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }

  function buildWire() {
    const F = D.fence;
    const x0 = F.x0 + 0.5 - COLS / 2, x1 = F.x1 + 0.5 - COLS / 2, z0 = F.y0 + 0.5 - ROWS / 2, z1 = F.y1 + 0.5 - ROWS / 2;
    const gapTop = D.gap[0][1] - ROWS / 2, gapBottom = D.gap[D.gap.length - 1][1] + 1 - ROWS / 2;
    // rough wooden posts with three strands of barbed wire sagging between them (Steve's pick)
    const strand = Models.wireMat();
    const runs = [[[x0, gapTop], [x0, z0]], [[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, gapBottom]]];
    runs.forEach(([a, b]) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.round(len));
      const spots = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        spots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      spots.forEach(([x, z]) => {
        const p = Models.post();
        p.position.x += x;
        p.position.z = z;
        scene.add(p);
      });
      for (let i = 0; i < spots.length - 1; i++) {
        [0.3, 0.62, 0.94].forEach(h => scene.add(Models.wire(new THREE.Vector3(spots[i][0], h, spots[i][1]), new THREE.Vector3(spots[i + 1][0], h, spots[i + 1][1]), strand, 0.035)));
      }
    });
    // the cut ends curl back
    const cut = label("cut wire", { color: "#8fc76f", h: 0.28 });
    cut.position.set(x0, 1.25, (gapTop + gapBottom) / 2);
    scene.add(cut);
  }

  // The woods to look at (level 1's edges), and the trees that block sight and movement (levels 2 and 3)
  function buildWoods() {
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const starts = new Set(D.squad.map(m => m.c + "," + m.r));
    const cells = D.woods.concat(D.trees);
    cells.forEach(([c, r]) => {
      if (starts.has(c + "," + r)) return;
      const tree = Models.pine();
      tree.position.set(wx(c) + (rnd() - 0.5) * 0.5, 0, wz(r) + (rnd() - 0.5) * 0.5);
      scene.add(tree);
      // a tree out in the play area fades when it hides someone, like the huts (v32)
      const edge = c <= 0 || c >= COLS - 1 || r <= 0 || r >= ROWS - 1;
      if (!edge && D.trees.some(([x, y]) => x === c && y === r)) fadeable(tree);
    });
  }

  // Where grass tufts may grow: not on huts, crates, posts or the worn paths
  function tuftSkip(c, r) {
    if (Rules.isWater(c, r)) return true;
    if (Rules.blocksMove(c, r) && !(c <= 1 || c >= 23 || r === 0)) return true;
    const x = c + 0.5, y = r + 0.5;
    return D.paths.some(path => path.some((p, i) => {
      if (!i) return false;
      const [ax, ay] = path[i - 1], [bx, by] = p;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      return Math.hypot(x - (ax + (bx - ax) * t), y - (ay + (by - ay) * t)) < 0.6;
    }));
  }

  // Let a model fade when it hides one of the men (its materials become its own, so only it fades)
  function fadeable(model) {
    const obj = { meshes: [], mats: [], op: 1, hidden: false };
    model.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.transparent = true;
      o.userData.hut = obj;
      obj.meshes.push(o);
      obj.mats.push(o.material);
    });
    hutObjs.push(obj);
  }

  // Huts: wooden barracks (Steve's pick); every part fades when it hides one of the men
  function buildHuts() {
    D.huts.forEach(h => {
      const cx = h.x + h.w / 2 - COLS / 2, cz = h.y + h.h / 2 - ROWS / 2;
      // the door where the rules want it: the HQ's by the safe, the barracks' where men come out
      let doorX;
      if (h.doorAt !== undefined) doorX = h.doorAt + 0.5 - (h.x + h.w / 2);
      const model = Models.barrackHut(h.w - 0.1, h.h - 0.1, doorX);
      model.position.set(cx, 0, cz);
      scene.add(model);
      const name = label(h.name, { font: '400 42px "Special Elite", monospace', h: 0.42 });
      name.position.set(cx, 2.45, cz);
      scene.add(name);
      const hut = { meshes: [], mats: [], op: 1, hidden: false };
      model.traverse(o => {
        if (!o.isMesh) return;
        o.userData.hut = hut;
        hut.meshes.push(o);
        if (!hut.mats.includes(o.material)) hut.mats.push(o.material);
      });
      hutObjs.push(hut);
    });
  }

  // =====================================================================
  // Things that change: men, guards, bodies, cones, overlays
  // =====================================================================
  const ents = {};          // id -> { fig, seq, queue, goal, face, tag, icon }
  let coneGroup, beamMesh, overlay, markers, papersMark;
  const chargeMarks = [];   // a red frame round each target, green once its charge is set
  const beamMat = () => new THREE.MeshBasicMaterial({ color: COL.lamp, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  let beamShown = D.searchlight ? D.searchlight.start : 0;
  let conesDirty = true;
  const flashes = [];       // floating words
  const ripples = [];       // noise rings spreading out
  const fallers = [];       // men, guards and dogs toppling over as they die (then their body shows)
  const stones = [];        // stones in the air, bouncing, then lying there a moment
  const puffs = [];         // little puffs of dust where a stone lands
  const lunges = [];        // a knife man darting at his target and back
  const speeches = [];      // speech bubbles over the guards: "Huh?", "Achtung!"
  const shots = [];         // muzzle flashes and the line of a shot, fading fast

  const icons = {};
  function icon(kind) {
    if (!icons[kind]) {
      const look = {
        // every guard shows his alert level (Steve, 2026-11-30), in the camp alert box's colours
        calm: ["–", "#8fc76f"], suspicious: ["?", "#e9b13c"], alerted: ["!", "#e15c44"], hunting: ["!!", "#b8321f"]
      }[kind];
      icons[kind] = look;
    }
    const [t, bg] = icons[kind];
    return label(t, { color: "#0e1210", bg, circle: true, h: 0.42, font: '700 46px "Barlow Condensed", sans-serif' });
  }

  function makeEnt(id, fig, c, r, face, seq) {
    scene.add(fig);
    const e = { id, fig, seq, queue: [], goal: { x: wx(c), z: wz(r) }, face: face, tag: null, icon: null, iconKind: null };
    fig.position.set(wx(c), 0, wz(r));
    fig.rotation.y = faceToY(face);
    ents[id] = e;
    return e;
  }

  // A picked man or guard hops on his base, like Hedgerow's pieces (Steve, v22)
  const HOP = { height: 0.12, time: 0.34 };   // how high (squares) and how long (seconds)
  let hop = null;                             // { ent, t }: the figure hopping now
  function bounce(kind, id) {
    const e = ents[(kind === "man" ? "m" : "g") + id];
    if (!e || !e.model) return;
    // one at a time: a hop still going lands at once
    if (hop && hop.ent.model) hop.ent.model.position.y = 0;
    hop = { ent: e, t: 0 };
  }
  // Lift the hopping figure for this frame
  function updateHop(dt) {
    if (!hop) return;
    hop.t += dt;
    const model = hop.ent.model;
    const k = hop.t / HOP.time;
    // landed (or his model changed under him): back on the table
    if (!model || k >= 1) { if (model) model.position.y = 0; hop = null; return; }
    model.position.y = HOP.height * Math.sin(Math.PI * k);
  }

  function dropEnt(id) {
    const e = ents[id];
    if (!e) return;
    scene.remove(e.fig);
    delete ents[id];
  }

  // Take everything that moves off the table at once (loading a save): the next sync puts it all back where it is,
  // with nobody walking there or falling over
  function clear() {
    // anyone still toppling over: gone, his body shown
    fallers.forEach(f => { scene.remove(f.fig); f.body.fig.visible = true; });
    fallers.length = 0;
    // every man, guard, dog and body
    Object.keys(ents).forEach(dropEnt);
  }

  // The body that a man, guard or dog leaves behind: guard "g1" leaves body "bb1", man "mK" body "bbK", a dog "bbdog4"
  function bodyEntOf(id) {
    // a dog "dog4" leaves body "bdog4", drawn as "bbdog4"
    if (id.startsWith("dog")) return "bb" + id;
    return "bb" + id.slice(1);
  }

  // He topples over backwards where he stood (he ends on his back, Steve v22); his body only shows once he's down
  function startFall(id, body) {
    const e = ents[id];
    delete ents[id];
    // his alert icon and letter go at once
    if (e.icon) e.fig.remove(e.icon);
    if (e.tag) e.fig.remove(e.tag);
    // tip him backwards, on his own heading
    e.fig.rotation.order = "YXZ";
    // the body waits for him to land
    body.fig.visible = false;
    // a moment's pause first, so a knife man can reach him
    fallers.push({ fig: e.fig, body, t: -FALL_DELAY });
  }

  // Each frame: tip the fallers over, then swap each for his body
  function updateFalls(dt) {
    for (let i = fallers.length - 1; i >= 0; i--) {
      const f = fallers[i];
      f.t += dt;
      // how far over he is: 0 standing, 1 flat
      const k = Math.max(0, Math.min(1, f.t / FALL_TIME));
      // speeding up as he goes, like a real fall
      f.fig.rotation.x = -k * k * Math.PI / 2;
      // down: the body takes his place, with a thud
      if (k >= 1) {
        scene.remove(f.fig);
        f.body.fig.visible = true;
        fallers.splice(i, 1);
        if (handlers.thud) handlers.thud();
      }
    }
  }

  // A stone thrown from one square to another: it flies in an arc, bounces twice and lies there a moment
  function throwStone(fc, fr, c, r, onLand) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1), new THREE.MeshLambertMaterial({ color: 0xc9c8ba, transparent: true }));
    mesh.castShadow = true;
    scene.add(mesh);
    // from his hand to the middle of the square
    const from = { x: wx(fc), y: 0.9, z: wz(fr) };
    const to = { x: wx(c), y: 0.1, z: wz(r) };
    // further throws go higher and take longer
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    const flight = Math.min(1.1, 0.45 + dist * 0.08);
    const peak = 1.2 + dist * 0.25;
    stones.push({ mesh, from, to, flight, peak, t: 0, landed: false, onLand });
    mesh.position.set(from.x, from.y, from.z);
    return flight;
  }

  // Each frame: move each stone along its arc, then its bounces, then fade it
  function updateStones(dt) {
    for (let i = stones.length - 1; i >= 0; i--) {
      const s = stones[i];
      s.t += dt;
      const p = s.mesh.position;
      if (s.t < s.flight) {
        // in the air: a straight line across, an arc up and down
        const k = s.t / s.flight;
        p.x = s.from.x + (s.to.x - s.from.x) * k;
        p.z = s.from.z + (s.to.z - s.from.z) * k;
        p.y = s.from.y + (s.to.y - s.from.y) * k + s.peak * 4 * k * (1 - k);
        s.mesh.rotation.x += dt * 14;
        s.mesh.rotation.z += dt * 9;
        continue;
      }
      // the first time it hits the ground: dust, and the clatter
      if (!s.landed) {
        s.landed = true;
        dustPuff(s.to.x, s.to.z);
        if (s.onLand) s.onLand();
      }
      // two little bounces on along the same line, then still
      const after = s.t - s.flight;
      const len = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z) || 1;
      const dirX = (s.to.x - s.from.x) / len * 0.25;
      const dirZ = (s.to.z - s.from.z) / len * 0.25;
      let hop = 0;
      if (after < 0.25) hop = Math.sin(after / 0.25 * Math.PI) * 0.22;
      else if (after < 0.4) hop = Math.sin((after - 0.25) / 0.15 * Math.PI) * 0.07;
      const slide = Math.min(1, after / 0.4);
      p.x = s.to.x + dirX * slide;
      p.z = s.to.z + dirZ * slide;
      p.y = s.to.y + hop;
      // it lies there a while, then fades away
      if (after > 2.5) s.mesh.material.opacity = Math.max(0, 1 - (after - 2.5) / 0.8);
      if (after > 3.3) {
        scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        stones.splice(i, 1);
      }
    }
  }

  // A small puff of dust on the ground that spreads and fades
  function dustPuff(x, z) {
    const m = flatDisc(0.3, 0xb9b39a, 0.55, x, z, 0.06);
    scene.add(m);
    puffs.push({ m, t: 0 });
  }

  function updatePuffs(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const f = puffs[i];
      f.t += dt;
      const s = 1 + f.t * 3;
      f.m.scale.set(s, s, s);
      f.m.material.opacity = Math.max(0, 0.55 * (1 - f.t / 0.7));
      if (f.t > 0.7) {
        scene.remove(f.m);
        f.m.geometry.dispose();
        f.m.material.dispose();
        puffs.splice(i, 1);
      }
    }
  }

  // A knife man darts most of the way to his target and back again
  function lunge(fc, fr, c, r) {
    // the man standing on the square he struck from
    const found = Object.entries(ents).find(([id, x]) => id.charAt(0) === "m" && Math.abs(x.goal.x - wx(fc)) < 0.01 && Math.abs(x.goal.z - wz(fr)) < 0.01);
    if (!found) return;
    const ent = found[1];
    // most of the way to his target
    const dx = (wx(c) - wx(fc)) * 0.6;
    const dz = (wz(r) - wz(fr)) * 0.6;
    lunges.push({ ent, home: { x: ent.goal.x, z: ent.goal.z }, dx, dz, t: 0 });
  }

  // Each frame: move each lunging man's goal out and back
  function updateLunges(dt) {
    for (let i = lunges.length - 1; i >= 0; i--) {
      const l = lunges[i];
      l.t += dt;
      // out and back on a smooth curve
      const k = Math.sin(Math.min(1, l.t / LUNGE_TIME) * Math.PI);
      l.ent.goal = { x: l.home.x + l.dx * k, z: l.home.z + l.dz * k };
      if (l.t >= LUNGE_TIME) {
        l.ent.goal = { x: l.home.x, z: l.home.z };
        lunges.splice(i, 1);
      }
    }
  }

  // A speech bubble drawn on a canvas: rounded, with a little tail pointing down to the speaker
  function speechSprite(text, edge) {
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    const font = '700 50px "Barlow Condensed", sans-serif';
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 44;
    const h = 96;
    cv.width = w;
    cv.height = h;
    // the bubble: a rounded box with a tail, pale with a border in the speaker's mood
    const box = { x: 4, y: 4, w: w - 8, h: 62, r: 16 };
    ctx.beginPath();
    ctx.moveTo(box.x + box.r, box.y);
    ctx.arcTo(box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.r);
    ctx.arcTo(box.x + box.w, box.y + box.h, box.x, box.y + box.h, box.r);
    ctx.lineTo(w / 2 + 12, box.y + box.h);
    ctx.lineTo(w / 2, h - 4);
    ctx.lineTo(w / 2 - 12, box.y + box.h);
    ctx.arcTo(box.x, box.y + box.h, box.x, box.y, box.r);
    ctx.arcTo(box.x, box.y, box.x + box.w, box.y, box.r);
    ctx.closePath();
    ctx.fillStyle = "#f1ecdc";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = edge;
    ctx.stroke();
    // the words
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#14110d";
    ctx.fillText(text, w / 2, box.y + box.h / 2 + 2);
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.renderOrder = 22;
    // world size: half a square high per 64 pixels
    sp.userData.size = { x: 0.5 * w / 64, y: 0.5 * h / 64 };
    return sp;
  }

  // A guard says something: a bubble pops up over his head, stays a moment, then fades
  function speak(text, c, r, edge, high) {
    const sp = speechSprite(text, edge);
    sp.position.set(wx(c), high ? 4.7 : 2.45, wz(r));
    sp.scale.set(0.01, 0.01, 1);
    scene.add(sp);
    speeches.push({ sp, t: 0 });
  }

  function updateSpeeches(dt) {
    for (let i = speeches.length - 1; i >= 0; i--) {
      const b = speeches[i];
      b.t += dt;
      // pop in with a little overshoot, hold, then fade
      const k = Math.min(1, b.t / 0.18);
      const pop = k < 1 ? k * (1.15 - 0.15 * k) : 1;
      const size = b.sp.userData.size;
      b.sp.scale.set(size.x * pop, size.y * pop, 1);
      b.sp.material.opacity = b.t < SPEECH_TIME ? 1 : Math.max(0, 1 - (b.t - SPEECH_TIME) / 0.4);
      if (b.t > SPEECH_TIME + 0.4) {
        scene.remove(b.sp);
        b.sp.material.map.dispose();
        b.sp.material.dispose();
        speeches.splice(i, 1);
      }
    }
  }

  // A shot: a flash at the muzzle, then a glowing yellow tracer flying to the target (Steve: one a round, so a
  // burst from the Sten is several). Gives the seconds until the last round arrives
  function muzzle(c, r, tc, tr, quiet, rounds) {
    // the tower guard fires from up his tower
    const up = D.tower && D.tower.some(([x, y]) => x === c && y === r) ? 3.6 : 0.9;
    const from = new THREE.Vector3(wx(c), up, wz(r));
    const to = new THREE.Vector3(wx(tc), 0.8, wz(tr));
    const count = rounds || 1;
    // how long each round takes to get there
    const travel = Math.max(TRACER_MIN_TIME, from.distanceTo(to) / TRACER_SPEED);
    for (let i = 0; i < count; i++) {
      // each round a moment after the last, a hair off the line
      const wobble = new THREE.Vector3((Math.random() - 0.5) * 0.15 * i, (Math.random() - 0.5) * 0.1 * i, (Math.random() - 0.5) * 0.15 * i);
      shots.push({ from: from.clone(), to: to.clone().add(wobble), travel, t: -i * BURST_GAP, quiet, rod: null, flash: null });
    }
    const arrives = (count - 1) * BURST_GAP + travel;
    // anyone this shot kills waits for it to reach him before he falls
    fallers.forEach(f => { if (f.t < 0.05) f.t = Math.min(f.t, -arrives); });
    return arrives;
  }

  let flashTex = null;
  function flashTexture() {
    if (!flashTex) flashTex = radialTexture("255,255,255");
    return flashTex;
  }

  // A tracer: a short glowing yellow rod, with a soft glow round it
  function tracerRod() {
    const g = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, TRACER_LENGTH, 6), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true }));
    // the cylinder stands up its own y axis: lay it along z, the way it flies
    rod.rotation.x = Math.PI / 2;
    g.add(rod);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), color: 0xffd040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(0.9, 0.9, 1);
    g.add(glow);
    g.renderOrder = 19;
    return g;
  }

  function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.t += dt;
      // not fired yet (later rounds of a burst)
      if (s.t < 0) continue;
      // fired: the muzzle flash and the tracer appear
      if (!s.rod) {
        s.rod = tracerRod();
        s.rod.position.copy(s.from);
        s.rod.lookAt(s.to);
        scene.add(s.rod);
        const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), color: s.quiet ? 0xbfd3e0 : 0xffc060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        const size = s.quiet ? 0.5 : 1.3;
        flash.scale.set(size, size, 1);
        flash.position.copy(s.from);
        scene.add(flash);
        s.flash = flash;
      }
      // the flash is gone in a blink
      s.flash.material.opacity = Math.max(0, 1 - s.t / 0.12);
      // the tracer flies along the line
      const k = Math.min(1, s.t / s.travel);
      s.rod.position.lerpVectors(s.from, s.to, k);
      // there: gone
      if (k >= 1) {
        scene.remove(s.rod);
        scene.remove(s.flash);
        s.rod.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        s.flash.material.dispose();
        shots.splice(i, 1);
      }
    }
  }

  // Queue a walk along the path the rules took, or snap to where they say
  function routeEnt(e, thing) {
    if (thing.moveSeq !== e.seq) {
      e.seq = thing.moveSeq;
      e.queue = (thing.path || []).map(([c, r]) => ({ x: wx(c), z: wz(r) }));
      conesDirty = true;
    }
    e.goal = { x: wx(thing.c), z: wz(thing.r) };
  }

  function setIcon(e, kind, height) {
    if (e.iconKind === kind) return;
    if (e.icon) e.fig.remove(e.icon);
    e.icon = null;
    e.iconKind = kind;
    if (!kind) return;
    e.icon = icon(kind);
    e.icon.position.set(0, height, 0);
    e.fig.add(e.icon);
  }

  const poseOf = { crawl: "prone", sneak: "crouch", run: "run" };
  const tagHeight = { prone: 0.6, crouch: 0.85, run: 1.05 };

  function sync(st) {
    lastState = st;
    const live = new Set();

    // the squad
    st.squad.forEach(m => {
      if (!m.alive) return;
      // his own weapon in his hands
      const id = "m" + m.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        e = makeEnt(id, new THREE.Group(), m.c, m.r, 0, m.moveSeq);
      }
      // his marker: green, or grey once he has moved and acted (Steve, v22)
      const done = Rules.isDone(m);
      if (!e.tag || e.tagDone !== done) {
        if (e.tag) e.fig.remove(e.tag);
        e.tag = label(m.id, { color: "#0e1210", bg: done ? "#6f7670" : "#8fc76f", circle: true, h: 0.36, font: '700 42px "Barlow Condensed", sans-serif' });
        e.tagDone = done;
        e.fig.add(e.tag);
      }
      routeEnt(e, m);
      e.face = m.face;
      // lying flat in the river; in a German uniform he looks like one of them, but keeps his blue ring (v32)
      const pose = m.dragging || Rules.isWater(m.c, m.r) ? "prone" : poseOf[m.pace];
      setModel(e, m.disguised ? "de" : "uk", pose, m.id, Models.kitOfMan(m), "uk");
      e.tag.position.y = tagHeight[pose];
      // the papers ride above whoever carries them
      const carrying = st.papers.where === "carried" && st.papers.carrier === m.id;
      if (carrying && !e.papers) {
        e.papers = label("papers", { color: "#0e1210", bg: "#e1e4d6", h: 0.26 });
        e.papers.position.y = 1.45;
        e.fig.add(e.papers);
      }
      if (!carrying && e.papers) { e.fig.remove(e.papers); e.papers = null; }
      // a man on overwatch says so over his head
      if (m.overwatch && !e.watch) {
        e.watch = label("overwatch", { color: "#0e1210", bg: "#e9b13c", h: 0.24 });
        e.watch.position.y = 1.25;
        e.fig.add(e.watch);
      }
      if (!m.overwatch && e.watch) { e.fig.remove(e.watch); e.watch = null; }
      if (m.frozen && !e.frozen) {
        e.frozen = label("frozen", { color: "#0e1210", bg: "#84c0e2", h: 0.24 });
        e.frozen.position.y = 1.25;
        e.fig.add(e.frozen);
      }
      if (!m.frozen && e.frozen) { e.fig.remove(e.frozen); e.frozen = null; }
    });

    // the guards
    st.guards.forEach((g, i) => {
      if (g.state === "dead") return;
      const id = "g" + g.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        e = makeEnt(id, new THREE.Group(), g.c, g.r, g.face, g.moveSeq);
        // the tower guard stands up his tower; the patrol boat's crew stand on the boat
        const upTower = g.tower && !g.boat;
        if (upTower) e.fig.position.set(D.searchlight.x - COLS / 2 - 0.3, 2.75, D.searchlight.y - ROWS / 2 - 0.3);
        e.tower = upTower;
        if (g.boat) e.lift = 0.16;
        const tagText = upTower ? "T" : g.id.replace("S", "");
        e.tag = label(tagText, { color: "#0e1210", bg: "#a9afb4", circle: true, h: 0.3, font: '700 40px "Barlow Condensed", sans-serif' });
        e.tag.position.y = 1.25;
        e.fig.add(e.tag);
      }
      // rifle slung while calm or wondering; at the shoulder once he has seen you
      setModel(e, "de", (g.state === "alerted" || g.state === "hunting") ? "aim" : "guard", null, Models.kitOfGuard(g, i));
      if (!e.tower) routeEnt(e, g);
      e.face = g.face;
      setIcon(e, g.state, 1.7);
    });

    // the patrol boat itself (level 2): it stays on the river, crew or no crew
    const boatGuard = st.guards.find(g => g.boat);
    if (boatGuard) {
      live.add("vessel");
      let e = ents.vessel;
      if (!e) {
        e = makeEnt("vessel", Models.boat(), boatGuard.c, boatGuard.r, boatGuard.face, boatGuard.moveSeq);
        e.vessel = true;
      }
      routeEnt(e, boatGuard);
      e.face = boatGuard.face;
    }

    // the dogs, each trotting behind its handler
    st.dogs.forEach(dg => {
      if (!dg.alive) return;
      live.add(dg.id);
      let e = ents[dg.id];
      if (!e) e = makeEnt(dg.id, dogFigure(COL.dog), dg.c, dg.r, 180, dg.moveSeq);
      routeEnt(e, dg);
    });

    // bodies
    st.bodies.forEach(b => {
      const id = "b" + b.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        const fig = b.kind === "dog" ? dogFigure(0x4a3828) : Models.figure(b.kind === "commando" ? "uk" : "de", "dead");
        e = makeEnt(id, fig, b.c, b.r, 30 + (b.c * 47 + b.r * 13) % 120, b.moveSeq);
        if (b.kind === "dog") { fig.rotation.z = Math.PI / 2; fig.position.y = 0.12; }
      }
      routeEnt(e, b);
    });

    // gone this time: anyone who has just died topples over first; anything else just goes
    Object.keys(ents).forEach(id => {
      if (live.has(id)) return;
      const bodyId = bodyEntOf(id);
      if (ents[bodyId]) startFall(id, ents[bodyId]);
      else dropEnt(id);
    });

    // the papers lying on the ground, the papers and charge rings
    if (papersMark) papersMark.visible = st.papers.where === "safe";
    lampParts.forEach(o => { o.visible = st.lampOn; });
    // dawn: the sky and the light brighten over the last rounds; at dusk (level 2) the first rounds are lighter
    const dawn = D.DAWN_LIGHT_ROUNDS ? Rules.dawnLight(st) / D.DAWN_LIGHT_ROUNDS : (st.round <= D.weather.duskRounds ? 0.6 - st.round * 0.15 : 0);
    // a touch more light in the rain (level 3), so the dark forest still reads
    sky.intensity = 0.55 + dawn * 0.6 + (D.weather.noiseScale < 1 ? 0.2 : 0);
    sky.color.setHex(dawn > 0 ? 0x9fb0c8 : 0x6f86a8);
    scene.background.setRGB(0.043 + dawn * 0.2, 0.063 + dawn * 0.22, 0.051 + dawn * 0.3);
    scene.fog.color.copy(scene.background);
    chargeMarks.forEach(m => { m.material.color.setHex(st.charges[m.userData.target] ? COL.tommy : COL.red); });
    if (st.papers.where === "ground") {
      dropped.visible = true;
      dropped.position.set(wx(st.papers.c), 0.6, wz(st.papers.r));
    } else dropped.visible = false;

    conesDirty = true;
  }

  // Sight cones, coloured by how worried each guard is (drawn once the men have stopped walking)
  function rebuildCones(st) {
    while (coneGroup.children.length) {
      const c = coneGroup.children[0];
      coneGroup.remove(c);
      c.geometry.dispose();
      c.material.dispose();
    }
    // how far the guards see in this level's weather and light
    const ranges = Rules.sightRanges(st);
    st.guards.forEach(g => {
      if (g.state === "dead" || g.tower) return;
      const col = g.state === "calm" ? 0xb8c0c6 : (g.state === "suspicious" ? COL.amber : COL.red);
      const ox = g.c + 0.5, oy = g.r + 0.5;
      // how far he sees runners and lit men, and (stronger) how far he sees anyone; each with its edge drawn
      // (Steve, v25: a bit more obvious, and over the move squares)
      const far = conePts(ox, oy, g.face, D.SIGHT_HALF, ranges.mid + 0.5);
      const near = conePts(ox, oy, g.face, D.SIGHT_HALF, ranges.close + 0.5);
      coneGroup.add(flatShape(far, col, 0.13, 0.055));
      coneGroup.add(flatShape(near, col, 0.24, 0.058));
      coneGroup.add(flatOutline(far, col, 0.45, 0.062));
      coneGroup.add(flatOutline(near, col, 0.75, 0.064));
    });
    coneGroup.children.forEach(c => { c.renderOrder = LAYER.cones; });
    // each dog's nose
    st.dogs.forEach(dg => {
      if (!dg.alive) return;
      coneGroup.add(flatRing(D.SMELL + 0.42, D.SMELL + 0.5, 0xb08a5c, 0.7, wx(dg.c), wz(dg.r), 0.04));
      coneGroup.add(flatDisc(D.SMELL + 0.42, 0x8a6a45, 0.1, wx(dg.c), wz(dg.r), 0.035));
    });
  }

  // Overlays the page asks for: reachable squares, the hovered path, a noise ring, targets, selection
  let overlayOpts = {};
  function setOverlay(opts) {
    overlayOpts = opts || {};
    while (overlay.children.length) {
      const c = overlay.children[0];
      overlay.remove(c);
      c.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
    const o = overlayOpts;
    if (o.reach) {
      const tileGeo = new THREE.PlaneGeometry(0.86, 0.86);
      // one colour a pace (Steve, v19): green crawl, yellow sneak, orange run; a lit square a little brighter
      const paceMats = {};
      Object.keys(PACE_COL).forEach(p => {
        paceMats[p] = {
          dark: new THREE.MeshBasicMaterial({ color: PACE_COL[p], transparent: true, opacity: 0.2, depthWrite: false }),
          lit: new THREE.MeshBasicMaterial({ color: PACE_COL[p], transparent: true, opacity: 0.3, depthWrite: false })
        };
      });
      o.reach.forEach(t => {
        const mats = paceMats[t.pace || "crawl"];
        const m = new THREE.Mesh(tileGeo, t.lit ? mats.lit : mats.dark);
        m.rotation.x = -Math.PI / 2;
        m.position.set(wx(t.c), 0.045, wz(t.r));
        m.renderOrder = LAYER.tiles;
        overlay.add(m);
      });
    }
    if (o.path && o.path.length) {
      dashedPath(o.path, o.danger ? COL.red : COL.tommy, 0.08, overlay);
      const last = o.path[o.path.length - 1];
      const ring = flatRing(0.36, 0.46, o.danger ? COL.red : 0xffffff, 0.9, wx(last[0]), wz(last[1]), 0.07);
      overlay.add(ring);
      if (o.noise > 0) {
        overlay.add(flatRing(o.noise + 0.44, o.noise + 0.5, COL.noise, 0.9, wx(last[0]), wz(last[1]), 0.06));
        overlay.add(flatDisc(o.noise + 0.44, COL.noise, 0.07, wx(last[0]), wz(last[1]), 0.055));
      }
    }
    // where a stone can land (amber), and how far its clatter carries from the hovered square
    if (o.stone) {
      const tileGeo = new THREE.PlaneGeometry(0.86, 0.86);
      const tileMat = new THREE.MeshBasicMaterial({ color: COL.amber, transparent: true, opacity: 0.16, depthWrite: false });
      o.stone.cells.forEach(([c, r]) => {
        const m = new THREE.Mesh(tileGeo, tileMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(wx(c), 0.045, wz(r));
        overlay.add(m);
      });
      if (o.stone.hover) {
        const { c, r } = o.stone.hover, n = o.stone.noise;
        overlay.add(flatRing(0.36, 0.46, COL.amber, 1, wx(c), wz(r), 0.07));
        overlay.add(flatRing(n + 0.44, n + 0.5, COL.noise, 0.9, wx(c), wz(r), 0.06));
        overlay.add(flatDisc(n + 0.44, COL.noise, 0.07, wx(c), wz(r), 0.055));
      }
    }
    // binoculars: a ghost of each guard where he'll be after his move, his path, and his sight from there
    (o.ghosts || []).forEach(gh => {
      if (gh.path.length) dashedPath([gh.from].concat(gh.path), COL.noise, 0.09, overlay);
      overlay.add(flatShape(conePts(gh.c + 0.5, gh.r + 0.5, gh.face, D.SIGHT_HALF, D.MID + 0.5), COL.noise, 0.1, 0.05));
      overlay.add(flatRing(0.3, 0.42, COL.noise, 0.9, wx(gh.c), wz(gh.r), 0.08));
      overlay.add(flatDisc(0.3, COL.noise, 0.25, wx(gh.c), wz(gh.r), 0.075));
      // a little arrow for which way he'll face
      const rad = gh.face * Math.PI / 180;
      const tip = flatShape([[gh.c + 0.5 + Math.cos(rad) * 0.6, gh.r + 0.5 + Math.sin(rad) * 0.6], [gh.c + 0.5 + Math.cos(rad + 2.5) * 0.3, gh.r + 0.5 + Math.sin(rad + 2.5) * 0.3], [gh.c + 0.5 + Math.cos(rad - 2.5) * 0.3, gh.r + 0.5 + Math.sin(rad - 2.5) * 0.3]], COL.noise, 0.9, 0.085);
      overlay.add(tip);
    });
    if (o.selected) {
      overlay.add(flatRing(0.4, 0.48, 0xffffff, 1, wx(o.selected.c), wz(o.selected.r), 0.07));
    }
    (o.targets || []).forEach(t => {
      const r = flatRing(0.45, 0.56, COL.red, 1, wx(t.c), wz(t.r), t.tower ? 2.8 : 0.08);
      r.userData.pulse = true;
      overlay.add(r);
    });
  }

  // A word that floats up and fades: "?", "!", "Silent", "Miss"
  function flash(text, c, r, color, high) {
    const s = label(text, { color, bg: "rgba(14,18,16,.8)", h: 0.4 });
    s.position.set(wx(c), high ? 3.6 : 1.9, wz(r));
    scene.add(s);
    flashes.push({ s, t: 0 });
  }

  // A ring spreading out to show how far a sound carried
  function ripple(x, y, radius, color) {
    const m = flatRing(0.9, 1, color || COL.noise, 0.9, x - COLS / 2, y - ROWS / 2, 0.09);
    scene.add(m);
    ripples.push({ m, t: 0, radius });
  }

  // =====================================================================
  // Camera
  // =====================================================================
  let elev = 53, elevTarget = 53, yaw = 0, yawTarget = 0;
  function setView(top) {
    elevTarget = top ? 89.5 : 53;
    if (top) yawTarget = 0;
  }
  const isTop = () => elevTarget > 80;

  // How far back the camera sits to fit the board; ZOOM below 1 comes in closer (Steve, v20: a bigger board,
  // just the edge of the trees trimmed)
  const ZOOM = 0.95;
  function distFor(aspect) {
    const t = Math.tan(camera.fov * Math.PI / 360);
    const needW = 13.2 / (t * aspect);
    const needH = (elev > 80 ? 8.9 : 8.9 * Math.sin(elev * Math.PI / 180) + 1.2) / t;
    return Math.max(needW, needH) * ZOOM;
  }

  function placeCamera() {
    const d = distFor(camera.aspect);
    const e = elev * Math.PI / 180, y = yaw * Math.PI / 180;
    camera.position.set(Math.sin(y) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(y) * Math.cos(e) * d);
    camera.up.set(0, 1, 0);
    if (elev > 80) camera.up.set(-Math.sin(y), 0, -Math.cos(y));
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // =====================================================================
  // Input: click and hover give a board square
  // =====================================================================
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function cellAt(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    // a click on a man picks his square even if it hits his head
    const figs = Object.values(ents).map(e => e.fig);
    const hit = ray.intersectObjects(figs, true)[0];
    if (hit) {
      let o = hit.object;
      while (o && !Object.values(ents).some(e => e.fig === o)) o = o.parent;
      const e = Object.values(ents).find(x => x.fig === o);
      if (e && e.tower) return { c: D.tower[0][0], r: D.tower[0][1] };
      if (e && e.vessel) return { c: Math.round(e.goal.x + COLS / 2 - 0.5), r: Math.round(e.goal.z + ROWS / 2 - 0.5) };
      if (e) return { c: Math.round(e.goal.x + COLS / 2 - 0.5), r: Math.round(e.goal.z + ROWS / 2 - 0.5) };
    }
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(groundPlane, p)) return null;
    const c = Math.floor(p.x + COLS / 2), r = Math.floor(p.z + ROWS / 2);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return { c, r };
  }

  function bindInput() {
    const el = renderer.domElement;
    let down = null, dragX = null, lastHover = "";
    el.addEventListener("pointerdown", ev => { down = [ev.clientX, ev.clientY]; dragX = ev.clientX; });
    window.addEventListener("pointerup", () => { dragX = null; });
    el.addEventListener("pointermove", ev => {
      if (dragX !== null && !isTop() && Math.abs(ev.clientX - down[0]) > 5) {
        yawTarget = Math.max(-35, Math.min(35, yawTarget + (ev.clientX - dragX) * 0.25));
        dragX = ev.clientX;
        if (handlers.turn) handlers.turn();
        return;
      }
      const cell = cellAt(ev);
      const k = cell ? cell.c + "," + cell.r : "";
      if (k !== lastHover) {
        lastHover = k;
        if (handlers.hover) handlers.hover(cell);
      }
    });
    el.addEventListener("pointerleave", () => { lastHover = ""; if (handlers.hover) handlers.hover(null); });
    el.addEventListener("click", ev => {
      if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
      const cell = cellAt(ev);
      if (cell && handlers.click) handlers.click(cell);
    });
  }

  // =====================================================================
  // Roofs fade when they hide a man
  // =====================================================================
  const fadeRay = new THREE.Raycaster();
  function updateRoofs() {
    const meshes = hutObjs.flatMap(h => h.meshes);
    hutObjs.forEach(h => { h.hidden = false; });
    Object.values(ents).forEach(e => {
      if (e.tower) return;
      const target = new THREE.Vector3(e.fig.position.x, 0.45, e.fig.position.z);
      const dir = target.clone().sub(camera.position);
      const len = dir.length();
      fadeRay.set(camera.position, dir.normalize());
      fadeRay.far = len - 0.05;
      fadeRay.intersectObjects(meshes).forEach(hit => { hit.object.userData.hut.hidden = true; });
    });
    hutObjs.forEach(h => {
      const goal = h.hidden ? 0.22 : 1;
      h.op += (goal - h.op) * 0.12;
      h.mats.forEach(m => { m.opacity = h.op; m.depthWrite = h.op > 0.95; });
    });
  }

  // =====================================================================
  // The loop
  // =====================================================================
  let lastT = 0;
  const SPEED = 4.5; // squares a second when walking
  const FALL_DELAY = 0.25;  // seconds before a dying man starts to fall (a knife man is still reaching him)
  const FALL_TIME = 0.55;   // seconds to fall flat
  const LUNGE_TIME = 0.6;   // seconds for a knife man to dart in and back
  const SPEECH_TIME = 1.6;  // seconds a guard's speech bubble stays before it fades
  const PORTRAIT_W = 160;   // a portrait's size, in pixels
  const PORTRAIT_H = 200;
  const TRACER_SPEED = 22;  // squares a second a tracer flies (slow enough to see)
  const TRACER_MIN_TIME = 0.15; // even a shot at a man beside you takes this long, so you see it
  const TRACER_LENGTH = 0.55;   // how long the glowing rod is
  const BURST_GAP = 0.09;   // seconds between the rounds of a burst
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function moving() {
    return Object.values(ents).some(e => e.queue.length);
  }

  function frame(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;
    elev += (elevTarget - elev) * 0.08;
    yaw += (yawTarget - yaw) * 0.1;
    placeCamera();

    // walk everyone along their queued squares
    Object.values(ents).forEach(e => {
      if (e.tower) { e.fig.rotation.y = faceToY(e.face); return; }
      const p = e.fig.position;
      // a man in the river sinks to his shoulders; the boat's crew stand on its deck (v32)
      const inWater = !e.vessel && !e.lift && Rules.isWater(Math.floor(p.x + COLS / 2), Math.floor(p.z + ROWS / 2));
      const height = e.lift || (inWater ? -0.22 : 0);
      p.y += (height - p.y) * 0.25;
      if (e.queue.length) {
        const q = e.queue[0];
        const dx = q.x - p.x, dz = q.z - p.z;
        const d = Math.hypot(dx, dz);
        const step = SPEED * dt * (still ? 3 : 1);
        if (d <= step) {
          p.x = q.x; p.z = q.z; e.queue.shift();
          // one of our men reaches a square: the page plays his footstep (Steve, v26)
          if (e.id.charAt(0) === "m" && handlers.step) handlers.step(e.id.slice(1));
        }
        else { p.x += dx / d * step; p.z += dz / d * step; }
        if (d > 0.001) e.fig.rotation.y = Math.atan2(dx, dz);
      } else {
        p.x += (e.goal.x - p.x) * 0.3;
        p.z += (e.goal.z - p.z) * 0.3;
        if (e.face !== undefined && e.face !== null) {
          const want = faceToY(e.face);
          let diff = want - e.fig.rotation.y;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          e.fig.rotation.y += diff * 0.15;
        }
      }
    });

    if (lastState) {
      if (conesDirty && !moving()) { rebuildCones(lastState); conesDirty = false; }
      // the searchlight swings to where the rules have it
      let diff = lastState.beam - beamShown;
      if (beamMesh) { coneGroup.parent.remove(beamMesh); beamMesh.geometry.dispose(); beamMesh = null; }
      // the beam shines from the tower, or from the boat where it is on screen now (none once its crew is dead)
      const crew = lastState.guards.find(g => g.tower);
      const light = D.searchlight && crew && crew.state !== "dead" ? lightOnScreen() : null;
      if (light) {
        // a spinning light turns the short way round
        if (D.searchlight.spin) diff = Math.atan2(Math.sin(diff * Math.PI / 180), Math.cos(diff * Math.PI / 180)) * 180 / Math.PI;
        beamShown = lastState.beam - diff + diff * Math.min(1, dt * 2.5);
        beamMesh = flatShape(conePts(light.x, light.y, beamShown, D.searchlight.half, D.searchlight.range), COL.lamp, 0.32, 0.052, true);
        beamMesh.material.dispose();
        beamMesh.material = sharedBeamMat;
        beamMesh.renderOrder = LAYER.light;
        scene.add(beamMesh);
        const rad = beamShown * Math.PI / 180;
        if (D.searchlight.boat) spot.position.set(light.x - COLS / 2, 0.9, light.y - ROWS / 2);
        spot.target.position.set(light.x + Math.cos(rad) * 9 - COLS / 2, 0, light.y + Math.sin(rad) * 9 - ROWS / 2);
        spot.visible = true;
      } else if (spot) spot.visible = false;
    }

    // pulses, floating words, ripples
    const p = still ? 1 : 0.6 + 0.4 * Math.sin(t / 250);
    overlay.children.forEach(o => { if (o.userData.pulse) o.material.opacity = p; });
    if (papersMark) papersMark.material.opacity = p;
    chargeMarks.forEach(m => { m.material.opacity = p; });
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.t += dt;
      f.s.position.y += dt * 0.5;
      f.s.material.opacity = Math.max(0, 1 - f.t / 1.8);
      if (f.t > 1.8) { scene.remove(f.s); flashes.splice(i, 1); }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.t += dt;
      const k = Math.min(1, r.t / 0.7);
      const s = 0.3 + (r.radius + 0.5) * k;
      r.m.scale.set(s, s, s);
      r.m.material.opacity = 0.9 * (1 - Math.max(0, (r.t - 0.5) / 0.6));
      if (r.t > 1.1) { scene.remove(r.m); ripples.splice(i, 1); }
    }

    // deaths, stones, dust and knife lunges
    updateFalls(dt);
    updateStones(dt);
    updatePuffs(dt);
    updateLunges(dt);
    updateSpeeches(dt);
    updateShots(dt);
    updateHop(dt);

    updateRain(dt);
    updateRoofs();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  let sharedBeamMat, dropped;

  // Where the searchlight is on the board now, in squares: the tower, or the boat as it is drawn (it moves smoothly)
  function lightOnScreen() {
    if (!D.searchlight.boat) return { x: D.searchlight.x, y: D.searchlight.y };
    const v = ents.vessel;
    if (!v) return null;
    return { x: v.fig.position.x + COLS / 2, y: v.fig.position.z + ROWS / 2 };
  }

  // =====================================================================
  // Portraits (Steve, v21): a picture of a figure for the info card, drawn once a kind and kept
  // =====================================================================
  const portraits = {};
  let portraitKit = null;
  function portrait(side, pose, kit, ringSide) {
    const k = side + ":" + pose + ":" + (kit ? kit.weapon + kit.variant : "") + ":" + (ringSide || side);
    if (portraits[k]) return portraits[k];
    // a small renderer of its own, with a little studio: a soft light all round and a key light from the front left
    if (!portraitKit) {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(PORTRAIT_W, PORTRAIT_H, false);
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xdfe6ee, 0x2a2419, 0.9));
      const key = new THREE.DirectionalLight(0xffffff, 0.9);
      key.position.set(-1, 2, 2);
      sc.add(key);
      const cam = new THREE.PerspectiveCamera(26, PORTRAIT_W / PORTRAIT_H, 0.1, 20);
      cam.position.set(0.6, 0.8, 2.35);
      cam.lookAt(0, 0.45, 0);
      portraitKit = { r, sc, cam };
    }
    // the figure on its base, turned three-quarters to the camera
    const fig = Models.figure(side, pose, kit, ringSide);
    fig.rotation.y = 0.5;
    portraitKit.sc.add(fig);
    portraitKit.r.render(portraitKit.sc, portraitKit.cam);
    portraits[k] = portraitKit.r.domElement.toDataURL("image/png");
    portraitKit.sc.remove(fig);
    return portraits[k];
  }

  function init(el) {
    stage = el;
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    stage.prepend(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b100d);
    scene.fog = new THREE.Fog(0x0b100d, 30, 60);
    camera = new THREE.PerspectiveCamera(38, 1.6, 0.1, 200);

    buildCamp();
    coneGroup = new THREE.Group();
    scene.add(coneGroup);
    overlay = new THREE.Group();
    scene.add(overlay);
    sharedBeamMat = beamMat();

    // the papers in the safe: a ring on the HQ roof by its door (level 1), or on the bunker floor (level 3)
    if (D.hqDoor) {
      const indoors = D.walls.length > 0;
      papersMark = indoors
        ? flatRing(0.28, 0.36, COL.red, 1, wx(D.hqDoor[0]), wz(D.hqDoor[1]), 0.08)
        : flatRing(0.28, 0.36, COL.red, 1, wx(D.hqDoor[0]), wz(D.hqDoor[1]) - 1, 1.45);
      papersMark.material.depthTest = false;
      papersMark.renderOrder = 15;
      scene.add(papersMark);
      const pl = label(D.papersLabel, { color: "#e15c44", h: 0.4 });
      pl.position.set(wx(D.hqDoor[0]), indoors ? 1.3 : 0.55, wz(D.hqDoor[1]) + 0.1);
      scene.add(pl);
      papersMark.userData.label = pl;
    }
    // where the sapper sets each charge: a red frame on the ground round the squares next to the target (Steve, v27:
    // the old ring floated in the air north of the dish, so he looked 4-5 squares off when he could set it)
    D.targets.forEach(t => {
      const near = targetSurround(t);
      const frame = flatFrame(near.c0, near.r0, near.c1, near.r1, 0.09, COL.red, 1, 0.07);
      frame.renderOrder = LAYER.cones + 1;
      frame.userData.target = t.id;
      scene.add(frame);
      chargeMarks.push(frame);
      const words = D.targets.length === 1 ? "CHARGE: sapper, from inside the red line" : "CHARGE: " + t.name;
      const cl = label(words, { color: "#e15c44", h: 0.36 });
      cl.position.set((near.c0 + near.c1 + 1) / 2 - COLS / 2, 0.35, near.r1 + 1.35 - ROWS / 2);
      scene.add(cl);
    });
    dropped = label("papers", { color: "#0e1210", bg: "#e1e4d6", h: 0.3 });
    dropped.visible = false;
    scene.add(dropped);

    resize();
    window.addEventListener("resize", resize);
    bindInput();
    requestAnimationFrame(frame);
  }

  // Where a board square (at height h) is on the screen, in pixels from the stage's top left
  function screenPos(c, r, h) {
    const p = new THREE.Vector3(wx(c), h || 0, wz(r)).project(camera);
    return { x: (p.x + 1) / 2 * stage.clientWidth, y: (1 - p.y) / 2 * stage.clientHeight };
  }

  function hidePapersLabel(hide) {
    if (!papersMark) return;
    if (papersMark && papersMark.userData.label) papersMark.userData.label.visible = !hide;
  }

  return {
    init, sync, clear, setOverlay, flash, ripple, setView, isTop, moving, resize, hidePapersLabel, screenPos, throwStone, lunge, speak, muzzle, portrait, bounce,
    onThud: fn => { handlers.thud = fn; },
    onStep: fn => { handlers.step = fn; },
    onTurn: fn => { handlers.turn = fn; },
    onClick: fn => { handlers.click = fn; },
    onHover: fn => { handlers.hover = fn; }
  };
})();
