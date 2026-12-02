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
  var mapBtn = document.getElementById('mapBtn');
  var splitBtn = document.getElementById('splitBtn');

  var renderer, scene, camera, mapCam, pipCam, clock, caps = null, WORLD = null, MAPWORLD = null;
  var sceneFog = null;
  var VIEW = 'runner', SPLIT = false;
  var pos = { x: 0, z: 0 }, yaw = 0, tMove = 0, jumpT = 0, duckT = 0;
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
  function faceMat(key, tex, w, h, col) {
    var c = col || 0xa8b1b4;
    var k = key + '_' + Math.round(w) + '_' + Math.round(h) + '_' + c;
    if (MATCACHE[k]) return MATCACHE[k];
    var t = tex.clone(); t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    var iw = (t.image && t.image.width) || 512, ih = (t.image && t.image.height) || 768;
    var tileH = 5.6 * ih / iw;
    t.repeat.set(Math.max(1, w / 5.6), Math.max(1, h / tileH));
    t.anisotropy = 4;
    var m = new THREE.MeshLambertMaterial({ map: t, color: c });
    MATCACHE[k] = m; return m;
  }

  // ——— процедурные фасады кварталов: ровные окна, бирюза, бетонные проёмы ———
  var TILES = null, TILEM = {};
  function facadeTiles() {
    if (TILES) return TILES;
    var pal = ['#2a343a', '#2d383d', '#333d42', '#283237'];
    TILES = [];
    for (var v = 0; v < 4; v++) {
      var cell = 96, cols = 4, rows = 4, cw = cols * cell, ch = rows * cell;
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      var g = cv.getContext('2d');
      var ev = document.createElement('canvas'); ev.width = cw; ev.height = ch;
      var ge = ev.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, cw, ch);
      g.fillStyle = pal[v]; g.fillRect(0, 0, cw, ch);
      for (var n1 = 0; n1 < 220; n1++) {
        g.fillStyle = 'rgba(0,0,0,' + (0.02 + Math.random() * 0.05).toFixed(3) + ')';
        g.fillRect(Math.random() * cw, Math.random() * ch, Math.random() * 22, Math.random() * 4);
      }
      g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 2;
      for (var c0 = 0; c0 <= cols; c0++) { g.beginPath(); g.moveTo(c0 * cell, 0); g.lineTo(c0 * cell, ch); g.stroke(); }
      for (var r0 = 0; r0 <= rows; r0++) { g.beginPath(); g.moveTo(0, r0 * cell); g.lineTo(cw, r0 * cell); g.stroke(); }
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var ox = c * cell, oy = r * cell;
          var wx = ox + cell * 0.22, wy = oy + cell * 0.19, ww = cell * 0.56, wh = cell * 0.54;
          var roll = Math.random();
          var brick = roll < 0.13, part = !brick && roll < 0.2;
          var anom = !brick && !part && roll > 0.94, lit = !brick && !part && !anom && roll > 0.5;
          if (anom) {
            var halo = g.createRadialGradient(wx + ww / 2, wy + wh / 2, ww * 0.2, wx + ww / 2, wy + wh / 2, ww * 1.5);
            halo.addColorStop(0, 'rgba(55,235,220,0.32)'); halo.addColorStop(1, 'rgba(55,235,220,0)');
            g.fillStyle = halo; g.fillRect(wx - ww, wy - wh, ww * 3, wh * 3);
          }
          g.fillStyle = '#141b1e'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
          g.fillStyle = '#3f4c51'; g.fillRect(wx, wy, ww, wh);
          if (brick || part) {
            var fill = brick ? wh - 6 : (wh - 6) * 0.62;
            g.fillStyle = '#3a4449'; g.fillRect(wx + 3, wy + 3 + (wh - 6 - fill), ww - 6, fill);
            g.fillStyle = '#2b343a';
            for (var ml = 1; ml < 4; ml++) g.fillRect(wx + 3, wy + 3 + (wh - 6 - fill) + fill * ml / 4, ww - 6, 1.5);
            g.strokeStyle = 'rgba(10,14,16,.75)'; g.lineWidth = 2;
            g.strokeRect(wx + 3, wy + 3 + (wh - 6 - fill), ww - 6, fill);
            if (part) { g.fillStyle = '#0a2426'; g.fillRect(wx + 3, wy + 3, ww - 6, (wh - 6) * 0.38); }
            g.fillStyle = '#46525a'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
            continue;
          }
          g.fillStyle = anom ? '#1fc8b8' : (lit ? '#0a6459' : '#0a2f2d');
          g.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
          if (lit || anom) {
            g.fillStyle = anom ? 'rgba(200,255,250,.5)' : 'rgba(170,255,248,.2)';
            g.fillRect(wx + 3, wy + 3, ww - 6, 3);
            ge.fillStyle = anom ? '#6ff5e8' : '#1fbfae';
            ge.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
          }
          g.fillStyle = '#4b595e';
          g.fillRect(wx + ww / 2 - 1, wy + 3, 2, wh - 6);
          g.fillRect(wx + 3, wy + wh / 2 - 1, ww - 6, 2);
          g.fillStyle = '#46525a'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
        }
      }
      var t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      var e = new THREE.CanvasTexture(ev); e.anisotropy = 4; e.wrapS = e.wrapT = THREE.RepeatWrapping;
      TILES.push({ map: t, em: e });
    }
    return TILES;
  }
  function blockMat(v, w, h) {
    var key = v + '_' + Math.round(w) + '_' + Math.round(h);
    if (TILEM[key]) return TILEM[key];
    var t = facadeTiles()[v % 4];
    var map = t.map.clone(); map.needsUpdate = true; map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, w / 12), Math.max(1, h / 12));
    var em = t.em.clone(); em.needsUpdate = true; em.wrapS = em.wrapT = THREE.RepeatWrapping;
    em.repeat.set(Math.max(1, w / 12), Math.max(1, h / 12));
    var m = new THREE.MeshLambertMaterial({ map: map, emissive: 0x1a8f83, emissiveMap: em, emissiveIntensity: 0.7 });
    TILEM[key] = m; return m;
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

  function personTex() {
    var s = 160, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'); g.clearRect(0, 0, s, s);
    // мягкий бирюзовый ореол, чтобы чёрная фигурка читалась на улице
    var rg = g.createRadialGradient(80, 82, 8, 80, 82, 62);
    rg.addColorStop(0, 'rgba(47,215,201,.10)'); rg.addColorStop(1, 'rgba(47,215,201,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(80, 82, 62, 0, 7); g.fill();
    g.fillStyle = '#020406'; g.strokeStyle = 'rgba(95,240,226,.95)'; g.lineWidth = 2.5;
    // плечи и торс
    g.beginPath(); g.ellipse(80, 92, 30, 36, 0, 0, 7); g.fill(); g.stroke();
    // руки
    g.beginPath(); g.ellipse(45, 96, 12, 26, 0.35, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(115, 96, 12, 26, -0.35, 0, 7); g.fill(); g.stroke();
    // голова
    g.beginPath(); g.arc(80, 46, 20, 0, 7); g.fill(); g.stroke();
    // ноги
    g.beginPath(); g.ellipse(68, 136, 9, 18, 0.05, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(92, 136, 9, 18, -0.05, 0, 7); g.fill(); g.stroke();
    return new THREE.CanvasTexture(cv);
  }
  function arrowTex() {
    var w = 128, h = 192, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
    g.shadowColor = 'rgba(47,215,201,.95)'; g.shadowBlur = 22;
    g.fillStyle = '#2fd7c9';
    g.fillRect(52, 78, 24, 96);
    g.beginPath(); g.moveTo(20, 86); g.lineTo(108, 86); g.lineTo(64, 18); g.closePath(); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#2fd7c9';
    g.fillRect(60, 86, 8, 80);
    return new THREE.CanvasTexture(cv);
  }
  function spiderIcon() {
    var s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'); g.clearRect(0, 0, s, s);
    var rg = g.createRadialGradient(64, 64, 6, 64, 64, 60);
    rg.addColorStop(0, 'rgba(47,215,201,.32)'); rg.addColorStop(1, 'rgba(47,215,201,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.strokeStyle = '#0a0f11'; g.lineWidth = 6; g.lineCap = 'round';
    for (var i = 0; i < 4; i++) {
      var a = -0.9 + i * 0.6;
      g.beginPath(); g.moveTo(64, 64); g.quadraticCurveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 26, 64 + Math.cos(a) * 54, 64 + Math.sin(a) * 46); g.stroke();
      g.beginPath(); g.moveTo(64, 64); g.quadraticCurveTo(64 - Math.cos(a) * 40, 64 + Math.sin(a) * 26, 64 - Math.cos(a) * 54, 64 + Math.sin(a) * 46); g.stroke();
    }
    g.fillStyle = '#05080a'; g.strokeStyle = 'rgba(47,215,201,.8)'; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(64, 74, 20, 26, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(64, 42, 13, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#5ff0e2'; g.beginPath(); g.arc(58, 40, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(70, 40, 2.6, 0, 7); g.fill();
    return new THREE.CanvasTexture(cv);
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
    WORLD = new THREE.Group(); scene.add(WORLD);
    // земля
    var groundTex = TEX.road.clone(); groundTex.needsUpdate = true;
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(30, 30);
    var groundMat = new THREE.MeshPhongMaterial({ map: groundTex, color: 0x1c2529, shininess: 22, specular: 0x2a3d40 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(430, 430), groundMat);
    ground.rotation.x = -Math.PI / 2; WORLD.add(ground);

    var walkMat = new THREE.MeshPhongMaterial({ map: walkTexture(), color: 0x3a4549, shininess: 8, specular: 0x232f33 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x070b0d });
    var texs = [TEX.f0, TEX.f1, TEX.f2];
    var heights = [21, 27, 33, 39];

    // тротуары под кварталами
    var swGeo = new THREE.PlaneGeometry(BLOCK + 8, BLOCK + 8);
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      var sx = cellX(i) + PITCH / 2, sz = cellZ(j) + PITCH / 2;
      var sw = new THREE.Mesh(swGeo, walkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(sx, 0.11, sz);
      WORLD.add(sw);
    }

    // кварталы
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      var bx = cellX(i) + PITCH / 2, bz = cellZ(j) + PITCH / 2;
      var h = heights[Math.floor(rnd() * heights.length)];
      var fm = blockMat((i * 3 + j) % 4, BLOCK, h);
      var box = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, h, BLOCK), [fm, fm, roofMat, roofMat, fm, fm]);
      box.position.set(bx, h / 2, bz); WORLD.add(box);
      addRect(bx, bz, HALF, HALF);
    }

    // закрытые перемычки между кварталами = стены лабиринта
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i < N - 1 && !openE[i][j]) {
        var cx = cellX(i) + PITCH / 2, cz = cellZ(j);
        var hh = heights[Math.floor(rnd() * heights.length)];
        var mm = blockMat((i + j) % 4, PITCH - ROAD, hh);
        var ms = blockMat((i + j) % 4, ROAD, hh);
        var bx2 = new THREE.Mesh(new THREE.BoxGeometry(PITCH - ROAD, hh, ROAD), [ms, ms, roofMat, roofMat, mm, mm]);
        bx2.position.set(cx, hh / 2, cz); WORLD.add(bx2);
        addRect(cx, cz, (PITCH - ROAD) / 2, ROAD / 2);
      }
      if (j < N - 1 && !openN[i][j + 1]) {
        if (i === LAB.i && j + 1 === LAB.j) continue;   // здесь стоит лаборатория, не обычная перемычка
        var cx2 = cellX(i), cz2 = cellZ(j) + PITCH / 2;
        var hh2 = heights[Math.floor(rnd() * heights.length)];
        var mL = blockMat((i * 2 + j) % 4, PITCH - ROAD, hh2);
        var mS = blockMat((i * 2 + j) % 4, ROAD, hh2);
        var bz2 = new THREE.Mesh(new THREE.BoxGeometry(ROAD, hh2, PITCH - ROAD), [mL, mL, roofMat, roofMat, mS, mS]);
        bz2.position.set(cx2, hh2 / 2, cz2); WORLD.add(bz2);
        addRect(cx2, cz2, ROAD / 2, (PITCH - ROAD) / 2);
      }
    }

    // фонари по углам кварталов
    for (var li = 0; li < N; li++) for (var lj = 0; lj < N; lj++) {
      if ((li + lj) % 2) continue;
      mazeLamp(cellX(li) + 10.9, cellZ(lj) + 10.9, li % 4 ? 1 : -1, (li + lj) % 4 === 0);
    }

    // фонари в середине кварталов
    for (var mi = 0; mi < N - 1; mi++) for (var mj = 0; mj < N - 1; mj++) {
      if ((mi + mj) % 2) continue;
      mazeLamp(cellX(mi) + 27.5, cellZ(mj) + 10.9, 1, (mi + mj) % 4 === 0);
      mazeLamp(cellX(mi) + 10.9, cellZ(mj) + 27.5, -1, false);
    }

    // аномальные гнёзда на улицах
    [[-110, 44], [55, -110], [110, 55]].forEach(function (npos) {
      var cm = new THREE.MeshBasicMaterial({ color: 0x66fff2 });
      for (var ci = 0; ci < 8; ci++) {
        var ch = 0.3 + rnd() * 0.9;
        var cc = new THREE.Mesh(new THREE.ConeGeometry(0.08 + rnd() * 0.08, ch, 4), cm);
        cc.position.set(npos[0] + (rnd() - 0.5) * 1.6, ch / 2, npos[1] + (rnd() - 0.5) * 1.6);
        cc.rotation.set((rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6); WORLD.add(cc);
      }
      var ns = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x2fd7c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }));
      ns.scale.set(4, 4, 1); ns.position.set(npos[0], 0.8, npos[1]); WORLD.add(ns);
      var nl = new THREE.PointLight(0x2fd7c9, 0.7, 10); nl.position.set(npos[0], 0.9, npos[1]); WORLD.add(nl);
    });

    // лаборатория: перемычка с дверью, лицом к центральной площади
    var labH = 26;
    var labMat = new THREE.MeshLambertMaterial({ color: 0x1b2326 });
    var labTex = TEX.f0.clone(); labTex.needsUpdate = true;
    labTex.wrapS = labTex.wrapT = THREE.RepeatWrapping;
    labTex.repeat.set(ROAD / 5.6, labH / 8.4);
    try { labTex.encoding = THREE.sRGBEncoding; } catch (e) {}
    var labFace = new THREE.MeshLambertMaterial({ map: labTex, color: 0x59656a });
    var lab = new THREE.Mesh(new THREE.BoxGeometry(ROAD, labH, PITCH - ROAD), [labMat, labMat, roofMat, roofMat, labFace, labMat]);
    lab.position.set(0, labH / 2, cellZ(LAB.j) - PITCH / 2); WORLD.add(lab);
    addRect(0, cellZ(LAB.j) - PITCH / 2, ROAD / 2, (PITCH - ROAD) / 2);

    // рама двери и сама дверь
    var frameMat = new THREE.MeshLambertMaterial({ color: 0x111719 });
    var doorZ = cellZ(LAB.j) - ROAD / 2;
    [-2.1, 2.1].forEach(function (fx2) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.7, 0.45), frameMat);
      post.position.set(fx2, 2.85, doorZ + 0.20); WORLD.add(post);
    });
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.55, 0.45), frameMat);
    lintel.position.set(0, 5.85, doorZ + 0.20); WORLD.add(lintel);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.6),
      new THREE.MeshBasicMaterial({ map: doorTex() }));
    door.position.set(0, 2.3, doorZ + 0.03);
    WORLD.add(door);
    var lamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x9ff4ec }));
    lamp.position.set(0, 6.3, doorZ + 0.24); WORLD.add(lamp);
    var doorLight = new THREE.PointLight(0x9ff4ec, 0.9, 22);
    doorLight.position.set(0, 4.2, doorZ + 2.4); WORLD.add(doorLight);

    // внешний контур
    var ringMat = blockMat(0, 420, 30);
    var ringY = 15;
    [[-186, 0, 21, 420], [186, 0, 21, 420], [0, -186, 420, 21], [0, 186, 420, 21]].forEach(function (r) {
      var rb = new THREE.Mesh(new THREE.BoxGeometry(r[2], 30, r[3]), [ringMat, ringMat, roofMat, roofMat, ringMat, ringMat]);
      rb.position.set(r[0], ringY, r[1]); WORLD.add(rb);
      addRect(r[0], r[1], r[2] / 2, r[3] / 2);
    });

    // комнаты-тупики: постамент и кристалл
    var stone = new THREE.MeshLambertMaterial({ color: 0x05080a });
    var stoneTop = new THREE.MeshLambertMaterial({ color: 0x0c1113 });
    var glow = glowTex();
    for (var k = 0; k < rooms.length; k++) {
      var r = rooms[k], x = cellX(r.i), z = cellZ(r.j);
      var wt = walkTexture(); wt.repeat.set(5, 5);
      var court = new THREE.Mesh(new THREE.PlaneGeometry(17, 17),
        new THREE.MeshPhongMaterial({ map: wt, color: 0x2f3a3e, shininess: 8, specular: 0x2a383c }));
      court.rotation.x = -Math.PI / 2; court.position.set(x, 0.13, z); WORLD.add(court);
      var ped = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 0.72, 8), stone);
      ped.position.set(x, 0.36, z); WORLD.add(ped);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 2.0), stoneTop);
      cap.position.set(x, 0.79, z); WORLD.add(cap);
      addRect(x, z, 1.5, 1.5);
      var cg = new THREE.Group(); cg.position.set(x, 2.05, z); WORLD.add(cg);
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
    var dplane = new THREE.Mesh(new THREE.PlaneGeometry(20, 26),
      new THREE.MeshBasicMaterial({ map: personTex(), transparent: true, depthTest: true, depthWrite: false }));
    dplane.rotation.x = -Math.PI / 2; dplane.position.y = 0.25; dplane.renderOrder = 21; DOT.add(dplane);
    var dring = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.2, 32),
      new THREE.MeshBasicMaterial({ color: 0x2fd7c9, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    dring.rotation.x = -Math.PI / 2; dring.position.y = 0.2; dring.renderOrder = 20; DOT.add(dring);
    var darrow = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 9.2),
      new THREE.MeshBasicMaterial({ map: arrowTex(), transparent: true, depthTest: true, depthWrite: false }));
    darrow.rotation.set(-Math.PI / 2, 0, 0); darrow.position.set(0, 0.3, -14.5); darrow.renderOrder = 22; DOT.add(darrow);
    DOT.userData.arrow = darrow;
    DOT.position.set(pos.x, 0, pos.z); MARKERS.add(DOT);
    for (var spi = 0; spi < SPIDERS.length; spi++) {
      var sm = new THREE.Mesh(new THREE.PlaneGeometry(11, 11),
        new THREE.MeshBasicMaterial({ map: spiderIcon(), transparent: true, depthTest: true, depthWrite: false }));
      sm.rotation.x = -Math.PI / 2; sm.position.set(cellX(SPIDERS[spi].i), 0.28, cellZ(SPIDERS[spi].j));
      sm.renderOrder = 21; MARKERS.add(sm);
    }
    for (var c2 = 0; c2 < crystals.length; c2++) {
      var cb = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 22, 6),
        new THREE.MeshBasicMaterial({ color: 0x30e5dc, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
      cb.position.set(crystals[c2].x, 11, crystals[c2].z); MARKERS.add(cb);
      var s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: cryTex(), color: 0x30e5dc, transparent: true, depthTest: true, depthWrite: false }));
      s2.scale.set(11, 11, 1); s2.position.set(crystals[c2].x, 22, crystals[c2].z); s2.renderOrder = 21;
      var cglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x30e5dc, transparent: true, blending: THREE.AdditiveBlending, depthTest: true, depthWrite: false, opacity: 0.3 }));
      cglow.scale.set(10, 10, 1); cglow.position.copy(s2.position); cglow.renderOrder = 20;
      crystals[c2].mark = s2; crystals[c2].glow = cglow; crystals[c2].beam = cb; MARKERS.add(cglow); MARKERS.add(s2);
    }
    var labMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: cryTex(), color: 0xbfeeee, transparent: true, depthTest: true, depthWrite: false }));
    labMark.scale.set(12, 12, 1); labMark.position.set(0, 24, cellZ(LAB.j) - ROAD / 2);
    var labBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 24, 6), new THREE.MeshBasicMaterial({ color: 0x9ff4ec, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }));
    labBeam.position.set(0, 12, cellZ(LAB.j) - ROAD / 2); MARKERS.add(labBeam); labMark.renderOrder = 22;
    MARKERS.add(labMark);
    MARKERS.visible = false;
    buildMapWorld();
  }



  function mapWallTexture() {
    var w = 128, h = 128, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.fillStyle = '#101a1e'; g.fillRect(0, 0, w, h);
    for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) {
      var lit = Math.random();
      g.fillStyle = lit > 0.72 ? '#2ee6d8' : (lit > 0.55 ? '#1d5557' : '#0a1114');
      g.fillRect(8 + x * 19, 10 + y * 28, 11, 14);
    }
    var t = new THREE.CanvasTexture(cv);
    try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1);
    return t;
  }


  function mapLabel(text) {
    var w = 768, h = 160, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.fillStyle = 'rgba(4,16,18,.85)';
    g.strokeStyle = '#2fd7c9'; g.lineWidth = 4;
    g.beginPath();
    var r = 22;
    g.moveTo(r, 4); g.lineTo(w - r, 4); g.quadraticCurveTo(w - 4, 4, w - 4, r);
    g.lineTo(w - 4, h - r); g.quadraticCurveTo(w - 4, h - 4, w - r, h - 4);
    g.lineTo(r, h - 4); g.quadraticCurveTo(4, h - 4, 4, h - r);
    g.lineTo(4, r); g.quadraticCurveTo(4, 4, r, 4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c8fff8'; g.font = 'bold 74px "Segoe UI",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
    var t = new THREE.CanvasTexture(cv);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
  }

  function buildMapWorld() {
    MAPWORLD = new THREE.Group();
    var gm = new THREE.Mesh(new THREE.PlaneGeometry(372, 372), new THREE.MeshLambertMaterial({ color: 0x243034 }));
    gm.rotation.x = -Math.PI / 2; gm.position.y = -0.02; MAPWORLD.add(gm);
    var roofM = new THREE.MeshLambertMaterial({ color: 0x10181c });
    var mtex = [TEX.f0, TEX.f1, TEX.f2];
    function lb(x, z, w, d, h, idx, flat) {
      var m = (flat !== undefined) ? new THREE.MeshLambertMaterial({ color: flat })
        : blockMat(idx % 4, Math.max(w, d), h);
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m, m, roofM, roofM, m, m]);
      b.position.set(x, h / 2, z); MAPWORLD.add(b);
    }
    var i, j;
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      lb(cellX(i) + PITCH / 2, cellZ(j) + PITCH / 2, BLOCK, BLOCK, 16 + ((i * 3 + j) % 3) * 4, (i * 3 + j) % 3);
    }
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i < N - 1 && !openE[i][j]) lb(cellX(i) + PITCH / 2, cellZ(j), PITCH - ROAD, ROAD, 9 + ((i + j) % 3) * 2, (i + j) % 3);
      if (j < N - 1 && !openN[i][j + 1] && !(i === LAB.i && j + 1 === LAB.j)) {
        lb(cellX(i), cellZ(j) + PITCH / 2, ROAD, PITCH - ROAD, 9 + ((i * 2 + j) % 3) * 2, (i * 2 + j) % 3);
      }
    }
    lb(0, cellZ(LAB.j) - PITCH / 2, ROAD, PITCH - ROAD, 26, 0, 0x0b1216);
    var dm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.6), new THREE.MeshBasicMaterial({ color: 0x30e5dc }));
    dm.position.set(0, 1.9, cellZ(LAB.j) - ROAD / 2 + 0.02); MAPWORLD.add(dm);
    var labTop = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.6, 40),
      new THREE.MeshBasicMaterial({ color: 0x30e5dc, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    labTop.rotation.x = -Math.PI / 2; labTop.position.set(0, 26.35, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labTop);
    var labTag = mapLabel('ЛАБОРАТОРИЯ');
    labTag.scale.set(62, 13, 1); labTag.position.set(0, 44, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labTag);
    var labGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x30e5dc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    labGlow.scale.set(26, 26, 1); labGlow.position.set(0, 27.5, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labGlow);
    var labPin = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 12, 6),
      new THREE.MeshBasicMaterial({ color: 0x9ff4ec, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    labPin.position.set(0, 32, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labPin);
    [[-186, 0, 21, 420], [186, 0, 21, 420], [0, -186, 420, 21], [0, 186, 420, 21]].forEach(function (r) {
      lb(r[0], r[1], r[2], r[3], 20, 0, 0x060a0b);
    });
    scene.add(MAPWORLD);
    MAPWORLD.visible = false;
  }



  function mazeLamp(x, z, dir, light) {
    var poleM = new THREE.MeshLambertMaterial({ color: 0x101719 });
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.4, 6), poleM);
    pole.position.set(x, 3.2, z); WORLD.add(pole);
    var arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.07), poleM);
    arm.position.set(x + dir * 0.75, 6.35, z); WORLD.add(arm);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.22), new THREE.MeshBasicMaterial({ color: 0x9ff4ec }));
    head.position.set(x + dir * 1.45, 6.28, z); WORLD.add(head);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9ff4ec, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    sp.scale.set(3.2, 3.2, 1); sp.position.set(x + dir * 1.45, 6.28, z); WORLD.add(sp);
    if (light) {
      var pl = new THREE.PointLight(0x9ff4ec, 0.55, 18);
      pl.position.set(x + dir * 1.45, 6.0, z); WORLD.add(pl);
    }
  }

  // ——— пауки ———
  var SPIDERS = [{ i: 1, j: 1 }, { i: 5, j: 1 }, { i: 4, j: 4 }, { i: 2, j: 5 }];
  var spiderModel = null;
  function loadSpiders() {
    var loader = new THREE.GLTFLoader();
    loader.load('../assets/mon_spider3d.glb', function (gltf) {
      var src = gltf.scene;
      var bb = new THREE.Box3().setFromObject(src), sz = new THREE.Vector3();
      bb.getSize(sz);
      var k = 1.8 / Math.max(0.001, sz.y);
      for (var i = 0; i < SPIDERS.length; i++) {
        var sp = src.clone(true);
        sp.scale.setScalar(k);
        sp.position.set(cellX(SPIDERS[i].i), 0, cellZ(SPIDERS[i].j));
        sp.rotation.y = Math.random() * 6.28;
        WORLD.add(sp);
        var sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x2fd7c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }));
        sg.scale.set(3.4, 3.4, 1); sg.position.set(sp.position.x, 0.7, sp.position.z); WORLD.add(sg);
        var sl = new THREE.PointLight(0x2fd7c9, 0.5, 9); sl.position.set(sp.position.x, 0.8, sp.position.z); WORLD.add(sl);
      }
    }, undefined, function () {});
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

    if (keys.j && jumpT <= 0) jumpT = 0.9;
    if (keys.d && duckT <= 0) duckT = 0.75;
    jumpT = Math.max(0, jumpT - dt); duckT = Math.max(0, duckT - dt);
    var jumpK = jumpT > 0 ? Math.sin(Math.PI * (1 - jumpT / 0.9)) : 0;
    var duckK = duckT > 0 ? Math.sin(Math.PI * (1 - duckT / 0.75)) : 0;
    var bob = mv !== 0 ? Math.sin(tMove * 8.2) * 0.035 : 0;
    var eye = EYE + bob + jumpK * 2.1 - duckK * 1.0;
    camera.position.set(pos.x, eye, pos.z);
    camera.lookAt(pos.x + fx * 22, eye + bob * 0.3 - jumpK * 0.9, pos.z + fz * 22);

    if (DOT) {
      DOT.position.set(pos.x, 0, pos.z); DOT.rotation.y = yaw;
      var back = keys.b && !keys.f, ar = DOT.userData.arrow;
      if (ar) {
        ar.position.z = back ? 10 : -10;
        ar.rotation.set(-Math.PI / 2, 0, back ? Math.PI : 0);
      }
    }

    for (var i = 0; i < crystals.length; i++) {
      var c = crystals[i];
      if (c.got) continue;
      var dx = c.x - pos.x, dz = c.z - pos.z;
      if (dx * dx + dz * dz < 2.9 * 2.9) {
        c.got = true; collected++;
        c.mesh.visible = false; if (c.mark) c.mark.visible = false; if (c.glow) c.glow.visible = false; if (c.beam) c.beam.visible = false;
        elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length;
      }
    }
    if (!doorOpen && collected >= crystals.length) {
      var ddx = pos.x, ddz = pos.z - (cellZ(LAB.j) - ROAD / 2);
      if (ddx * ddx + ddz * ddz < 5 * 5) { doorOpen = true; elSec.textContent = 'ДВЕРЬ ОТКРЫТА'; }
      else elSec.textContent = 'К ДВЕРИ ЛАБОРАТОРИИ';
    }
  }

  // ——— отрисовка ———
  function renderView(cam, x, y, w, h) {
    if (w < 2 || h < 2) return;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
    if (cam === camera) {
      cam.aspect = w / h; cam.updateProjectionMatrix();
      scene.fog = sceneFog; renderer.setClearColor(0x3b4a52, 1);
    } else {
      cam.aspect = w / h; cam.updateProjectionMatrix();
      scene.fog = null; renderer.setClearColor(0x0c1417, 1);
    }
    renderer.render(scene, cam);
  }
  function renderPip(cam, x, y, w, h) {
    if (w < 2 || h < 2) return;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    scene.fog = null; renderer.setClearColor(0x0a1215, 1);
    renderer.render(scene, cam);
  }
  function setMode(mapOn) {
    if (WORLD) WORLD.visible = !mapOn;
    if (MAPWORLD) MAPWORLD.visible = mapOn;
    if (MARKERS) MARKERS.visible = mapOn;
    if (caps) caps.visible = !mapOn;
  }
  function render() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (SPLIT) {
      setMode(false); renderView(camera, 0, 0, w, h);
      var s = Math.round(Math.min(w, h) * 0.46);
      var px = Math.round(w - s - 14), py = Math.round(h - s - 56);
      pipCam.position.set(pos.x, 165, pos.z + 145);
      pipCam.lookAt(pos.x, 0, pos.z);
      setMode(true); renderPip(pipCam, px, py, s, s);
    } else if (VIEW === 'map') {
      setMode(true); renderView(mapCam, 0, 0, w, h);
    } else {
      setMode(false); renderView(camera, 0, 0, w, h);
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
    try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78; } catch (e) {}
    renderer.autoClear = true;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1f3237);
    sceneFog = new THREE.FogExp2(0x223a3e, 0.014);
    scene.fog = sceneFog;

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.08, 320);
    camera.position.set(pos.x, EYE, pos.z);
    scene.add(camera);
    caps = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55 * 655 / 560),
      new THREE.MeshBasicMaterial({ map: (function(){ var t = new THREE.TextureLoader().load('../assets/task07/capsule_hands.png', function(x){ try { x.encoding = THREE.sRGBEncoding; } catch(e){} }); return t; })(), transparent: true, alphaTest: 0.45, depthTest: false, depthWrite: false }));
    caps.position.set(0, -0.60, -1.0);
    caps.renderOrder = 999;
    camera.add(caps);
    mapCam = new THREE.PerspectiveCamera(42, 1, 1, 2200);
    mapCam.position.set(0, 460, 370);
    mapCam.up.set(0, 0, -1);
    mapCam.lookAt(0, 0, 0);
    pipCam = new THREE.PerspectiveCamera(44, 1, 1, 1200);
    pipCam.up.set(0, 0, -1);

    scene.add(new THREE.HemisphereLight(0xc9d2d4, 0x1c2224, 0.95));
    var key = new THREE.DirectionalLight(0xe9eff0, 0.95); key.position.set(-70, 120, 60); scene.add(key);
    var fill = new THREE.DirectionalLight(0x9fc6c9, 0.32); fill.position.set(80, 40, -90); scene.add(fill);
    var fillS = new THREE.DirectionalLight(0x7f9aa3, 0.4); fillS.position.set(10, 40, -80); scene.add(fillS);

    buildWorld();
    loadSpiders();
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
    state: function () { return { x: pos.x, z: pos.z, yaw: yaw, view: VIEW, split: SPLIT, rooms: rooms.length, collected: collected, path: bfs().length, route: bfs().map(function (p) { return [p.i, p.j]; }), crystals: crystals.map(function (c) { return [c.i, c.j]; }) }; }
  };

  loadAll(function () { try { start(); } catch (e) { note.textContent = 'Сбой: ' + e.message; if (window.console) console.error(e); } });
})();
