// Night Raid: the 3D models (three.js r128). Steve's picks from tools/looks.html (2026-11-30):
// figures C (painted miniatures at true scale), bases 2 (flocked round, a ring in the side's colour: guards red, commandos blue since v16),
// scenery B (a wargames table: flocked mat with dirt paths and tufts, wooden barrack huts, wooden posts
// with sagging barbed wire, layered pines, wooden crates).
var Models = (function () {
  const PI = Math.PI;
  const FIGURE_SCALE = 0.5;   // a man about 0.9 of a square tall
  const BASE_TOP = 0.05;      // the figure stands this high on its base

  // =====================================================================
  // Helpers
  // =====================================================================
  const std = (color, rough, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough === undefined ? 0.85 : rough, metalness: 0 }, extra || {}));

  function mesh(geo, mat, x, y, z, o) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    o = o || {};
    m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  // Repeatable random numbers, so the camp looks the same every game
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // A texture painted on a canvas
  function tex(w, h, draw, repeat) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }

  function speckle(g, w, h, colours, count, size) {
    for (let i = 0; i < count; i++) {
      g.fillStyle = colours[Math.floor(rnd() * colours.length)];
      const s = size * (0.5 + rnd());
      g.fillRect(rnd() * w, rnd() * h, s, s);
    }
  }

  // =====================================================================
  // Textures (made once, on first use)
  // =====================================================================
  let T = null;
  function textures() {
    if (T) return T;
    T = {};
    T.camo = tex(128, 128, (g, w, h) => {
      g.fillStyle = "#8a7a55"; g.fillRect(0, 0, w, h);
      [["#4f5a33", 26], ["#5e4128", 20], ["#6f6a45", 14]].forEach(([c, n]) => {
        g.fillStyle = c;
        for (let i = 0; i < n; i++) {
          g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * PI);
          g.beginPath(); g.ellipse(0, 0, 6 + rnd() * 14, 3 + rnd() * 5, 0, 0, PI * 2); g.fill(); g.restore();
        }
      });
    }, [2, 2]);
    T.blackFace = tex(64, 64, (g, w, h) => {
      g.fillStyle = "#b08a6c"; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(30,24,20,.85)";
      for (let i = 0; i < 6; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(-0.6); g.fillRect(-14, -2, 28, 4 + rnd() * 3); g.restore(); }
    });
    T.planks = tex(256, 128, (g, w, h) => {
      for (let x = 0; x < w; x += 16) {
        const v = 0.8 + rnd() * 0.3;
        g.fillStyle = `rgb(${Math.round(96 * v)},${Math.round(76 * v)},${Math.round(52 * v)})`;
        g.fillRect(x, 0, 16, h);
        g.fillStyle = "rgba(20,14,8,.8)"; g.fillRect(x, 0, 2, h);
        g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(x + 7, 10, 2, 2); g.fillRect(x + 7, h - 12, 2, 2);
      }
      speckle(g, w, h, ["rgba(0,0,0,.15)", "rgba(255,240,200,.06)"], 600, 2);
    }, [2, 1]);
    T.tar = tex(128, 128, (g, w, h) => {
      g.fillStyle = "#26272a"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(0, y, w, 2); }
      speckle(g, w, h, ["rgba(255,255,255,.05)", "rgba(0,0,0,.3)"], 800, 2);
    }, [3, 2]);
    T.brick = tex(256, 64, (g, w, h) => {
      g.fillStyle = "#4a4038"; g.fillRect(0, 0, w, h);
      for (let y = 0, row = 0; y < h; y += 16, row++) {
        for (let x = (row % 2) * -16; x < w; x += 32) {
          const v = 0.8 + rnd() * 0.35;
          g.fillStyle = `rgb(${Math.round(120 * v)},${Math.round(62 * v)},${Math.round(48 * v)})`;
          g.fillRect(x + 1, y + 1, 30, 14);
        }
      }
    }, [3, 1]);
    T.crate = tex(128, 128, (g, w, h) => {
      g.fillStyle = "#6b5634"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) { g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, y, w, 2); }
      g.strokeStyle = "#4a3a22"; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
      g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
      g.fillStyle = "rgba(240,230,200,.55)"; g.font = "bold 18px sans-serif"; g.fillText("WH", 46, 74);
    });
    T.baseFlock = tex(128, 128, (g, w, h) => {
      g.fillStyle = "#4a3f2c"; g.fillRect(0, 0, w, h);
      speckle(g, w, h, ["#5a7a2e", "#6d8a35", "#3e5a22", "#7a6a4a", "#8a8a7a"], 1600, 3);
    });
    return T;
  }

  // The whole board's ground: a flocked mat, darker rough grass outside the wire, worn dirt paths
  function groundTexture(D) {
    const P = 64; // canvas pixels a square
    return tex(D.COLS * P, D.ROWS * P, (g, w, h) => {
      g.fillStyle = "#34401f"; g.fillRect(0, 0, w, h);
      speckle(g, w, h, ["#3f4d24", "#2b3519", "#4b5a2a", "#55602e", "#3a3a22"], 60000, 4);
      // outside the wire: darker, longer grass (level 1's fence)
      const F = D.fence;
      if (F) {
        g.fillStyle = "rgba(10,20,8,.45)";
        g.fillRect(0, 0, (F.x0 + 0.5) * P, h);
        g.fillRect((F.x1 + 0.5) * P, 0, w, h);
        g.fillRect(0, 0, w, (F.y0 + 0.5) * P);
      }
      // the forest floor (level 3): darker all over, needles and mud
      if (D.level === 3) {
        g.fillStyle = "rgba(14,18,8,.25)"; g.fillRect(0, 0, w, h);
        speckle(g, w, h, ["rgba(70,50,30,.5)", "rgba(40,30,20,.5)", "rgba(90,80,50,.3)"], 14000, 3);
        g.fillStyle = "rgba(10,20,8,.35)"; g.fillRect(0, 0, (D.outsideX + 1) * P, h);
      }
      // the river (level 2): dark water with muddy banks
      (D.water || []).forEach(([c, r]) => {
        g.fillStyle = "#4a3f2c"; g.fillRect(c * P - 4, r * P, P + 8, P);
        g.fillStyle = "#16303a"; g.fillRect(c * P, r * P, P, P);
      });
      // worn dirt paths
      g.lineCap = "round"; g.lineJoin = "round";
      D.paths.forEach(path => {
        [[0.75, "rgba(92,74,48,.55)"], [0.45, "rgba(98,80,52,.7)"]].forEach(([width, colour]) => {
          g.strokeStyle = colour;
          g.lineWidth = width * P;
          g.beginPath();
          path.forEach(([x, y], i) => i ? g.lineTo(x * P, y * P) : g.moveTo(x * P, y * P));
          g.stroke();
        });
      });
      speckle(g, w, h, ["rgba(110,90,60,.35)", "rgba(60,50,35,.4)"], 9000, 3);
    });
  }

  // =====================================================================
  // The men: jointed, posed, painted
  // =====================================================================
  function limb(len, top, bottom, mat) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(top, bottom, len, 10), mat, 0, -len / 2, 0));
    return g;
  }

  // The German M35 steel helmet, turned on a lathe: the dome, then the flared skirt
  function m35(mat) {
    const pts = [[0, 0.13], [0.06, 0.126], [0.1, 0.105], [0.122, 0.065], [0.127, 0.02], [0.13, -0.025], [0.145, -0.05], [0.162, -0.062], [0.165, -0.068]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const m = mesh(new THREE.LatheGeometry(pts, 20), mat);
    m.scale.set(1, 1, 1.1);
    return m;
  }

  function kar98k() {
    const g = new THREE.Group();
    const wood = std(0x6b4423, 0.6), metal = std(0x2b2b2b, 0.4, { metalness: 0.6 });
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.07, 0.78), wood, 0, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.11, 0.2), wood, 0, -0.03, -0.38, { rx: 0.15 }));
    g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 8), metal, 0, 0.02, 0.55, { rx: PI / 2 }));
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6), metal, 0.04, 0.04, -0.05, { rz: PI / 2 }));
    return g;
  }

  function stenSilenced() {
    const g = new THREE.Group();
    const metal = std(0x2a2b2c, 0.45, { metalness: 0.6 }), wrap = std(0x5a5240, 0.9);
    g.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.3, 10), metal, 0, 0, 0, { rx: PI / 2 }));
    g.add(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.3, 10), wrap, 0, 0, 0.29, { rx: PI / 2 }));
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.03, 0.035), metal, -0.12, 0, 0.06));
    g.add(mesh(new THREE.BoxGeometry(0.012, 0.012, 0.24), metal, 0, 0.02, -0.26));
    g.add(mesh(new THREE.BoxGeometry(0.012, 0.09, 0.012), metal, 0, -0.02, -0.38));
    return g;
  }

  // The De Lisle carbine (Drummond): a wooden stock and body, and a long fat silencer the whole length of the barrel
  function deLisle() {
    const g = new THREE.Group();
    const wood = std(0x5a3a1e, 0.6), metal = std(0x262728, 0.45, { metalness: 0.6 });
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.075, 0.42), wood, 0, 0, -0.12));
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.11, 0.2), wood, 0, -0.03, -0.4, { rx: 0.15 }));
    g.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.5, 12), metal, 0, 0.015, 0.3, { rx: PI / 2 }));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.06, 0.05), metal, 0, -0.06, -0.02));
    return g;
  }

  // The Welrod (Walsh): a silenced pistol, little more than a long tube with a grip under its back end.
  // Barrel along +z, grip down (-y), the grip at 0 so it sits in the hand
  function welrod() {
    const g = new THREE.Group();
    const metal = std(0x222324, 0.45, { metalness: 0.6 }), grip = std(0x1a1a1a, 0.8);
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 10), metal, 0, 0.03, 0.11, { rx: PI / 2 }));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), grip, 0, -0.03, 0, { rx: -0.2 }));
    g.add(mesh(new THREE.BoxGeometry(0.012, 0.02, 0.03), metal, 0, -0.005, 0.04));
    return g;
  }

  // The Fairbairn-Sykes fighting knife (Kerr): a thin steel blade, a brass grip. Blade along +z
  function fsKnife() {
    const g = new THREE.Group();
    const steel = std(0xb8bcc0, 0.25, { metalness: 0.9 }), brass = std(0x8a6a2a, 0.4, { metalness: 0.6 });
    g.add(mesh(new THREE.ConeGeometry(0.014, 0.2, 4), steel, 0, 0, 0.13, { rx: PI / 2 }));
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.012, 0.012), brass, 0, 0, 0.03));
    g.add(mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.09, 8), brass, 0, 0, -0.02, { rx: PI / 2 }));
    return g;
  }

  // Which kit a figure carries and how he stands (Steve, v22: each man holds his own weapon, and the poses vary)
  // weapon: kar98k, sten, delisle, welrod or knife; variant: picks one of the poses for that kit
  function kitOfMan(m) {
    return { weapon: m.weapon || "knife", variant: 0 };
  }
  function kitOfGuard(g, index) {
    // the dog handler always has a hand out for his dog's lead
    if (g.dog) return { weapon: "kar98k", variant: "lead" };
    // the others take turns: slung, port arms, on patrol, standing watch
    return { weapon: "kar98k", variant: (index || 0) % 4 };
  }

  // A man of a side ('de' a German guard, 'uk' a commando) in a pose:
  // guard (rifle slung), aim (rifle shouldered), crouch (sneaking), run, prone (crawling), dead.
  // kit (kitOfMan, kitOfGuard): the weapon in his hands, and which of the poses for it.
  // He faces +z, his feet at y 0, life size (scale it with FIGURE_SCALE).
  function soldier(side, pose, kit) {
    const t = textures();
    const de = side === "de";
    // his weapon and which pose for it
    const weapon = (kit && kit.weapon) || (de ? "kar98k" : "sten");
    const variant = kit && kit.variant !== undefined ? kit.variant : 0;
    // a long gun in both hands, a pistol in one, or a knife
    const grip = weapon === "welrod" ? "pistol" : (weapon === "knife" ? "knife" : "long");
    const M = {
      tunic: de ? std(0x5d6152) : std(0xffffff, 0.9, { map: t.camo }),
      trousers: de ? std(0x575b4d) : std(0x55573c),
      boot: std(de ? 0x1b1b1b : 0x2a1d12, 0.5),
      skin: std(0xc9a184, 0.7),
      face: de ? std(0xc9a184, 0.7) : std(0xffffff, 0.8, { map: t.blackFace }),
      helmet: std(0x4a5046, 0.6, { side: THREE.DoubleSide }),
      cap: std(0x2d2a26, 1),
      belt: std(de ? 0x151515 : 0x8a8460, de ? 0.5 : 0.9),
      webbing: std(0x8a8460, 0.9)
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const pelvis = new THREE.Group();
    body.add(pelvis);
    pelvis.add(mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.18, 12), M.trousers, 0, 0, 0, { sz: 0.75 }));

    // legs: hip, knee, foot. German jackboots to the knee; the commando's khaki anklets
    const legs = [-1, 1].map(s => {
      const hip = new THREE.Group();
      hip.position.set(s * 0.085, -0.04, 0);
      pelvis.add(hip);
      hip.add(limb(0.46, 0.085, 0.068, M.trousers));
      const knee = new THREE.Group();
      knee.position.y = -0.46;
      hip.add(knee);
      knee.add(limb(0.44, 0.066, 0.056, de ? M.boot : M.trousers));
      if (!de) knee.add(mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.1, 10), M.webbing, 0, -0.38, 0));
      knee.add(mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), M.boot, 0, -0.46, 0.06));
      return { hip, knee };
    });

    // body and kit
    const torso = new THREE.Group();
    torso.position.y = 0.06;
    pelvis.add(torso);
    torso.add(mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.56, 14), M.tunic, 0, 0.28, 0, { sz: 0.62 }));
    torso.add(mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, PI * 2, 0, PI / 2), M.tunic, 0, 0.5, 0, { sz: 0.62, sy: 0.4 }));
    torso.add(mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.05, 14), M.belt, 0, 0.04, 0, { sz: 0.67 }));
    if (de) {
      // three black ammo pouches each side, Y-straps, a bread bag and canteen at the hip
      [-1, 1].forEach(s => {
        for (let k = 0; k < 3; k++) torso.add(mesh(new THREE.BoxGeometry(0.05, 0.07, 0.04), M.belt, s * (0.05 + k * 0.035), 0.08, 0.115 - k * 0.012));
        torso.add(mesh(new THREE.BoxGeometry(0.025, 0.5, 0.012), M.belt, s * 0.08, 0.32, 0.105, { rz: s * 0.12 }));
      });
      torso.add(mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), std(0x6a6a52), 0.17, -0.02, -0.03));
      torso.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), std(0x3a3a30), 0.18, -0.02, -0.1));
    } else {
      // khaki webbing: basic pouches on the chest, braces, a water bottle
      [-1, 1].forEach(s => {
        torso.add(mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), M.webbing, s * 0.09, 0.33, 0.12));
        torso.add(mesh(new THREE.BoxGeometry(0.03, 0.55, 0.012), M.webbing, s * 0.09, 0.3, 0.1));
      });
      torso.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.13, 10), std(0x55573c), -0.17, -0.02, -0.06));
    }

    // head: a steel helmet, or the commando's knitted cap comforter and blackened face
    const head = new THREE.Group();
    head.position.y = 0.62;
    torso.add(head);
    head.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8), M.skin, 0, 0, 0));
    head.add(mesh(new THREE.SphereGeometry(0.105, 16, 12), M.face, 0, 0.13, 0.01, { sy: 1.15, ry: -PI / 2 }));
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), M.face, 0, 0.12, 0.11));
    if (de) {
      const h = m35(M.helmet);
      h.position.set(0, 0.17, -0.005);
      head.add(h);
    } else {
      head.add(mesh(new THREE.CylinderGeometry(0.1, 0.112, 0.08, 14), M.cap, 0, 0.2, 0, { rz: 0.1 }));
      head.add(mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, PI * 2, 0, PI / 2), M.cap, 0.01, 0.235, 0, { sy: 0.7, rz: 0.25 }));
    }

    // arms: shoulder, elbow, hand
    const arms = [-1, 1].map(s => {
      const sh = new THREE.Group();
      sh.position.set(s * 0.22, 0.5, 0);
      torso.add(sh);
      sh.add(limb(0.3, 0.06, 0.052, M.tunic));
      const el = new THREE.Group();
      el.position.y = -0.3;
      sh.add(el);
      el.add(limb(0.27, 0.05, 0.042, M.tunic));
      el.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), M.skin, 0, -0.29, 0));
      return { sh, el };
    });
    const [L, R] = legs;
    const [AL, AR] = arms;
    pelvis.position.y = 0.95;

    // ---- the poses ----
    // A long gun (Sten or De Lisle) held against the body
    function holdLong(x, y, z, tilt) {
      const gun = weapon === "delisle" ? deLisle() : stenSilenced();
      gun.position.set(x, y, z);
      gun.rotation.x = tilt;
      torso.add(gun);
    }
    // A pistol or knife in a hand, pointing on along the forearm
    function inHand(arm, item) {
      item.position.y = -0.3;
      item.rotation.x = PI / 2;
      arm.el.add(item);
    }
    // the Welrod or the knife
    const small = () => (weapon === "welrod" ? welrod() : fsKnife());
    // A Kar98k held flat against the body, then tilted (rz: muzzle up to his left)
    function rifleAcross(x, y, z, rz) {
      const hold = new THREE.Group();
      hold.position.set(x, y, z);
      hold.rotation.z = rz;
      const rifle = kar98k();
      rifle.rotation.y = PI / 2;
      hold.add(rifle);
      torso.add(hold);
    }
    // Kneeling: the left foot forward, the right knee on the ground
    function kneel() {
      pelvis.position.y = 0.56;
      L.hip.rotation.x = -1.45; L.knee.rotation.x = 1.45;
      R.hip.rotation.x = 0.15; R.knee.rotation.x = 1.45;
    }

    if (pose === "guard") {
      if (variant === 1) {
        // port arms: the rifle held across his chest in both hands, looking out
        AR.sh.rotation.set(-0.55, 0, -0.15); AR.el.rotation.x = -1.35;
        AL.sh.rotation.set(-0.75, 0, 0.2); AL.el.rotation.x = -1.2;
        rifleAcross(0, 0.33, 0.17, 0.75);
        head.rotation.y = -0.3;
      } else if (variant === 2) {
        // on patrol: the rifle at the hip in both hands, muzzle low and forward, weight on one leg
        L.hip.rotation.x = -0.2; R.hip.rotation.x = 0.12;
        AR.sh.rotation.set(-0.35, 0, -0.1); AR.el.rotation.x = -1.0;
        AL.sh.rotation.set(-0.85, 0, 0.3); AL.el.rotation.x = -0.55;
        const rifle = kar98k();
        rifle.position.set(0.05, 0.12, 0.26);
        rifle.rotation.x = 0.3;
        torso.add(rifle);
        head.rotation.y = 0.35;
      } else if (variant === 3) {
        // standing watch: the rifle slung across his back, hands clasped behind him
        AR.sh.rotation.set(0.45, 0, -0.25); AR.el.rotation.x = -0.9;
        AL.sh.rotation.set(0.45, 0, 0.25); AL.el.rotation.x = -0.9;
        rifleAcross(0, 0.32, -0.15, -0.8);
        head.rotation.set(-0.1, -0.4, 0);
      } else {
        // standing easy, rifle slung on the right shoulder, muzzle up, a hand on the sling
        // (the dog handler's left arm reaches forward for the lead)
        AR.sh.rotation.set(-0.25, 0, 0.08); AR.el.rotation.x = -1.5;
        if (variant === "lead") { AL.sh.rotation.set(-0.75, 0, -0.1); AL.el.rotation.x = -0.25; }
        else { AL.sh.rotation.set(0.05, 0, -0.1); AL.el.rotation.x = -0.2; }
        const rifle = kar98k();
        rifle.position.set(0.17, 0.32, -0.14);
        rifle.rotation.set(-PI / 2 + 0.12, 0, -0.18);
        torso.add(rifle);
        head.rotation.y = variant === "lead" ? -0.2 : 0.25;
      }
    } else if (pose === "aim") {
      // rifle at the shoulder, aiming: standing, or (every other guard) down on one knee
      if (variant === 1 || variant === 3) kneel();
      else { L.hip.rotation.x = -0.3; R.hip.rotation.x = 0.25; }
      AR.sh.rotation.set(-1.25, 0, -0.35); AR.el.rotation.x = -0.6;
      AL.sh.rotation.set(-1.45, 0, 0.45); AL.el.rotation.x = -0.15;
      const rifle = kar98k();
      rifle.position.set(0.06, 0.47, 0.32);
      torso.add(rifle);
      head.rotation.set(0.15, -0.1, 0);
    } else if (pose === "crouch") {
      // crouched low, moving
      pelvis.position.y = 0.5;
      L.hip.rotation.x = -1.55; L.knee.rotation.x = 2.35;
      R.hip.rotation.x = -0.55; R.knee.rotation.x = 1.75; R.hip.rotation.z = 0.08;
      torso.rotation.x = 0.5;
      head.rotation.x = -0.45;
      if (grip === "pistol") {
        // the Welrod out at arm's length, the other hand braced at his chest
        AR.sh.rotation.set(-1.9, 0, -0.12); AR.el.rotation.x = -0.1;
        AL.sh.rotation.set(-1.1, 0, 0.3); AL.el.rotation.x = -1.3;
        inHand(AR, small());
        head.rotation.y = -0.15;
      } else if (grip === "knife") {
        // lower still, the knife held low and ready, the other hand reaching out in front
        pelvis.position.y = 0.44;
        torso.rotation.x = 0.65;
        AR.sh.rotation.set(-1.3, 0, -0.25); AR.el.rotation.x = -0.7;
        AL.sh.rotation.set(-1.85, 0, 0.35); AL.el.rotation.x = -0.3;
        inHand(AR, small());
        head.rotation.y = 0.2;
      } else {
        // the gun up, ready
        AR.sh.rotation.set(-0.95, 0, -0.15); AR.el.rotation.x = -0.75;
        AL.sh.rotation.set(-1.35, 0, 0.35); AL.el.rotation.x = -0.35;
        holdLong(0.03, 0.26, 0.3, -0.5);
        // the marksman looks along his sights
        if (weapon === "delisle") head.rotation.set(-0.3, -0.12, 0);
      }
    } else if (pose === "run") {
      // running: a long stride, leaning in
      pelvis.position.y = 0.88;
      L.hip.rotation.x = -0.9; L.knee.rotation.x = 1.1;
      R.hip.rotation.x = 0.55; R.knee.rotation.x = 0.9;
      torso.rotation.x = 0.3;
      head.rotation.x = -0.25;
      if (grip === "pistol") {
        // the pistol held up by his shoulder, the other arm swinging back
        AR.sh.rotation.set(-0.35, 0, -0.1); AR.el.rotation.x = -1.6;
        AL.sh.rotation.set(0.6, 0, 0.15); AL.el.rotation.x = -0.6;
        inHand(AR, small());
      } else if (grip === "knife") {
        // pumping his arms, the knife in his fist
        AR.sh.rotation.set(0.55, 0, -0.1); AR.el.rotation.x = -0.9;
        AL.sh.rotation.set(-0.85, 0, 0.2); AL.el.rotation.x = -1.1;
        inHand(AR, small());
      } else {
        // the gun across his body
        AR.sh.rotation.set(-0.5, 0, -0.1); AR.el.rotation.x = -1.2;
        AL.sh.rotation.set(-0.9, 0, 0.3); AL.el.rotation.x = -0.9;
        holdLong(0.02, 0.28, 0.24, -0.6);
      }
    } else if (pose === "prone") {
      // lying flat, face down, but up on his elbows with his head up, his weapon ahead in his hands (Steve, v22)
      torso.rotation.x = -0.45;
      // upper arms down to the ground, forearms flat along it
      AR.sh.rotation.set(-1.42, 0, -0.15); AR.el.rotation.x = -1.27;
      AL.sh.rotation.set(-1.42, 0, 0.15); AL.el.rotation.x = -1.27;
      L.hip.rotation.set(0, 0, 0.12); R.hip.rotation.set(-0.3, 0, -0.08); R.knee.rotation.x = 0.8;
      // chin up, looking ahead
      head.rotation.x = -0.85;
      if (!de) {
        const gun = grip === "long" ? (weapon === "delisle" ? deLisle() : stenSilenced()) : small();
        inHand(AR, gun);
      }
      body.rotation.x = PI / 2;
      body.position.set(0, 0.14, -0.85);
    } else if (pose === "dead") {
      // dead: flat on his back, arms flung out and legs spread, so you can tell him from a man lying low (Steve, v22)
      L.hip.rotation.set(0, 0, -0.42); L.knee.rotation.x = 0.25;
      R.hip.rotation.set(0, 0, 0.36); R.knee.rotation.x = 0.1;
      AL.sh.rotation.set(-0.2, 0, -1.35); AL.el.rotation.x = -0.4;
      AR.sh.rotation.set(0.1, 0, 1.1); AR.el.rotation.x = -0.2;
      head.rotation.set(-0.15, 0.7, 0);
      body.rotation.x = -PI / 2;
      body.position.set(0, 0.14, 0.85);
    }
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return root;
  }

  // A man on his base, ready for the board
  // ringSide: the base's ring colour, if not the side's (a commando in a German uniform keeps his blue ring, v32)
  function figure(side, pose, kit, ringSide) {
    const g = new THREE.Group();
    const man = soldier(side, pose, kit);
    man.scale.setScalar(FIGURE_SCALE);
    if (pose !== "dead") {
      g.add(base(ringSide || side));
      man.position.y = BASE_TOP;
    }
    g.add(man);
    return g;
  }

  // A flocked round base, the size of a square, with a bold glowing ring in the side's colour
  // (Steve, 2026-11-30, v16: guards red, commandos blue, so you can tell them apart at a glance)
  const SIDE_RING = { de: 0xe0442e, uk: 0x3f8fe8 };
  const baseCache = {};
  function base(side) {
    const t = textures();
    const team = SIDE_RING[side] || SIDE_RING.uk;
    const g = new THREE.Group();
    if (!baseCache.mats) {
      baseCache.top = std(0xffffff, 1, { map: t.baseFlock });
      baseCache.under = std(0x2a2419);
      baseCache.geo = new THREE.CylinderGeometry(0.3, 0.32, 0.05, 28);
      baseCache.ring = new THREE.TorusGeometry(0.305, 0.026, 8, 40);
      baseCache.tuft = new THREE.ConeGeometry(0.012, 0.1, 4);
      baseCache.tuftMat = std(0x9a9a4a);
      baseCache.stone = new THREE.DodecahedronGeometry(0.03);
      baseCache.stoneMat = std(0x77746c);
      baseCache.mats = {};
    }
    // the side's colour, glowing a little so it shows at night: the base's edge and a ring round its top
    if (!baseCache.mats[side]) {
      const glow = std(team, 0.5, { emissive: team, emissiveIntensity: 0.55 });
      baseCache.mats[side] = { edge: [glow, baseCache.top, baseCache.under], ring: glow };
    }
    const mats = baseCache.mats[side];
    g.add(mesh(baseCache.geo, mats.edge, 0, 0.025, 0));
    const s = Math.floor(rnd() * 1000);
    [[0.2, 0.1], [-0.18, -0.13]].forEach(([x, z], i) => {
      for (let k = 0; k < 4; k++) g.add(mesh(baseCache.tuft, baseCache.tuftMat, x + ((s + k * 7) % 5 - 2) * 0.01, 0.09, z + ((s + k * 3) % 5 - 2) * 0.01, { rx: (k - 1.5) * 0.25, rz: (i - 0.5) * 0.4, shadow: false }));
    });
    g.add(mesh(baseCache.stone, baseCache.stoneMat, -0.16, 0.06, 0.17, { shadow: false }));
    g.add(mesh(baseCache.ring, mats.ring, 0, 0.05, 0, { rx: PI / 2, shadow: false }));
    return g;
  }

  // =====================================================================
  // Scenery
  // =====================================================================
  function prism(w, d, h, mat) {
    const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const geo = new THREE.ExtrudeGeometry(tri, { depth: w, bevelEnabled: false });
    geo.rotateY(PI / 2);
    geo.translate(-w / 2, 0, 0);
    return mesh(geo, mat);
  }

  // A wooden barrack hut on a brick footing, tar-paper roof, lit windows facing the camera, a stove chimney.
  // w along x, d along z, centred on 0; doorX is where the door is along the front (default: near the right end).
  // Every material is see-through-able so the hut can fade.
  function barrackHut(w, d, doorX) {
    if (doorX === undefined) doorX = w / 2 - 0.45;
    const t = textures();
    const g = new THREE.Group();
    const H = 1.25;
    const fade = m => { m.transparent = true; return m; };
    const planks = fade(std(0xffffff, 0.9, { map: t.planks }));
    const brick = fade(std(0xffffff, 1, { map: t.brick }));
    const tar = fade(std(0xffffff, 0.95, { map: t.tar }));
    const frame = fade(std(0x2a1e12));
    const door = fade(std(0x3a2a18));
    const lit = fade(new THREE.MeshBasicMaterial({ color: 0xffc870 }));
    const dim = fade(new THREE.MeshBasicMaterial({ color: 0x6a5a40 }));
    const iron = fade(std(0x333333, 0.5, { metalness: 0.5 }));
    g.add(mesh(new THREE.BoxGeometry(w - 0.1, 0.18, d - 0.1), brick, 0, 0.09, 0));
    g.add(mesh(new THREE.BoxGeometry(w - 0.16, H - 0.18, d - 0.16), planks, 0, 0.18 + (H - 0.18) / 2, 0));
    const roof = prism(w + 0.2, d + 0.25, 0.75, tar);
    roof.position.y = H;
    g.add(roof);
    // windows along the front, every other one lit; the door at the right
    const front = d / 2 - 0.07;
    const count = Math.max(2, Math.floor(w / 1.1));
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + 0.6 + i * ((w - 1.6) / Math.max(1, count - 1));
      if (Math.abs(x - doorX) < 0.5) continue;
      g.add(mesh(new THREE.BoxGeometry(0.38, 0.34, 0.03), frame, x, 0.75, front + 0.01));
      g.add(mesh(new THREE.PlaneGeometry(0.3, 0.26), i % 2 ? dim : lit, x, 0.75, front + 0.03, { shadow: false }));
      g.add(mesh(new THREE.BoxGeometry(0.02, 0.26, 0.01), frame, x, 0.75, front + 0.035));
    }
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.8, 0.04), door, doorX, 0.58, front + 0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), iron, -w / 2 + 0.5, H + 0.7, -0.25));
    return g;
  }

  function crate() {
    const t = textures();
    return mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), std(0xffffff, 0.9, { map: t.crate }), 0, 0.39, 0, { ry: (rnd() - 0.5) * 0.3 });
  }

  // A layered pine
  function pine() {
    const g = new THREE.Group();
    const s = 0.9 + rnd() * 0.45;
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.8 * s, 7), std(0x3a2a1c), 0, 0.4 * s, 0));
    [[0.62, 0.9, 0.55], [0.5, 0.8, 1.0], [0.36, 0.7, 1.4], [0.2, 0.5, 1.75]].forEach(([r, h, y], k) => {
      g.add(mesh(new THREE.ConeGeometry(r * s, h * s, 9), std(k % 2 ? 0x1f3b26 : 0x173020, 0.9), (rnd() - 0.5) * 0.05, y * s, 0, { ry: rnd() * PI }));
    });
    return g;
  }

  // A rough wooden fence post
  function post() {
    return mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 7), std(0x5a4630), (rnd() - 0.5) * 0.04, 0.55, 0, { rz: (rnd() - 0.5) * 0.08 });
  }

  // A strand of barbed wire sagging between two points
  const wireMat = () => std(0x6a6a66, 0.4, { metalness: 0.7 });
  function wire(a, b, mat, sag) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * PI) * sag, a.z + (b.z - a.z) * t));
    }
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.008, 4), mat, 0, 0, 0, { shadow: false });
  }

  // Grass tufts scattered over the mat: one instanced mesh, skipping squares `skip(c, r)` says no to
  function tufts(D, skip, count) {
    const geo = new THREE.ConeGeometry(0.014, 0.12, 4);
    const mat = std(0x8a8a44);
    const inst = new THREE.InstancedMesh(geo, mat, count * 5);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (let i = 0; i < count; i++) {
      const gx = rnd() * D.COLS, gy = rnd() * D.ROWS;
      if (skip(Math.floor(gx), Math.floor(gy))) continue;
      for (let k = 0; k < 5; k++) {
        p.set(gx - D.COLS / 2 + (rnd() - 0.5) * 0.07, 0.05, gy - D.ROWS / 2 + (rnd() - 0.5) * 0.07);
        e.set((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7);
        q.setFromEuler(e);
        s.set(1, 0.7 + rnd() * 0.6, 1);
        m.compose(p, q, s);
        inst.setMatrixAt(n++, m);
      }
    }
    inst.count = n;
    inst.receiveShadow = true;
    return inst;
  }

  // =====================================================================
  // Levels 2 and 3 (Steve, v32)
  // =====================================================================
  // A sandbag wall on one square: three courses of fat canvas bags
  function sandbags() {
    const g = new THREE.Group();
    const bag = std(0x8a7a55, 1);
    const geo = new THREE.SphereGeometry(0.5, 10, 6);
    [[0, 0.1], [1, 0.27], [2, 0.43]].forEach(([course, y]) => {
      const n = 3 - (course === 2 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.3 + (course % 2 ? 0.08 : 0);
        g.add(mesh(geo, bag, x, y, (rnd() - 0.5) * 0.05, { sx: 0.32, sy: 0.18, sz: 0.5, ry: (rnd() - 0.5) * 0.3 }));
      }
    });
    return g;
  }

  // A bridge pier: a stone block standing in the river, with a water line
  function pier() {
    const g = new THREE.Group();
    const stone = std(0x7a776c, 0.95);
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), stone, 0, 0.3, 0));
    g.add(mesh(new THREE.BoxGeometry(0.96, 0.08, 0.96), std(0x3d4a40, 1), 0, 0.06, 0));
    return g;
  }

  // A rocket launch ramp, `len` squares long along x: a concrete footing, a long steel rail rising to the east,
  // and a stubby winged rocket at its low end
  function ramp(len) {
    const g = new THREE.Group();
    const concrete = std(0x8a877d, 1), steel = std(0x4a4f52, 0.5, { metalness: 0.5 }), olive = std(0x5a6040, 0.7);
    g.add(mesh(new THREE.BoxGeometry(len - 0.1, 0.12, 0.7), concrete, 0, 0.06, 0));
    const rise = 0.9;
    const angle = Math.atan2(rise, len - 0.4);
    const rail = new THREE.Group();
    rail.add(mesh(new THREE.BoxGeometry(len - 0.2, 0.1, 0.34), steel, 0, 0, 0));
    rail.add(mesh(new THREE.BoxGeometry(len - 0.2, 0.18, 0.04), steel, 0, 0.08, 0.15));
    rail.add(mesh(new THREE.BoxGeometry(len - 0.2, 0.18, 0.04), steel, 0, 0.08, -0.15));
    rail.position.set(0, 0.12 + rise / 2, 0);
    rail.rotation.z = angle;
    g.add(rail);
    // legs under the rail, getting taller to the east
    for (let i = 0; i < len; i++) {
      const x = -len / 2 + 0.5 + i;
      const hgt = 0.12 + rise * ((x + len / 2) / len);
      g.add(mesh(new THREE.BoxGeometry(0.06, hgt, 0.3), steel, x, hgt / 2, 0));
    }
    // the rocket at the bottom of the rail
    const rocket = new THREE.Group();
    rocket.add(mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.8, 10), olive, 0, 0, 0, { rz: PI / 2 }));
    rocket.add(mesh(new THREE.BoxGeometry(0.16, 0.02, 0.7), olive, 0.05, 0, 0));
    rocket.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), olive, -0.2, 0.13, 0, { rz: PI / 2 }));
    rocket.position.set(-len / 2 + 0.7, 0.42, 0);
    rocket.rotation.z = angle;
    g.add(rocket);
    return g;
  }

  // The patrol boat: a grey hull with a little wheelhouse (the searchlight is the board's)
  function boat() {
    const g = new THREE.Group();
    const hull = std(0x55595c, 0.6), deck = std(0x3d3a33, 0.9), cabin = std(0x6a6e70, 0.7);
    g.add(mesh(new THREE.BoxGeometry(0.6, 0.18, 1.2), hull, 0, 0.05, 0));
    g.add(mesh(new THREE.ConeGeometry(0.3, 0.4, 4), hull, 0, 0.05, 0.75, { rx: PI / 2, ry: PI / 4, sx: 1, sz: 0.6 }));
    g.add(mesh(new THREE.BoxGeometry(0.52, 0.03, 1.1), deck, 0, 0.15, 0));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.32), cabin, 0, 0.3, -0.3));
    return g;
  }

  return { FIGURE_SCALE, BASE_TOP, std, mesh, textures, groundTexture, soldier, figure, kitOfMan, kitOfGuard, base, barrackHut, crate, pine, post, wire, wireMat, tufts,
    sandbags, pier, ramp, boat };
})();
