/* Провал и подземный тоннель — перенос из квеста (task07.js: buildPit, buildTunnel). */
(function () {
  'use strict';
  var BRICK = null;
  function brickTex() {
    if (!BRICK) { BRICK = new THREE.TextureLoader().load('../assets/task07/tex_wall.jpg'); }
    return BRICK;
  }
  function makeRnd(seed) {
    var st = seed || 3131;
    return function () { st = (st * 16807) % 2147483647; return st / 2147483647; };
  }
  function buildPit(parent, env, PIT) {
    var TEX = env.TEX, GLOW = env.GLOW, MIST = env.MIST;
    PIT = PIT || { rx: 6.6, rz: 7.8, depth: 8.6 };
    var g = new THREE.Group(); parent.add(g);
    var r = makeRnd(3131);
    var rimMat = TEX.concrete ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x33393c })
                              : new THREE.MeshLambertMaterial({ color: 0x2a3033 });
    var deepMap = TEX.concrete ? TEX.concrete.clone() : null;
    if (deepMap) { deepMap.needsUpdate = true; deepMap.wrapS = deepMap.wrapT = THREE.RepeatWrapping; deepMap.repeat.set(7, 3); }
    var deepMat = new THREE.MeshLambertMaterial({ map: deepMap, color: 0x2f373b, side: THREE.BackSide });
    var i;
    for (i = 0; i < 26; i++) {
      var a = i / 26 * Math.PI * 2;
      var w = 2.4 + r() * 1.7;
      var slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 1.6 + r() * 0.9), rimMat);
      slab.position.set(Math.cos(a) * PIT.rx * (0.93 + r() * 0.05), -0.06, Math.sin(a) * PIT.rz * (0.93 + r() * 0.05));
      slab.rotation.set((r() - 0.5) * 0.18, a + (r() - 0.5) * 0.2, (r() - 0.5) * 0.14);
      g.add(slab);
    }
    for (var c = 0; c < 16; c++) {
      var ca = r() * Math.PI * 2;
      var cr = new THREE.Mesh(new THREE.PlaneGeometry(0.2 + r() * 0.14, 2.2 + r() * 3.4),
        new THREE.MeshBasicMaterial({ color: 0x5ff2e6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      cr.rotation.x = -Math.PI / 2; cr.rotation.z = ca;
      cr.position.set(Math.cos(ca) * (PIT.rx + 1.4 + r() * 2.6), 0.03, Math.sin(ca) * (PIT.rz + 1.4 + r() * 2.6));
      g.add(cr);
    }
    var funnel = new THREE.Mesh(new THREE.CylinderGeometry(PIT.rx * 0.99, PIT.rx * 0.46, PIT.depth, 34, 1, true), deepMat);
    funnel.scale.x = PIT.rx / PIT.rz;
    funnel.position.y = -PIT.depth / 2;
    g.add(funnel);
    var ledgeMat = TEX.concrete ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x353c40 })
                                : new THREE.MeshLambertMaterial({ color: 0x2b3134 });
    for (var k2 = 0; k2 < 26; k2++) {
      var ka = r() * Math.PI * 2, ky = -1.0 - r() * (PIT.depth - 1.6);
      var t = (0 - ky) / PIT.depth;
      var kr = (PIT.rx * 0.99 + (PIT.rx * 0.46 - PIT.rx * 0.99) * t);
      var ledge = new THREE.Mesh(new THREE.BoxGeometry(0.7 + r() * 1.7, 0.16, 0.5 + r() * 0.9), ledgeMat);
      ledge.position.set(Math.cos(ka) * kr * (PIT.rx / PIT.rz) * 0.97, ky, Math.sin(ka) * kr * 0.97);
      ledge.rotation.set((r() - 0.5) * 0.7, ka + (r() - 0.5) * 0.9, (r() - 0.5) * 0.6);
      g.add(ledge);
    }
    var botMat = TEX.concrete ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x4a5357 })
                              : new THREE.MeshLambertMaterial({ color: 0x2b3236 });
    var bottom = new THREE.Mesh(new THREE.CircleGeometry(PIT.rx * 0.5, 26), botMat);
    bottom.rotation.x = -Math.PI / 2; bottom.position.y = -PIT.depth + 0.02;
    bottom.scale.x = PIT.rx / PIT.rz;
    g.add(bottom);
    var bigMat = TEX.concrete ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x31373a })
                              : new THREE.MeshLambertMaterial({ color: 0x272d30 });
    for (var b = 0; b < 14; b++) {
      var ba = r() * 6.28, br = PIT.rx * (0.2 + r() * 0.22), bs = 0.7 + r() * 1.4;
      var geo = new THREE.BoxGeometry(bs, bs * 0.7, bs * 0.9, 2, 2, 2);
      var posa = geo.attributes.position;
      for (var v = 0; v < posa.count; v++) {
        posa.setXYZ(v, posa.getX(v) + (r() - 0.5) * bs * 0.3, posa.getY(v) + (r() - 0.5) * bs * 0.3, posa.getZ(v) + (r() - 0.5) * bs * 0.3);
      }
      geo.computeVertexNormals();
      var ch = new THREE.Mesh(geo, bigMat);
      ch.position.set(Math.cos(ba) * br * (PIT.rx / PIT.rz), -PIT.depth + bs * 0.35, Math.sin(ba) * br);
      ch.rotation.set(r() * 0.6, r() * 3, r() * 0.5);
      g.add(ch);
    }
    var arch = new THREE.Group();
    arch.position.set(0, -PIT.depth, -2.4);
    var hole = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.9), new THREE.MeshBasicMaterial({ color: 0x0b1416 }));
    hole.position.y = 1.45; arch.add(hole);
    [-1, 1].forEach(function (s) {
      var jamb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 3.1, 1.2), rimMat);
      jamb.position.set(s * 1.9, 1.55, 0.2); jamb.rotation.y = s * 0.06; arch.add(jamb);
    });
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.5, 1.2), rimMat);
    lintel.position.set(0, 3.0, 0.2); arch.add(lintel);
    var archGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x76efe6, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    archGlow.scale.set(4.6, 4.6, 1); archGlow.position.set(0, 1.5, -0.4); arch.add(archGlow);
    g.add(arch);
    var rust = new THREE.MeshLambertMaterial({ color: 0x33302c });
    for (var rb = 0; rb < 14; rb++) {
      var ra = r() * 6.28, rl = 1.0 + r() * 1.8, ry = -0.4 - r() * 6;
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, rl, 5), rust);
      var rr3 = PIT.rx * 0.9;
      rod.position.set(Math.cos(ra) * rr3 * (PIT.rx / PIT.rz), ry, Math.sin(ra) * rr3);
      rod.rotation.set((r() - 0.5) * 1.4, ra, (r() - 0.5) * 1.4);
      g.add(rod);
    }
    var gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x66f0e4, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl2.scale.set(11, 11, 1); gl2.position.y = -PIT.depth + 1.6; g.add(gl2);
    for (var m = 0; m < 10; m++) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: MIST, color: 0xc8eeee, transparent: true, opacity: 0.18, depthWrite: false }));
      var ma = r() * 6.28, mr = r() * PIT.rz * 0.6;
      sp.position.set(Math.cos(ma) * mr, -2 - r() * 5, Math.sin(ma) * mr);
      sp.scale.set(4 + r() * 3, 4 + r() * 3, 1);
      g.add(sp);
    }
    return g;
  }

  function buildTunnel(parent, env, cfg) {
    var TEX = env.TEX, GLOW = env.GLOW, MIST = env.MIST;
    var g = new THREE.Group(); parent.add(g);
    var len = Math.abs(cfg.z0 - cfg.z1), cz = (cfg.z0 + cfg.z1) / 2;
    var r = makeRnd(9191);
    var floorMap = TEX.concrete ? TEX.concrete.clone() : null;
    if (floorMap) { floorMap.needsUpdate = true; floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(2, len / 4); }
    var floor = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, 0.3, len),
      new THREE.MeshBasicMaterial({ map: floorMap, color: 0x5d6a6f }));
    floor.position.set(0, -0.15, cz); g.add(floor);
    for (var p = 0; p < 12; p++) {
      var pud = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + r() * 1.6, 1.0 + r() * 1.8),
        new THREE.MeshBasicMaterial({ color: 0x8fe6e2, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false }));
      pud.rotation.x = -Math.PI / 2;
      pud.position.set((r() - 0.5) * cfg.w * 0.7, 0.015, cz + (r() - 0.5) * len * 0.95);
      g.add(pud);
    }
    var wallMap = brickTex().clone();
    wallMap.needsUpdate = true; wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping;
    wallMap.repeat.set(len / 2.1, 1.15);
    var wallMat = new THREE.MeshBasicMaterial({ map: wallMap, color: 0xdfe6e8 });
    [-1, 1].forEach(function (s) {
      var w = new THREE.Mesh(new THREE.BoxGeometry(0.4, cfg.h, len), wallMat);
      w.position.set(s * (cfg.w / 2 + 0.2), cfg.h / 2, cz); g.add(w);
    });
    var ceil = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.8, 0.3, len - 2.9),
      new THREE.MeshBasicMaterial({ color: 0x2b3437 }));
    ceil.position.set(0, cfg.h + 0.15, cz + 1.45); g.add(ceil);
    for (var pz = cfg.z0; pz > cfg.z1; pz -= 9) {
      [-1, 1].forEach(function (s) {
        var pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, cfg.h, 0.45), new THREE.MeshBasicMaterial({ color: 0x4b555a }));
        pil.position.set(s * (cfg.w / 2 - 0.11), cfg.h / 2, pz); g.add(pil);
      });
    }
    var pipeMat = new THREE.MeshBasicMaterial({ color: 0x2b3339 });
    var pipeMat2 = new THREE.MeshBasicMaterial({ color: 0x242b30 });
    function pipeAlong(x, y, rad, mat) {
      var pm = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 10), mat);
      pm.rotation.x = Math.PI / 2; pm.position.set(x, y, cz); g.add(pm);
    }
    [-1, 1].forEach(function (s) {
      pipeAlong(s * (cfg.w / 2 - 0.26), 0.52, 0.17, pipeMat);
      pipeAlong(s * (cfg.w / 2 - 0.16), 2.40, 0.09, pipeMat2);
      pipeAlong(s * (cfg.w / 2 - 0.12), 2.68, 0.06, pipeMat2);
    });
    pipeAlong(-0.7, cfg.h - 0.22, 0.10, pipeMat2);
    pipeAlong(0.7, cfg.h - 0.18, 0.08, pipeMat2);
    for (var lz2 = cfg.z0 - 5; lz2 > cfg.z1; lz2 -= 7) {
      var lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: 0xcffbf5 }));
      lampBox.position.set(0, cfg.h - 0.12, lz2); g.add(lampBox);
      var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x8ff2ea, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      gl.scale.set(4.2, 4.2, 1); gl.position.set(0, cfg.h - 0.2, lz2); g.add(gl);
    }
    for (var d = 0; d < 18; d++) {
      var bs = 0.25 + r() * 0.5;
      var ch = new THREE.Mesh(new THREE.BoxGeometry(bs, bs * 0.7, bs), new THREE.MeshBasicMaterial({ color: 0x4f585d }));
      ch.position.set((r() < 0.5 ? -1 : 1) * (cfg.w / 2 - 0.7 - r() * 0.3), bs * 0.4, cz + (r() - 0.5) * len * 0.95);
      ch.rotation.set(r(), r() * 3, r());
      g.add(ch);
    }
    for (var mi = 0; mi < 10; mi++) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: MIST, color: 0xbde8ea, transparent: true, opacity: 0.12, depthWrite: false }));
      sp.position.set((r() - 0.5) * cfg.w * 0.8, 0.6 + r() * 2.4, cz + (r() - 0.5) * len * 0.9);
      sp.scale.set(3 + r() * 3, 3 + r() * 3, 1);
      g.add(sp);
    }
    // шахта выхода с лестницей: от пола тоннеля до улицы
    var shZ = cfg.z1 + 1.6, shW = 2.5, topH = (cfg.top !== undefined ? cfg.top : 11.2);
    var shMap = brickTex().clone();
    shMap.needsUpdate = true; shMap.wrapS = shMap.wrapT = THREE.RepeatWrapping;
    shMap.repeat.set(2, 5);
    var shMat = new THREE.MeshBasicMaterial({ map: shMap, color: 0xd6dee0 });
    [-1, 1].forEach(function (s) {
      var w1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, topH, shW), shMat);
      w1.position.set(s * (shW / 2 + 0.15), topH / 2, shZ); g.add(w1);
    });
    var backWall = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.6, topH, 0.3), shMat);
    backWall.position.set(0, topH / 2, shZ - 1.45); g.add(backWall);
    // глухая задняя стенка: чтобы коридор не просвечивал насквозь
    var endCap = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.8, cfg.h + 0.4, 0.4), shMat);
    endCap.position.set(0, (cfg.h + 0.4) / 2, cfg.z1 - 2.2); g.add(endCap);
    var shLamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: 0xcffbf5 }));
    shLamp.position.set(-shW / 2 + 0.18, topH * 0.55, shZ); g.add(shLamp);
    var shGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x9ff4ec, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    shGlow.scale.set(3.4, 3.4, 1); shGlow.position.copy(shLamp.position); g.add(shGlow);
    var ladderMat = new THREE.MeshBasicMaterial({ color: 0x7f8a8f });
    [-0.32, 0.32].forEach(function (lx) {
      var rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, topH - 0.6, 0.06), ladderMat);
      rail.position.set(lx, (topH - 0.6) / 2 + 0.2, shZ - 1.05); g.add(rail);
    });
    for (var ry = 0.3; ry < topH - 0.4; ry += 0.4) {
      var rung = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.05), ladderMat);
      rung.position.set(0, ry, shZ - 1.05); g.add(rung);
    }
    return g;
  }
  window.QUEST_UNDER = { pit: buildPit, tunnel: buildTunnel };
})();
