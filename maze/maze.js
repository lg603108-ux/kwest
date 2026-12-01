/* ЛАБИРИНТ — отдельный прототип задания 7. К квесту не подключён. */
(function () {
  'use strict';

  var N = 7, PITCH = 55, BLOCK = 34, ROAD = 21, HALF = BLOCK / 2;
  var CX = (N - 1) * PITCH / 2, CZ = CX;
  var START = { i: 0, j: 3 }, LAB = { i: 3, j: 3 };
  var EYE = 1.72, SPEED = 4.2, BACK = 2.8, TURN = 2.0;
  var TOTAL_CRY = 6;

  var canvas = document.getElementById('c');
  var note = document.getElementById('note');
  var elSec = document.getElementById('sec');
  var elCry = document.getElementById('cry');
  var elHint = document.getElementById('hint');
  var mapBtn = document.getElementById('mapBtn');
  var splitBtn = document.getElementById('splitBtn');

  var renderer, scene, camera, mapCam, pipCam, clock;
  var sceneFog = null;
  var VIEW = 'runner', SPLIT = false;
  var pos = { x: 0, z: 0 }, yaw = 0, tMove = 0;
  var keys = { f: 0, b: 0, l: 0, r: 0 };
  var openE = [], openN = [];
  var rects = [], rooms = [], crystals = [];
  var collected = 0, doorOpen = false;
  var MARKERS = null, DOT = null;
  var seed = 20261201, FRAMES = 0;

  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function cellX(i) { return i * PITCH - CX; }
  function cellZ(j) { return j * PITCH - CZ; }
  function deg(i, j) {
    var d = 0;
    if (i < N - 1 && openE[i][j]) d++;
    if (i > 0 && openE[i - 1][j]) d++;
    if (openN[i][j]) d++;
    if (j < N - 1 && openN[i][j + 1]) d++;
    return d;
  }
  function nbrs(i, j) {
    var a = [];
    if (i < N - 1 && openE[i][j]) a.push({ i: i + 1, j: j });
    if (i > 0 && openE[i - 1][j]) a.push({ i: i - 1, j: j });
    if (openN[i][j]) a.push({ i: i, j: j - 1 });
    if (j < N - 1 && openN[i][j + 1]) a.push({ i: i, j: j + 1 });
    return a;
  }

  // ——— лабиринт ———
  function genOnce() {
    var i, j;
    for (i = 0; i < N; i++) { openE[i] = []; openN[i] = []; for (j = 0; j < N; j++) { openE[i][j] = false; openN[i][j] = false; } }
    var vis = {}, stack = [], cur = { i: START.i, j: START.j };
    vis[cur.i + ',' + cur.j] = 1;
    while (true) {
      var nb = [];
      if (cur.i < N - 1 && !vis[(cur.i + 1) + ',' + cur.j]) nb.push({ i: cur.i + 1, j: cur.j });
      if (cur.i > 0 && !vis[(cur.i - 1) + ',' + cur.j]) nb.push({ i: cur.i - 1, j: cur.j });
      if (cur.j < N - 1 && !vis[cur.i + ',' + (cur.j + 1)]) nb.push({ i: cur.i, j: cur.j + 1 });
      if (cur.j > 0 && !vis[cur.i + ',' + (cur.j - 1)]) nb.push({ i: cur.i, j: cur.j - 1 });
      if (nb.length) {
        var nx = nb[Math.floor(rnd() * nb.length)];
        if (nx.i > cur.i) openE[cur.i][cur.j] = true;
        else if (nx.i < cur.i) openE[nx.i][nx.j] = true;
        else if (nx.j > cur.j) openN[cur.i][cur.j + 1] = true;
        else openN[cur.i][cur.j] = true;
        stack.push(cur); cur = nx; vis[cur.i + ',' + cur.j] = 1;
      } else if (stack.length) { cur = stack.pop(); } else break;
    }
    // петли: лабиринт не должен быть одной длинной кишкой
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i < N - 1 && !openE[i][j] && rnd() < 0.05) openE[i][j] = true;
      if (j < N - 1 && !openN[i][j + 1] && rnd() < 0.05) openN[i][j + 1] = true;
    }
    // лаборатория в центре: дверь смотрит на центральную площадь
    openN[LAB.i][LAB.j] = false;
    openN[LAB.i][LAB.j + 1] = true;
  }
  function cloneRows(a) { var o = []; for (var i = 0; i < a.length; i++) o.push(a[i].slice()); return o; }
  function leafCount() {
    var c = 0;
    for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) if (deg(i, j) === 1) c++;
    return c;
  }
  function makeMaze() {
    var bestE = null, bestN = null, bestC = -1, bestSeed = seed;
    for (var att = 0; att < 24; att++) {
      seed = 20261201 + att * 7919;
      genOnce();
      var c = leafCount();
      if (c > bestC) { bestC = c; bestE = cloneRows(openE); bestN = cloneRows(openN); bestSeed = seed; }
      if (c >= 8 && att >= 5) break;
    }
    openE = bestE; openN = bestN; seed = bestSeed;
  }

  function bfs() {
    var prev = {}, q = [START], seen = {}; seen[START.i + ',' + START.j] = 1;
    while (q.length) {
      var c = q.shift();
      if (c.i === LAB.i && c.j === LAB.j) break;
      var a = nbrs(c.i, c.j);
      for (var k = 0; k < a.length; k++) {
        var n = a[k], key = n.i + ',' + n.j;
        if (seen[key]) continue;
        seen[key] = 1; prev[key] = c; q.push(n);
      }
    }
    var path = [], at = { i: LAB.i, j: LAB.j };
    while (at) { path.unshift(at); if (at.i === START.i && at.j === START.j) break; at = prev[at.i + ',' + at.j]; }
    return path;
  }

  function chooseRooms() {
    var list = [], i, j;
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if ((i === START.i && j === START.j) || (i === LAB.i && j === LAB.j)) continue;
      if (deg(i, j) === 1) list.push({ i: i, j: j });
    }
    // равномерно по лабиринту: сначала по удалённости от старта
    var dist = {}, q = [START]; dist[START.i + ',' + START.j] = 0;
    while (q.length) {
      var c = q.shift(), a = nbrs(c.i, c.j);
      for (var k = 0; k < a.length; k++) {
        var key = a[k].i + ',' + a[k].j;
        if (dist[key] !== undefined) continue;
        dist[key] = dist[c.i + ',' + c.j] + 1; q.push(a[k]);
      }
    }
    list.sort(function (u, v) { return (dist[u.i + ',' + u.j] || 0) - (dist[v.i + ',' + v.j] || 0); });
    var out = [], used = {};
    if (!list.length) return out;
    for (var n = 0; n < TOTAL_CRY; n++) {
      var idx = Math.floor(n * list.length / TOTAL_CRY);
      var k = idx;
      while (k < list.length && used[k]) k++;
      if (k >= list.length) { k = idx; while (k > 0 && used[k]) k--; }
      if (used[k]) continue;
      used[k] = 1; out.push(list[k]);
    }
    return out;
  }

  // ——— материалы ———
  var TEX = {}, MATCACHE = {};
  function faceMat(key, tex, w, h) {
    var k = key + '_' + Math.round(w) + '_' + Math.round(h);
    if (MATCACHE[k]) return MATCACHE[k];
    var t = tex.clone(); t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    var iw = (t.image && t.image.width) || 512, ih = (t.image && t.image.height) || 768;
    var tileH = 5.6 * ih / iw;
    t.repeat.set(Math.max(1, w / 5.6), Math.max(1, h / tileH));
    t.anisotropy = 4;
    var m = new THREE.MeshLambertMaterial({ map: t, color: 0xa8b1b4 });
    MATCACHE[k] = m; return m;
  }
  function walkTexture() {
    var s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.fillStyle = '#454f53'; g.fillRect(0, 0, s, s);
    for (var y = 0; y < s; y += 32) for (var x = 0; x < s; x += 32) {
      var v = 46 + Math.floor(Math.random() * 16);
      g.fillStyle = 'rgb(' + v + ',' + (v + 8) + ',' + (v + 10) + ')';
      g.fillRect(x + 1, y + 1, 30, 30);
      g.fillStyle = 'rgba(30,40,44,.25)'; g.fillRect(x, y, 32, 2); g.fillRect(x, y, 2, 32);
    }
    var t = new THREE.CanvasTexture(cv);
    try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14);
    return t;
  }
  function glowTex() {
    var s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'), rg = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    rg.addColorStop(0, 'rgba(150,255,245,.95)'); rg.addColorStop(.35, 'rgba(48,229,220,.5)');
    rg.addColorStop(1, 'rgba(20,120,120,0)');
    g.fillStyle = rg; g.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(cv);
  }
  function doorTex() {
    var w = 256, h = 340, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#22292c'); gr.addColorStop(1, '#0f1416');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(150,190,190,.25)'; g.lineWidth = 3;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = 'rgba(190,245,245,.10)';
    for (var i = 0; i < 18; i++) g.fillRect(18 + (i % 6) * 38, 22 + Math.floor(i / 6) * 26, 3, 3);
    g.fillStyle = 'rgba(220,240,240,.6)'; g.font = '600 19px Arial'; g.textAlign = 'center';
    g.fillText('ЛАБОРАТОРИЯ', w / 2, 52);
    g.fillStyle = '#30e5dc'; g.fillRect(24, h - 26, w - 48, 6);
    var t = new THREE.CanvasTexture(cv); t.anisotropy = 4; try { t.encoding = THREE.sRGBEncoding; } catch (e) {} return t;
  }
  function dotTex() {
    var s = 160, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.clearRect(0, 0, s, s);
    g.beginPath(); g.arc(s / 2, s / 2 + 12, 30, 0, 7); g.fillStyle = '#30e5dc'; g.fill();
    g.lineWidth = 7; g.strokeStyle = 'rgba(240,255,253,.95)'; g.stroke();
    g.beginPath(); g.moveTo(s / 2, 12); g.lineTo(s / 2 - 15, 44); g.lineTo(s / 2 + 15, 44); g.closePath();
    g.fillStyle = '#eafcfa'; g.fill();
    var t = new THREE.CanvasTexture(cv); return t;
  }
  function cryTex() {
    var s = 96, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.beginPath(); g.moveTo(48, 8); g.lineTo(78, 48); g.lineTo(48, 88); g.lineTo(18, 48); g.closePath();
    g.fillStyle = '#3ce3d8'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#d8fffb'; g.stroke();
    return new THREE.CanvasTexture(cv);
  }

  // ——— геометрия ———
  function addRect(x, z, hx, hz) { rects.push({ x: x, z: z, hx: hx, hz: hz }); }

  function buildWorld() {
    var i, j, m;
    // земля
    var groundTex = TEX.road.clone(); groundTex.needsUpdate = true;
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(30, 30);
    var groundMat = new THREE.MeshPhongMaterial({ map: groundTex, color: 0x2b363b, shininess: 22, specular: 0x202e33 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(430, 430), groundMat);
    ground.rotation.x = -Math.PI / 2; scene.add(ground);

    var walkMat = new THREE.MeshPhongMaterial({ map: walkTexture(), color: 0x6a767a, shininess: 8, specular: 0x334347 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x070b0d });
    var texs = [TEX.f0, TEX.f1, TEX.f2];
    var heights = [20, 26, 32, 38];

    // тротуары под кварталами
    var swGeo = new THREE.PlaneGeometry(BLOCK + 8, BLOCK + 8);
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      var sx = cellX(i) + PITCH / 2, sz = cellZ(j) + PITCH / 2;
      var sw = new THREE.Mesh(swGeo, walkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(sx, 0.11, sz);
      scene.add(sw);
    }

    // кварталы
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      var bx = cellX(i) + PITCH / 2, bz = cellZ(j) + PITCH / 2;
      var h = heights[Math.floor(rnd() * heights.length)];
      var tex = texs[(i * 3 + j) % 3];
      var fm = faceMat('f' + ((i * 3 + j) % 3), tex, BLOCK, h);
      var box = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, h, BLOCK), [fm, fm, roofMat, roofMat, fm, fm]);
      box.position.set(bx, h / 2, bz); scene.add(box);
      addRect(bx, bz, HALF, HALF);
    }

    // закрытые перемычки между кварталами = стены лабиринта
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i < N - 1 && !openE[i][j]) {
        var cx = cellX(i) + PITCH / 2, cz = cellZ(j);
        var hh = heights[Math.floor(rnd() * heights.length)];
        var tx = texs[(i + j) % 3];
        var mm = faceMat('f' + ((i + j) % 3), tx, PITCH - ROAD, hh);
        var bx2 = new THREE.Mesh(new THREE.BoxGeometry(PITCH - ROAD, hh, ROAD), [mm, mm, roofMat, roofMat, mm, mm]);
        bx2.position.set(cx, hh / 2, cz); scene.add(bx2);
        addRect(cx, cz, (PITCH - ROAD) / 2, ROAD / 2);
      }
      if (j < N - 1 && !openN[i][j + 1]) {
        if (i === LAB.i && j + 1 === LAB.j) continue;   // здесь стоит лаборатория, не обычная перемычка
        var cx2 = cellX(i), cz2 = cellZ(j) + PITCH / 2;
        var hh2 = heights[Math.floor(rnd() * heights.length)];
        var tz = texs[(i * 2 + j) % 3];
        var mm2 = faceMat('f' + ((i * 2 + j) % 3), tz, ROAD, hh2);
        var bz2 = new THREE.Mesh(new THREE.BoxGeometry(ROAD, hh2, PITCH - ROAD), [mm2, mm2, roofMat, roofMat, mm2, mm2]);
        bz2.position.set(cx2, hh2 / 2, cz2); scene.add(bz2);
        addRect(cx2, cz2, ROAD / 2, (PITCH - ROAD) / 2);
      }
    }

    // лаборатория: перемычка с дверью, лицом к центральной площади
    var labH = 26;
    var labMat = new THREE.MeshLambertMaterial({ color: 0x1b2326 });
    var labTex = TEX.f0.clone(); labTex.needsUpdate = true;
    labTex.wrapS = labTex.wrapT = THREE.RepeatWrapping;
    labTex.repeat.set(ROAD / 5.6, labH / 8.4);
    try { labTex.encoding = THREE.sRGBEncoding; } catch (e) {}
    var labFace = new THREE.MeshLambertMaterial({ map: labTex, color: 0x59656a });
    var lab = new THREE.Mesh(new THREE.BoxGeometry(ROAD, labH, PITCH - ROAD), [labMat, labMat, roofMat, roofMat, labFace, labMat]);
    lab.position.set(0, labH / 2, cellZ(LAB.j) - PITCH / 2); scene.add(lab);
    addRect(0, cellZ(LAB.j) - PITCH / 2, ROAD / 2, (PITCH - ROAD) / 2);

    // рама двери и сама дверь
    var frameMat = new THREE.MeshLambertMaterial({ color: 0x111719 });
    var doorZ = cellZ(LAB.j) - ROAD / 2;
    [-2.1, 2.1].forEach(function (fx2) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.7, 0.45), frameMat);
      post.position.set(fx2, 2.85, doorZ + 0.20); scene.add(post);
    });
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.55, 0.45), frameMat);
    lintel.position.set(0, 5.85, doorZ + 0.20); scene.add(lintel);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.6),
      new THREE.MeshBasicMaterial({ map: doorTex() }));
    door.position.set(0, 2.3, doorZ + 0.03);
    scene.add(door);
    var lamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x9ff4ec }));
    lamp.position.set(0, 6.3, doorZ + 0.24); scene.add(lamp);
    var doorLight = new THREE.PointLight(0x9ff4ec, 0.9, 22);
    doorLight.position.set(0, 4.2, doorZ + 2.4); scene.add(doorLight);

    // внешний контур
    var ringMat = faceMat('ring', TEX.f0, 393, 30);
    var ringY = 15;
    [[-186, 0, 21, 420], [186, 0, 21, 420], [0, -186, 420, 21], [0, 186, 420, 21]].forEach(function (r) {
      var rb = new THREE.Mesh(new THREE.BoxGeometry(r[2], 30, r[3]), [ringMat, ringMat, roofMat, roofMat, ringMat, ringMat]);
      rb.position.set(r[0], ringY, r[1]); scene.add(rb);
      addRect(r[0], r[1], r[2] / 2, r[3] / 2);
    });

    // комнаты-тупики: постамент и кристалл
    var stone = new THREE.MeshLambertMaterial({ color: 0x05080a });
    var stoneTop = new THREE.MeshLambertMaterial({ color: 0x0c1113 });
    var glow = glowTex();
    for (var k = 0; k < rooms.length; k++) {
      var r = rooms[k], x = cellX(r.i), z = cellZ(r.j);
      var ped = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 0.72, 8), stone);
      ped.position.set(x, 0.36, z); scene.add(ped);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 2.0), stoneTop);
      cap.position.set(x, 0.79, z); scene.add(cap);
      addRect(x, z, 1.5, 1.5);
      var cg = new THREE.Group(); cg.position.set(x, 2.05, z); scene.add(cg);
      var shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshPhongMaterial({ color: 0x23c9c0, emissive: 0x0d6b66, emissiveIntensity: 1.0, shininess: 50, specular: 0x7ff2e8, transparent: true, opacity: 0.92 }));
      shard.scale.set(1, 2.1, 1); cg.add(shard);
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x30e5dc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38 }));
      sp.scale.set(3.6, 3.6, 1); cg.add(sp);
      crystals.push({ x: x, z: z, mesh: cg, got: false, i: r.i, j: r.j });
    }

    // маркеры карты
    MARKERS = new THREE.Group(); scene.add(MARKERS);
    DOT = new THREE.Group();
    var dplane = new THREE.Mesh(new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ map: dotTex(), transparent: true, depthTest: false }));
    dplane.rotation.x = -Math.PI / 2; dplane.renderOrder = 20; DOT.add(dplane);
    DOT.position.set(pos.x, 1.4, pos.z); MARKERS.add(DOT);
    for (var c2 = 0; c2 < crystals.length; c2++) {
      var s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: cryTex(), transparent: true, depthTest: false, depthWrite: false }));
      s2.scale.set(10, 10, 1); s2.position.set(crystals[c2].x, 4.2, crystals[c2].z); s2.renderOrder = 21;
      crystals[c2].mark = s2; MARKERS.add(s2);
    }
    var labMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: cryTex(), color: 0xbfeeee, transparent: true, depthTest: false, depthWrite: false }));
    labMark.scale.set(12, 12, 1); labMark.position.set(0, 4.4, cellZ(LAB.j) - ROAD / 2); labMark.renderOrder = 22;
    MARKERS.add(labMark);
    MARKERS.visible = false;
  }

  // ——— ходьба ———
  function walkable(x, z) {
    if (x < -CX - 10.4 || x > CX + 10.4 || z < -CZ - 10.4 || z > CZ + 10.4) return false;
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (Math.abs(x - r.x) < r.hx + 0.45 && Math.abs(z - r.z) < r.hz + 0.45) return false;
    }
    return true;
  }
  function update(dt) {
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var mv = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
    if (mv !== 0) {
      var sp = mv > 0 ? SPEED : BACK;
      var nx = pos.x + fx * sp * dt * mv, nz = pos.z + fz * sp * dt * mv;
      if (walkable(nx, pos.z)) pos.x = nx;
      if (walkable(pos.x, nz)) pos.z = nz;
      tMove += dt;
    }
    if (keys.l) yaw += TURN * dt;
    if (keys.r) yaw -= TURN * dt;

    var bob = mv !== 0 ? Math.sin(tMove * 8.2) * 0.035 : 0;
    camera.position.set(pos.x, EYE + bob, pos.z);
    camera.lookAt(pos.x + fx * 22, EYE + bob * 0.4, pos.z + fz * 22);

    if (DOT) { DOT.position.set(pos.x, 1.4, pos.z); DOT.rotation.y = yaw; }

    for (var i = 0; i < crystals.length; i++) {
      var c = crystals[i];
      if (c.got) continue;
      var dx = c.x - pos.x, dz = c.z - pos.z;
      if (dx * dx + dz * dz < 2.9 * 2.9) {
        c.got = true; collected++;
        c.mesh.visible = false; if (c.mark) c.mark.visible = false;
        elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length;
      }
    }
    if (!doorOpen && collected >= crystals.length) {
      var ddx = pos.x, ddz = pos.z - (cellZ(LAB.j) - ROAD / 2);
      if (ddx * ddx + ddz * ddz < 5 * 5) { doorOpen = true; elHint.textContent = 'ДВЕРЬ ОТКРЫТА'; }
      else elHint.textContent = 'ВСЕ КРИСТАЛЛЫ СОБРАНЫ — К ДВЕРИ';
    }
  }

  // ——— отрисовка ———
  function renderView(cam, x, y, w, h) {
    if (w < 2 || h < 2) return;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
    if (cam.isPerspectiveCamera) {
      cam.aspect = w / h; cam.updateProjectionMatrix();
      scene.fog = sceneFog; renderer.setClearColor(0x3b4a52, 1);
    } else {
      var H = 415, W = H * w / h;
      cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2;
      cam.updateProjectionMatrix();
      scene.fog = null; renderer.setClearColor(0x0c1417, 1);
    }
    renderer.render(scene, cam);
  }
  function renderPip(cam, x, y, w, h) {
    if (w < 2 || h < 2) return;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
    var H = 175, W = H * w / h;
    cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2;
    cam.updateProjectionMatrix();
    scene.fog = null; renderer.setClearColor(0x0a1215, 1);
    renderer.render(scene, cam);
  }
  function render() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (SPLIT) {
      MARKERS.visible = false; renderView(camera, 0, 0, w, h);
      var s = Math.round(Math.min(w, h) * 0.46);
      var px = Math.round(w - s - 14), py = Math.round(h - s - 56);
      pipCam.position.set(pos.x, 200, pos.z + 10);
      pipCam.lookAt(pos.x, 0, pos.z);
      MARKERS.visible = true; renderPip(pipCam, px, py, s, s);
    } else if (VIEW === 'map') {
      MARKERS.visible = true; renderView(mapCam, 0, 0, w, h);
    } else {
      MARKERS.visible = false; renderView(camera, 0, 0, w, h);
    }
  }

  // ——— сборка ———
  function start() {
    makeMaze();
    var path = bfs();
    if (path.length < 2) { note.textContent = 'Лабиринт не связался'; return; }
    rooms = chooseRooms();
    pos.x = cellX(START.i); pos.z = cellZ(START.j);
    var p1 = path[1];
    yaw = Math.atan2(-(p1.i - START.i), -(p1.j - START.j));

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    try { renderer.outputEncoding = THREE.sRGBEncoding; } catch (e) {}
    try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; } catch (e) {}
    renderer.autoClear = true;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3b4a52);
    sceneFog = new THREE.FogExp2(0x3b4a52, 0.016);
    scene.fog = sceneFog;

    camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 320);
    camera.position.set(pos.x, EYE, pos.z);
    mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1400);
    mapCam.position.set(0, 420, 0);
    mapCam.up.set(0, 0, -1);
    mapCam.lookAt(0, 0, 0);
    pipCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 700);
    pipCam.up.set(0, 0, -1);

    scene.add(new THREE.HemisphereLight(0xc9d2d4, 0x1c2224, 0.95));
    var key = new THREE.DirectionalLight(0xe9eff0, 0.95); key.position.set(-70, 120, 60); scene.add(key);
    var fill = new THREE.DirectionalLight(0x9fc6c9, 0.32); fill.position.set(80, 40, -90); scene.add(fill);

    buildWorld();
    elCry.textContent = 'КРИСТАЛЛЫ 0 / ' + crystals.length;
    note.classList.add('hide');
    clock = new THREE.Clock();
    bind();
    tick();
    window.__ready = true;
  }

  function tick() {
    FRAMES++;
    requestAnimationFrame(tick);
    var dt = Math.min(0.05, clock.getDelta());
    update(dt);
    render();
  }

  // ——— управление ———
  function bind() {
    var pbs = document.querySelectorAll('.pb');
    for (var i = 0; i < pbs.length; i++) {
      (function (b) {
        var k = b.getAttribute('data-k');
        function on(e) { e.preventDefault(); keys[k] = 1; b.classList.add('on'); }
        function off(e) { if (e) e.preventDefault(); keys[k] = 0; b.classList.remove('on'); }
        b.addEventListener('pointerdown', on);
        b.addEventListener('pointerup', off);
        b.addEventListener('pointercancel', off);
        b.addEventListener('pointerleave', off);
      })(pbs[i]);
    }
    mapBtn.addEventListener('click', function () {
      SPLIT = false; VIEW = (VIEW === 'map') ? 'runner' : 'map';
      document.body.classList.toggle('map', VIEW === 'map');
      mapBtn.classList.toggle('on', VIEW === 'map');
      mapBtn.textContent = VIEW === 'map' ? 'К БЕГУНУ' : 'КАРТА';
      splitBtn.classList.remove('on');
    });
    splitBtn.addEventListener('click', function () {
      SPLIT = !SPLIT; if (SPLIT) VIEW = 'runner';
      splitBtn.classList.toggle('on', SPLIT);
      document.body.classList.remove('map');
      mapBtn.textContent = 'КАРТА'; mapBtn.classList.remove('on');
    });
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.f = 1;
      if (k === 's' || k === 'arrowdown') keys.b = 1;
      if (k === 'a' || k === 'arrowleft') keys.l = 1;
      if (k === 'd' || k === 'arrowright') keys.r = 1;
      if (k === 'm') mapBtn.click();
      if (k === 'p') splitBtn.click();
      if (['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright'].indexOf(k) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.f = 0;
      if (k === 's' || k === 'arrowdown') keys.b = 0;
      if (k === 'a' || k === 'arrowleft') keys.l = 0;
      if (k === 'd' || k === 'arrowright') keys.r = 0;
    });
    window.addEventListener('resize', function () {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    });
    ['contextmenu', 'selectstart', 'dragstart'].forEach(function (ev) {
      document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
    });
  }

  // ——— загрузка текстур ———
  function loadAll(cb) {
    var files = { road: '../assets/task07/road.jpg', f0: '../assets/task07/facade1.jpg', f1: '../assets/task07/facade2.jpg', f2: '../assets/task07/facade3.jpg' };
    var left = 0, failed = 0;
    var loader = new THREE.TextureLoader();
    Object.keys(files).forEach(function (k) {
      left++;
      loader.load(files[k], function (t) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
        TEX[k] = t; done();
      }, undefined, function () { failed++; done(); });
    });
    function done() { if (--left === 0) { if (failed) note.textContent = 'Часть текстур не загрузилась'; cb(failed); } }
  }

  window.__maze = {
    pos: function (x, z, y) { pos.x = x; pos.z = z; if (typeof y === 'number') yaw = y; },
    view: function (v) { VIEW = v; SPLIT = (v === 'split'); document.body.classList.toggle('map', v === 'map'); },
    keys: function () { return keys; },
    frames: function () { return FRAMES; },
    press: function (k, v) { keys[k] = v ? 1 : 0; },
    step: function (dt) { update(dt || 0.016); render(); },
    state: function () { return { x: pos.x, z: pos.z, yaw: yaw, view: VIEW, split: SPLIT, rooms: rooms.length, collected: collected, path: bfs().length, crystals: crystals.map(function (c) { return [c.i, c.j]; }) }; }
  };

  loadAll(function () { try { start(); } catch (e) { note.textContent = 'Сбой: ' + e.message; if (window.console) console.error(e); } });
})();
