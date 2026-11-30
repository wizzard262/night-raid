// Night Raid: the 3D table (three.js r128). Draws the camp, the men and the overlays; knows nothing of the rules
// beyond what it is told in sync(). The camera looks down at Hedgerow's 53°, or straight down (T).
var Board = (function () {
  const D = DATA;
  const COLS = D.COLS, ROWS = D.ROWS;
  const wx = c => c - COLS / 2 + 0.5;
  const wz = r => r - ROWS / 2 + 0.5;

  const COL = {
    ground: 0x1a231c, yard: 0x222b23, hutWall: 0x3b423c, roof: 0x4a3f36, crate: 0x4a3e2a,
    tommy: 0x8fc76f, jerry: 0x8d949b, helmet: 0x4f5650, amber: 0xe9b13c, red: 0xe15c44,
    lamp: 0xf3db92, noise: 0x84c0e2, tree: 0x18301f, trunk: 0x3a2c20, wire: 0x7a817a, dog: 0x7a5a3a
  };

  let renderer, scene, camera, stage, spot;
  const handlers = { click: null, hover: null };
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

  function flatRing(inner, outer, color, opacity, x, z, y) {
    const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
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

  function radialTexture(rgb) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const ctx = cv.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},0.55)`);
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
  // A little man facing +z; setStance lays him down (crawl) or crouches him (sneak)
  function figure(color, helmet, rifle) {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.55, 10), std(color));
    body.position.y = 0.3;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), std(0xc9a98a));
    head.position.y = 0.7;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(helmet));
    helm.position.y = 0.72;
    inner.add(body, head, helm);
    if (rifle) {
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.6), std(0x2a2420));
      gun.position.set(0.17, 0.42, 0.12);
      inner.add(gun);
    }
    [body, head, helm].forEach(m => { m.castShadow = true; });
    g.add(inner);
    g.userData.inner = inner;
    return g;
  }

  function setStance(fig, stance) {
    const inner = fig.userData.inner;
    if (fig.userData.stance === stance) return;
    fig.userData.stance = stance;
    inner.rotation.set(0, 0, 0);
    inner.position.set(0, 0, 0);
    inner.scale.set(1, 1, 1);
    if (stance === "prone") { inner.rotation.x = Math.PI / 2; inner.position.set(0, 0.17, -0.3); }
    if (stance === "crouch") inner.scale.set(1, 0.72, 1);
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

  // =====================================================================
  // The camp (built once)
  // =====================================================================
  const hutObjs = [];

  function buildCamp() {
    scene.add(new THREE.HemisphereLight(0x6f86a8, 0x14180f, 0.55));
    const moon = new THREE.DirectionalLight(0x9fb4d8, 0.55);
    moon.position.set(-10, 18, -6);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 50 });
    moon.shadow.bias = -0.0015;
    scene.add(moon);

    // ground and the yard inside the wire
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 8, ROWS + 8), std(COL.ground));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const F = D.fence;
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(F.x1 - F.x0, F.y1 - F.y0), std(COL.yard));
    yard.rotation.x = -Math.PI / 2;
    yard.position.set((F.x0 + F.x1 + 1) / 2 - COLS / 2, 0.005, (F.y0 + F.y1 + 1) / 2 - ROWS / 2);
    yard.receiveShadow = true;
    scene.add(yard);

    // faint squares
    const pts = [];
    for (let c = 0; c <= COLS; c++) pts.push(new THREE.Vector3(c - COLS / 2, 0.01, -ROWS / 2), new THREE.Vector3(c - COLS / 2, 0.01, ROWS / 2));
    for (let r = 0; r <= ROWS; r++) pts.push(new THREE.Vector3(-COLS / 2, 0.01, r - ROWS / 2), new THREE.Vector3(COLS / 2, 0.01, r - ROWS / 2));
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05 })));

    buildWire();
    buildWoods();
    buildHuts();

    // crates
    D.crates.forEach(([c, r]) => box(0.8, 0.8, 0.8, std(COL.crate), wx(c), 0.4, wz(r)));

    // radar dish on a stand
    const dx = 20 - COLS / 2, dz = 11 - ROWS / 2;
    box(0.2, 1.2, 0.2, std(0x555b56), dx, 0.6, dz);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), std(0x9aa09a, { side: THREE.DoubleSide, metalness: 0.3, roughness: 0.6 }));
    dish.position.set(dx, 0.75, dz + 0.35);
    dish.rotation.x = -Math.PI / 1.6;
    dish.castShadow = true;
    scene.add(dish);

    // tower: legs, platform, rails, the searchlight
    const legMat = std(0x4b4237);
    [[19.2, 6.2], [20.8, 6.2], [19.2, 7.8], [20.8, 7.8]].forEach(([gx, gy]) => box(0.1, 2.7, 0.1, legMat, gx - COLS / 2, 1.35, gy - ROWS / 2));
    box(1.8, 0.1, 1.8, legMat, 20 - COLS / 2, 2.7, 7 - ROWS / 2);
    box(1.8, 0.4, 0.05, legMat, 20 - COLS / 2, 2.95, 6.1 - ROWS / 2);
    box(1.8, 0.4, 0.05, legMat, 20 - COLS / 2, 2.95, 7.9 - ROWS / 2);
    spot = new THREE.SpotLight(COL.lamp, 3, 16, 0.13, 0.45, 1.2);
    spot.position.set(D.searchlight.x - COLS / 2, 3.1, D.searchlight.y - ROWS / 2);
    scene.add(spot, spot.target);
    const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 12), std(0x777b77, { emissive: COL.lamp, emissiveIntensity: 0.6 }));
    lampHead.position.copy(spot.position);
    scene.add(lampHead);

    // lamp post and its pool of light
    const lx = D.lamp.x - COLS / 2, lz = D.lamp.y - ROWS / 2;
    box(0.08, 1.9, 0.08, std(0x4b4b45), lx, 0.95, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: COL.lamp }));
    bulb.position.set(lx, 1.9, lz);
    scene.add(bulb);
    const lampLight = new THREE.PointLight(COL.lamp, 1.6, 5, 2);
    lampLight.position.set(lx, 1.9, lz);
    scene.add(lampLight);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(D.lamp.r * 2.2, D.lamp.r * 2.2), new THREE.MeshBasicMaterial({ map: radialTexture("243,219,146"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.02, lz);
    scene.add(pool);

    // the alarm bell
    const [bc, br] = D.bell;
    box(0.07, 1.3, 0.07, std(0x4b4b45), wx(bc), 0.65, wz(br));
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.17, 0.22, 12, 1, true), std(COL.amber, { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    bell.position.set(wx(bc), 1.25, wz(br));
    scene.add(bell);
  }

  function buildWire() {
    const F = D.fence;
    const x0 = F.x0 + 0.5 - COLS / 2, x1 = F.x1 + 0.5 - COLS / 2, z0 = F.y0 + 0.5 - ROWS / 2, z1 = F.y1 + 0.5 - ROWS / 2;
    const gapTop = D.gap[0][1] - ROWS / 2, gapBottom = D.gap[D.gap.length - 1][1] + 1 - ROWS / 2;
    const postMat = std(0x5a5146);
    const wireMat = new THREE.LineBasicMaterial({ color: COL.wire, transparent: true, opacity: 0.7 });
    const runs = [[[x0, gapTop], [x0, z0]], [[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, gapBottom]]];
    runs.forEach(([a, b]) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let i = 0; i <= len; i++) {
        const t = len ? i / len : 0;
        box(0.07, 0.95, 0.07, postMat, a[0] + (b[0] - a[0]) * t, 0.47, a[1] + (b[1] - a[1]) * t);
      }
      [0.3, 0.6, 0.9].forEach(h => {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], h, a[1]), new THREE.Vector3(b[0], h, b[1])]), wireMat));
      });
    });
    // the cut ends curl back
    const cut = label("cut wire", { color: "#8fc76f", h: 0.28 });
    cut.position.set(x0, 1.25, (gapTop + gapBottom) / 2);
    scene.add(cut);
  }

  function buildWoods() {
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const treeMat = std(COL.tree), trunkMat = std(COL.trunk);
    const starts = new Set(D.squad.map(m => m.c + "," + m.r));
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      if (r < 8 || r > 13) cells.push([0, r]);
      if (r < 8 || r > 13) cells.push([1, r]);
      cells.push([23, r]);
    }
    for (let c = 2; c < 23; c++) cells.push([c, 0]);
    cells.forEach(([c, r]) => {
      if (starts.has(c + "," + r)) return;
      const x = wx(c) + (rnd() - 0.5) * 0.5, z = wz(r) + (rnd() - 0.5) * 0.5, s = 0.8 + rnd() * 0.5;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6), trunkMat);
      tr.position.set(x, 0.25, z);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.5 * s, 1.5 * s, 8), treeMat);
      top.position.set(x, 0.5 + 0.75 * s, z);
      top.castShadow = true;
      scene.add(tr, top);
    });
  }

  // Huts: walls and a pitched roof, both of which fade when they hide one of the men
  function buildHuts() {
    D.huts.forEach(h => {
      const cx = h.x + h.w / 2 - COLS / 2, cz = h.y + h.h / 2 - ROWS / 2;
      const wallMat = std(COL.hutWall, { transparent: true });
      const roofMat = std(COL.roof, { transparent: true });
      const walls = box(h.w - 0.15, 1.25, h.h - 0.15, wallMat, cx, 0.625, cz);
      const tri = new THREE.Shape([new THREE.Vector2(-(h.h + 0.25) / 2, 0), new THREE.Vector2((h.h + 0.25) / 2, 0), new THREE.Vector2(0, 0.75)]);
      const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: h.w + 0.2, bevelEnabled: false });
      roofGeo.rotateY(Math.PI / 2);
      roofGeo.translate(-(h.w + 0.2) / 2, 0, 0);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(cx, 1.25, cz);
      roof.castShadow = true;
      scene.add(roof);
      box(0.5, 0.8, 0.05, std(0x2a231c), cx, 0.4, cz + h.h / 2 - 0.05);
      const name = label(h.name, { font: '400 42px "Special Elite", monospace', h: 0.42 });
      name.position.set(cx, 2.45, cz);
      scene.add(name);
      const hut = { meshes: [walls, roof], mats: [wallMat, roofMat], op: 1, hidden: false };
      walls.userData.hut = hut;
      roof.userData.hut = hut;
      hutObjs.push(hut);
    });
  }

  // =====================================================================
  // Things that change: men, guards, bodies, cones, overlays
  // =====================================================================
  const ents = {};          // id -> { fig, seq, queue, goal, face, tag, icon }
  let coneGroup, beamMesh, overlay, markers, papersMark, chargeMark;
  const beamMat = () => new THREE.MeshBasicMaterial({ color: COL.lamp, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  let beamShown = D.searchlight.start;
  let conesDirty = true;
  const flashes = [];       // floating words
  const ripples = [];       // noise rings spreading out

  const icons = {};
  function icon(kind) {
    if (!icons[kind]) {
      const look = {
        suspicious: ["?", "#e9b13c"], alerted: ["!", "#e15c44"], hunting: ["!", "#e15c44"]
      }[kind];
      icons[kind] = look;
    }
    const [t, bg] = icons[kind];
    return label(t, { color: "#0e1210", bg, circle: true, h: 0.42, font: '700 46px "Barlow Condensed", sans-serif' });
  }

  function makeEnt(id, fig, c, r, face, seq) {
    scene.add(fig);
    const e = { fig, seq, queue: [], goal: { x: wx(c), z: wz(r) }, face: face, tag: null, icon: null, iconKind: null };
    fig.position.set(wx(c), 0, wz(r));
    fig.rotation.y = faceToY(face);
    ents[id] = e;
    return e;
  }

  function dropEnt(id) {
    const e = ents[id];
    if (!e) return;
    scene.remove(e.fig);
    delete ents[id];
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

  const stanceOf = { crawl: "prone", sneak: "crouch", run: "stand" };

  function sync(st) {
    lastState = st;
    const live = new Set();

    // the squad
    st.squad.forEach(m => {
      if (!m.alive) return;
      const id = "m" + m.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        e = makeEnt(id, figure(COL.tommy, 0x2f3d27, true), m.c, m.r, 0, m.moveSeq);
        e.tag = label(m.id, { color: "#0e1210", bg: "#8fc76f", circle: true, h: 0.36, font: '700 42px "Barlow Condensed", sans-serif' });
        e.fig.add(e.tag);
        e.fig.traverse(o => { o.userData.manId = m.id; });
      }
      routeEnt(e, m);
      e.face = m.face;
      const stance = m.dragging ? "prone" : stanceOf[m.pace];
      setStance(e.fig, stance);
      e.tag.position.y = stance === "prone" ? 0.75 : 1.2;
      // the papers ride above whoever carries them
      const carrying = st.papers.where === "carried" && st.papers.carrier === m.id;
      if (carrying && !e.papers) {
        e.papers = label("papers", { color: "#0e1210", bg: "#e1e4d6", h: 0.26 });
        e.papers.position.y = 1.6;
        e.fig.add(e.papers);
      }
      if (!carrying && e.papers) { e.fig.remove(e.papers); e.papers = null; }
    });

    // the guards
    st.guards.forEach(g => {
      if (g.state === "dead") return;
      const id = "g" + g.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        e = makeEnt(id, figure(COL.jerry, COL.helmet, true), g.c, g.r, g.face, g.moveSeq);
        if (g.tower) e.fig.position.set(D.searchlight.x - COLS / 2 - 0.3, 2.75, D.searchlight.y - ROWS / 2 - 0.3);
        e.tower = g.tower;
        const tagText = g.tower ? "T" : g.id.replace("S", "");
        e.tag = label(tagText, { color: "#0e1210", bg: "#a9afb4", circle: true, h: 0.3, font: '700 40px "Barlow Condensed", sans-serif' });
        e.tag.position.y = 1.15;
        e.fig.add(e.tag);
      }
      if (!g.tower) routeEnt(e, g);
      e.face = g.face;
      setIcon(e, g.state === "calm" ? null : g.state, 1.6);
    });

    // the dog
    if (st.dog.alive) {
      live.add("dog");
      let e = ents.dog;
      if (!e) e = makeEnt("dog", dogFigure(COL.dog), st.dog.c, st.dog.r, 180, st.dog.moveSeq);
      routeEnt(e, st.dog);
    }

    // bodies
    st.bodies.forEach(b => {
      const id = "b" + b.id;
      live.add(id);
      let e = ents[id];
      if (!e) {
        const fig = b.kind === "dog" ? dogFigure(0x4a3828) : figure(b.kind === "commando" ? 0x4f6b40 : 0x5d6468, COL.helmet, false);
        e = makeEnt(id, fig, b.c, b.r, 30, b.moveSeq);
        if (b.kind === "dog") fig.rotation.z = Math.PI / 2; else setStance(fig, "prone");
        if (b.kind === "dog") fig.position.y = 0.12;
      }
      routeEnt(e, b);
    });

    Object.keys(ents).forEach(id => { if (!live.has(id)) dropEnt(id); });

    // the papers lying on the ground, the papers and charge rings
    papersMark.visible = st.papers.where === "safe";
    chargeMark.material.color.setHex(st.charge ? COL.tommy : COL.red);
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
    st.guards.forEach(g => {
      if (g.state === "dead" || g.tower) return;
      const col = g.state === "calm" ? 0xb8c0c6 : (g.state === "suspicious" ? COL.amber : COL.red);
      const ox = g.c + 0.5, oy = g.r + 0.5;
      coneGroup.add(flatShape(conePts(ox, oy, g.face, D.SIGHT_HALF, D.MID + 0.5), col, 0.07, 0.025));
      coneGroup.add(flatShape(conePts(ox, oy, g.face, D.SIGHT_HALF, D.CLOSE + 0.5), col, 0.13, 0.03));
    });
    // the dog's nose
    if (st.dog.alive) {
      coneGroup.add(flatRing(D.SMELL + 0.42, D.SMELL + 0.5, 0xb08a5c, 0.7, wx(st.dog.c), wz(st.dog.r), 0.04));
      coneGroup.add(flatDisc(D.SMELL + 0.42, 0x8a6a45, 0.1, wx(st.dog.c), wz(st.dog.r), 0.035));
    }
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
      const tileMat = new THREE.MeshBasicMaterial({ color: COL.tommy, transparent: true, opacity: 0.18, depthWrite: false });
      const litMat = new THREE.MeshBasicMaterial({ color: COL.amber, transparent: true, opacity: 0.2, depthWrite: false });
      o.reach.forEach(t => {
        const m = new THREE.Mesh(tileGeo, t.lit ? litMat : tileMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(wx(t.c), 0.045, wz(t.r));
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

  function distFor(aspect) {
    const t = Math.tan(camera.fov * Math.PI / 360);
    const needW = 13.2 / (t * aspect);
    const needH = (elev > 80 ? 8.9 : 8.9 * Math.sin(elev * Math.PI / 180) + 1.2) / t;
    return Math.max(needW, needH);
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
      if (e.queue.length) {
        const q = e.queue[0];
        const dx = q.x - p.x, dz = q.z - p.z;
        const d = Math.hypot(dx, dz);
        const step = SPEED * dt * (still ? 3 : 1);
        if (d <= step) { p.x = q.x; p.z = q.z; e.queue.shift(); }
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
      beamShown += diff * Math.min(1, dt * 2.5);
      if (beamMesh) { coneGroup.parent.remove(beamMesh); beamMesh.geometry.dispose(); }
      beamMesh = flatShape(conePts(D.searchlight.x, D.searchlight.y, beamShown, D.searchlight.half, D.searchlight.range), COL.lamp, 0.22, 0.04, true);
      beamMesh.material.dispose();
      beamMesh.material = sharedBeamMat;
      scene.add(beamMesh);
      const rad = beamShown * Math.PI / 180;
      spot.target.position.set(D.searchlight.x + Math.cos(rad) * 9 - COLS / 2, 0, D.searchlight.y + Math.sin(rad) * 9 - ROWS / 2);
    }

    // pulses, floating words, ripples
    const p = still ? 1 : 0.6 + 0.4 * Math.sin(t / 250);
    overlay.children.forEach(o => { if (o.userData.pulse) o.material.opacity = p; });
    papersMark.material.opacity = p;
    chargeMark.material.opacity = p;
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

    updateRoofs();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  let sharedBeamMat, dropped;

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

    // the papers in the safe (a ring on the HQ roof by its door) and the dish's charge ring
    papersMark = flatRing(0.28, 0.36, COL.red, 1, wx(D.hqDoor[0]), wz(D.hqDoor[1]) - 1, 1.45);
    papersMark.material.depthTest = false;
    papersMark.renderOrder = 15;
    scene.add(papersMark);
    const pl = label("PAPERS: take them at this door", { color: "#e15c44", h: 0.4 });
    pl.position.set(wx(D.hqDoor[0]), 0.55, wz(D.hqDoor[1]) + 0.1);
    scene.add(pl);
    papersMark.userData.label = pl;
    chargeMark = flatRing(0.28, 0.36, COL.red, 1, 20 - COLS / 2, 11 - ROWS / 2 - 1.6, 1.4);
    chargeMark.material.depthTest = false;
    chargeMark.renderOrder = 15;
    scene.add(chargeMark);
    const cl = label("CHARGE (sapper)", { color: "#e15c44", h: 0.4 });
    cl.position.set(20 - COLS / 2, 1.85, 11 - ROWS / 2 - 1.6);
    scene.add(cl);
    dropped = label("papers", { color: "#0e1210", bg: "#e1e4d6", h: 0.3 });
    dropped.visible = false;
    scene.add(dropped);

    resize();
    window.addEventListener("resize", resize);
    bindInput();
    requestAnimationFrame(frame);
  }

  function hidePapersLabel(hide) {
    if (papersMark && papersMark.userData.label) papersMark.userData.label.visible = !hide;
  }

  return {
    init, sync, setOverlay, flash, ripple, setView, isTop, moving, resize, hidePapersLabel,
    onClick: fn => { handlers.click = fn; },
    onHover: fn => { handlers.hover = fn; }
  };
})();
