/* ЛАБИРИНТ — отдельный прототип задания 7. К квесту не подключён. */
(function () {
  'use strict';

  var N = 13, PITCH = 55, BLOCK = 34, ROAD = 21, HALF = BLOCK / 2;
  var CX = (N - 1) * PITCH / 2, CZ = CX;
  var RING = CX + ROAD, FIELD = 2 * CX + 2 * ROAD;
  var START = { i: 0, j: 0 }, LAB = { i: 6, j: 6 };
  var EYE = 1.72, SPEED = 9.6, BACK = 6.4, TURN = 1.6;
  var TOTAL_CRY = 6;
  var HAZARDS = [], hazMsgT = 0, hazBlock = '', viewY = 0, fellMsg = false;
  var TUNNELS = [], turnVel = 0, hintT = 0;
  var DOOR = null, WIN = false;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var canvas = document.getElementById('c');
  var note = document.getElementById('note');
  var elSec = document.getElementById('sec');
  var elMsg = document.getElementById('msg');
  var msgT = 0, caughtT = 0;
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
  var MARKERS = null, DOT = null, PATH = [];
  var RUNNER3D = null, RUNNER_MIXER = null, RUNNER_READY = false, RUNNER_ARMS = [];
  var mapZoom = 1, mapTX = 0, mapTZ = 0;
  var TRAIL_PTS = [], trailGeo = null, trailLine = null, trailArr = null, trailT = 0;
  var ROUTE_LINE = null, ROUTE_GROUP = null, routeCellKey = '';
  var seed = 20261201, FRAMES = 0;
  window.__err = []; window.addEventListener('error', function (e) { window.__err.push(String(e.message)); });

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
    var vis = {}, stack = [], cur = { i: LAB.i, j: LAB.j };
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
      if (i < N - 1 && !openE[i][j] && rnd() < 0.03) openE[i][j] = true;
      if (j < N - 1 && !openN[i][j + 1] && rnd() < 0.03) openN[i][j + 1] = true;
    }
    // лаборатория в центре: вход с юга
    openN[LAB.i][LAB.j] = false;
    openN[LAB.i][LAB.j + 1] = true;
  }
  function distMap(si, sj) {
    var d = {}, key = si + ',' + sj, q = [{ i: si, j: sj }];
    d[key] = 0;
    while (q.length) {
      var c = q.shift(), a = nbrs(c.i, c.j), ck = c.i + ',' + c.j;
      for (var k = 0; k < a.length; k++) {
        var nk = a[k].i + ',' + a[k].j;
        if (d[nk] !== undefined) continue;
        d[nk] = d[ck] + 1; q.push(a[k]);
      }
    }
    return d;
  }
  function pathToLab(si, sj) {
    var prev = {}, q = [{ i: si, j: sj }], seen = {};
    seen[si + ',' + sj] = 1;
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
    if (!seen[LAB.i + ',' + LAB.j]) return [];
    var path = [], at = { i: LAB.i, j: LAB.j };
    while (at) { path.unshift(at); if (at.i === si && at.j === sj) break; at = prev[at.i + ',' + at.j]; }
    return path;
  }
  function planLevel() {
    var i, j, dl = distMap(LAB.i, LAB.j), best = null, bestD = -1;
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i === LAB.i && j === LAB.j) continue;
      if (deg(i, j) < 2) continue;
      var dv = dl[i + ',' + j] || 0;
      if (dv > bestD) { bestD = dv; best = { i: i, j: j }; }
    }
    if (!best || bestD < 14) return null;
    var start = best, path = pathToLab(start.i, start.j);
    if (path.length < 18) return null;
    var leaves = [];
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if ((i === start.i && j === start.j) || (i === LAB.i && j === LAB.j)) continue;
      if (deg(i, j) === 1) leaves.push({ i: i, j: j });
    }
    if (leaves.length < 10) return null;
    for (var li = 0; li < leaves.length; li++) {
      var lf = leaves[li], dlf = distMap(lf.i, lf.j), m = 1e9;
      for (var pi = 0; pi < path.length; pi++) {
        var v = dlf[path[pi].i + ',' + path[pi].j];
        if (v !== undefined && v < m) m = v;
      }
      lf.dp = m;
    }
    var ds = distMap(start.i, start.j);
    function pick(n, limit, exclude, minDp) {
      var near = [], used = {};
      for (var q2 = 0; q2 < leaves.length; q2++) {
        var l2 = leaves[q2], k2 = l2.i + ',' + l2.j;
        if (l2.dp > limit || (minDp && l2.dp < minDp) || used[k2] || (exclude && exclude[k2])) continue;
        near.push(l2);
      }
      near.sort(function (u, v2) { return (ds[u.i + ',' + u.j] || 0) - (ds[v2.i + ',' + v2.j] || 0); });
      var out = [];
      for (var q3 = 0; q3 < n && near.length; q3++) {
        var idx = Math.round(q3 * (near.length - 1) / Math.max(1, n - 1));
        var cand = near[idx];
        if (out.indexOf(cand) < 0) out.push(cand);
      }
      return out;
    }
    var rooms = pick(6, 8, null, 2);
    if (rooms.length < 6) rooms = pick(6, 8, null, 1);
    if (rooms.length < 6) return null;
    var used = {}; rooms.forEach(function (r2) { used[r2.i + ',' + r2.j] = 1; });
    var spiders = pick(6, 7, used, 1);
    if (spiders.length < 5) spiders = pick(5, 7, used, 0);
    if (spiders.length < 5) return null;
    // жадный обход кристаллов от старта, затем лаборатория
    var cur = start, left = rooms.slice(), total = 0;
    while (left.length) {
      var d2 = distMap(cur.i, cur.j), bi = 0, bd = 1e9;
      for (var q4 = 0; q4 < left.length; q4++) {
        var dv2 = d2[left[q4].i + ',' + left[q4].j];
        if (dv2 !== undefined && dv2 < bd) { bd = dv2; bi = q4; }
      }
      total += bd; cur = left[bi]; left.splice(bi, 1);
    }
    total += distMap(cur.i, cur.j)[LAB.i + ',' + LAB.j];
    return { start: start, path: path, rooms: rooms, spiders: spiders, tour: total, dist: ds };
  }
  function makeMaze() {
    var best = null;
    for (var att = 0; att < 90; att++) {
      seed = 20261201 + att * 7919;
      genOnce();
      var pl = planLevel();
      if (!pl) continue;
      var score = Math.abs(pl.tour - 85);
      if (!best || score < best.score) best = { score: score, att: att, pl: pl, seed: seed };
      if (score === 0) break;
    }
    if (!best) { genOnce(); return; }
    seed = best.seed; genOnce();
    START = best.pl.start;
    PATH = best.pl.path.map(function (q5) { return { i: q5.i, j: q5.j }; });
    rooms = best.pl.rooms;
    SPIDER_ROOMS = best.pl.spiders;
    window.__plan = { tour: best.pl.tour, cells: best.pl.path.length, start: START, rooms: rooms, spiders: SPIDER_ROOMS };
  }


  // ——— тоннели: две точки маршрута уходят под землю ———
  function planTunnels() {
    TUNNELS = [];
    if (PATH.length < 22) return;
    var idxs = [Math.floor(PATH.length * 0.20), Math.floor(PATH.length * 0.55)];
    for (var n = 0; n < idxs.length; n++) {
      var k = idxs[n];
      if (k < 4 || k > PATH.length - 4) continue;
      var a = PATH[k - 1], b = PATH[k];
      if ((a.i === LAB.i && a.j === LAB.j) || (b.i === LAB.i && b.j === LAB.j)) continue;
      var dup = false;
      for (var q = 0; q < TUNNELS.length; q++) {
        var tt = TUNNELS[q];
        if ((tt.a.i === a.i && tt.a.j === a.j && tt.b.i === b.i && tt.b.j === b.j) ||
            (tt.a.i === b.i && tt.a.j === b.j && tt.b.i === a.i && tt.b.j === a.j)) dup = true;
      }
      if (dup) continue;
      TUNNELS.push(makeTunnel(a, b));
    }
    window.__tunnels = TUNNELS;
  }
  function planHazards() {
    HAZARDS = [];
    for (var ti = 0; ti < TUNNELS.length; ti++) {
      var t = TUNNELS[ti];
      HAZARDS.push({ type: 'pit', i: -1, j: -1, x: t.horiz ? t.s0 + 23 : t.cside, z: t.horiz ? t.cside : t.s0 + 23, t: t });
    }
    for (var k = 6; k < PATH.length - 5; k += 7) {
      var c = PATH[k], nearTun = false;
      for (var q = 0; q < TUNNELS.length; q++) {
        var t0 = TUNNELS[q];
        if ((c.i === t0.a.i && c.j === t0.a.j) || (c.i === t0.b.i && c.j === t0.b.j)) nearTun = true;
      }
      if (nearTun) continue;
      HAZARDS.push({ type: 'fall', i: c.i, j: c.j, x: cellX(c.i), z: cellZ(c.j), t: 0, hitDone: false });
    }
    window.__haz = HAZARDS;
  }
  function makeTunnel(a, b) {
    var horiz = a.j === b.j;
    var ax = cellX(a.i), az = cellZ(a.j), bx = cellX(b.i), bz = cellZ(b.j);
    var c0 = horiz ? Math.min(ax, bx) : Math.min(az, bz);
    var c1 = horiz ? Math.max(ax, bx) : Math.max(az, bz);
    var side = horiz ? az : ax;
    var mid = (c0 + c1) / 2;
    return { a: a, b: b, horiz: horiz, s0: c0, cside: side, mid: mid, len: c1 - c0 };
  }

  // ——— материалы ———
  function texFrom(cv) { var t = new THREE.CanvasTexture(cv); try { t.encoding = THREE.sRGBEncoding; } catch (e) {} return t; }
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
    var pal = ['#1a2226', '#1d2529', '#20292d', '#171e22'];
    TILES = [];
    for (var v = 0; v < 4; v++) {
      var cell = 96, cols = 4, rows = 4, cw = cols * cell, ch = rows * cell;
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      var g = cv.getContext('2d');
      var ev = document.createElement('canvas'); ev.width = cw; ev.height = ch;
      var ge = ev.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, cw, ch);
      g.fillStyle = pal[v]; g.fillRect(0, 0, cw, ch);
      var wallSrc = [TEX.f0, TEX.f1, TEX.f2][v % 3];
      var wallImg = wallSrc && wallSrc.image;
      if (wallImg) {
        var crops = [[8, 8, 60, 60], [70, 20, 60, 60], [40, 60, 60, 60]];
        var cr = crops[v % 3];
        g.globalAlpha = 0.36;
        try { g.drawImage(wallImg, cr[0], cr[1], cr[2], cr[3], 0, 0, cw, ch); } catch (e) {}
        g.globalAlpha = 1;
      }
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
          var anom = !brick && !part && roll > 0.94, lit = !brick && !part && !anom && roll > 0.62;
          if (anom) {
            var halo = g.createRadialGradient(wx + ww / 2, wy + wh / 2, ww * 0.2, wx + ww / 2, wy + wh / 2, ww * 1.5);
            halo.addColorStop(0, 'rgba(55,235,220,0.32)'); halo.addColorStop(1, 'rgba(55,235,220,0)');
            g.fillStyle = halo; g.fillRect(wx - ww, wy - wh, ww * 3, wh * 3);
          }
          if (r === rows - 1 && (c === 1 || c === 2) && Math.random() < 0.7) {
            var dw = cell * 0.34, dh = cell * 0.88;
            var dx0 = ox + cell * 0.33, dy0 = ch - dh;
            g.fillStyle = '#070b0d'; g.fillRect(dx0, dy0, dw, dh);
            g.strokeStyle = '#55636a'; g.lineWidth = 3; g.strokeRect(dx0, dy0, dw, dh);
            g.fillStyle = '#1b2427'; g.fillRect(dx0 - 6, dy0 - 6, dw + 12, 6);
            g.fillStyle = '#ffd9a0'; g.fillRect(dx0 + dw / 2 - 4, dy0 - 10, 8, 4);
            continue;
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
          if (Math.random() < 0.42) {
            g.fillStyle = '#161e21'; g.fillRect(wx - 5, wy + wh + 6, ww + 10, 7);
            g.fillStyle = 'rgba(6,14,16,.85)'; g.fillRect(wx - 3, wy + wh - 13, ww + 6, 17);
            g.fillStyle = '#2b3437';
            for (var bb = 0; bb <= 4; bb++) g.fillRect(wx - 1 + bb * (ww - 2) / 4, wy + wh - 13, 2, 17);
          }
          if (Math.random() < 0.12) {
            g.fillStyle = '#4a5458';
            g.fillRect(wx + ww * 0.1, wy + wh + 10, ww * 0.32, wh * 0.18);
          }
        }
      }
      var t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      try { t.encoding = THREE.sRGBEncoding; } catch (err) {}
      var e = new THREE.CanvasTexture(ev); e.anisotropy = 4; e.wrapS = e.wrapT = THREE.RepeatWrapping;
      try { e.encoding = THREE.sRGBEncoding; } catch (err) {}
      TILES.push({ map: t, em: e });
    }
    return TILES;
  }
  var BLOCK_CACHE = {};
  function blockMat(v, w, h) {
    var ck = v + '|' + Math.round(w) + '|' + Math.round(h);
    if (BLOCK_CACHE[ck]) return BLOCK_CACHE[ck];
    var mm = blockMatRaw(v, w, h);
    BLOCK_CACHE[ck] = mm;
    return mm;
  }
  function blockMatRaw(v, w, h) {
    var key = v + '_' + Math.round(w) + '_' + Math.round(h);
    if (TILEM[key]) return TILEM[key];
    var t = facadeTiles()[v % 4];
    var map = t.map.clone(); map.needsUpdate = true; map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, w / 12), Math.max(1, h / 12));
    var em = t.em.clone(); em.needsUpdate = true; em.wrapS = em.wrapT = THREE.RepeatWrapping;
    em.repeat.set(Math.max(1, w / 12), Math.max(1, h / 12));
    var m = new THREE.MeshLambertMaterial({ map: map, emissive: 0x1a8f83, emissiveMap: em, emissiveIntensity: 0.5 });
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
  function shadowTex() {
    var sz = 128, cv = document.createElement('canvas'); cv.width = cv.height = sz;
    var g = cv.getContext('2d');
    var rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,.72)'); rg.addColorStop(0.55, 'rgba(0,0,0,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, sz, sz);
    return texFrom(cv);
  }
  function glowTex() {
    var s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'), rg = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    rg.addColorStop(0, 'rgba(150,255,245,.95)'); rg.addColorStop(.35, 'rgba(48,229,220,.5)');
    rg.addColorStop(1, 'rgba(20,120,120,0)');
    g.fillStyle = rg; g.fillRect(0, 0, s, s);
    return texFrom(cv);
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
    var t = texFrom(cv); return t;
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
    return texFrom(cv);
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
    return texFrom(cv);
  }
  function spiderIcon() {
    var s = 192, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'); g.clearRect(0, 0, s, s);
    var rg = g.createRadialGradient(96, 96, 10, 96, 96, 92);
    rg.addColorStop(0, 'rgba(47,215,201,.34)'); rg.addColorStop(1, 'rgba(47,215,201,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(96, 96, 92, 0, 7); g.fill();
    g.strokeStyle = '#05080a'; g.lineWidth = 11; g.lineCap = 'round';
    for (var side = -1; side <= 1; side += 2) {
      for (var l = 0; l < 4; l++) {
        var ay = 70 + l * 18;
        g.beginPath();
        g.moveTo(96 + side * 16, ay);
        g.lineTo(96 + side * 44, ay - 18 + l * 8);
        g.lineTo(96 + side * 74, ay - 34 + l * 16);
        g.stroke();
      }
    }
    g.fillStyle = '#05080a'; g.strokeStyle = 'rgba(95,240,226,.85)'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(96, 112, 30, 42, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(96, 62, 20, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#5ff0e2';
    g.beginPath(); g.arc(86, 58, 4.5, 0, 7); g.fill();
    g.beginPath(); g.arc(106, 58, 4.5, 0, 7); g.fill();
    return texFrom(cv);
  }
  function cryTex() {
    var s = 96, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.beginPath(); g.moveTo(48, 8); g.lineTo(78, 48); g.lineTo(48, 88); g.lineTo(18, 48); g.closePath();
    g.fillStyle = '#3ce3d8'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#d8fffb'; g.stroke();
    return texFrom(cv);
  }


  function crystalSwirl() {
    var s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'); g.fillStyle = '#02080a'; g.fillRect(0, 0, s, s);
    for (var i = 0; i < 9; i++) {
      g.strokeStyle = 'rgba(' + (60 + Math.floor(Math.random() * 80)) + ',255,245,' + (0.25 + Math.random() * 0.4).toFixed(2) + ')';
      g.lineWidth = 1 + Math.random() * 4;
      g.beginPath();
      var x0 = 40 + Math.random() * 176, y0 = 20 + Math.random() * 210;
      g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + (Math.random() - 0.5) * 120, y0 + 50, x0 + (Math.random() - 0.5) * 120, y0 + 110, x0 + (Math.random() - 0.5) * 80, y0 + 160);
      g.stroke();
    }
    var rg = g.createRadialGradient(128, 128, 8, 128, 128, 120);
    rg.addColorStop(0, 'rgba(150,255,250,.95)'); rg.addColorStop(0.5, 'rgba(40,235,235,.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, s, s);
    return texFrom(cv);
  }
  var CRYSTAL_ANIM = [];
  function energyTexture() {
    var s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.fillStyle = '#08282a'; g.fillRect(0, 0, s, s);
    for (var i = 0; i < 80; i++) {
      var x = Math.random() * s, y = Math.random() * s, len = 24 + Math.random() * 110, ang = Math.random() * 6.283;
      var bright = 120 + Math.floor(Math.random() * 135);
      g.strokeStyle = 'rgba(' + bright + ',' + Math.min(255, 235 + Math.floor(Math.random() * 20)) + ',255,' + (0.10 + Math.random() * 0.45).toFixed(2) + ')';
      g.lineWidth = 1 + Math.random() * 5;
      g.beginPath(); g.moveTo(x, y);
      for (var k = 0; k < 6; k++) { ang += (Math.random() - 0.5) * 1.2; x += Math.cos(ang) * len / 6; y += Math.sin(ang) * len / 6; g.lineTo(x, y); }
      g.stroke();
    }
    var gr = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.04, s * 0.5, s * 0.5, s * 0.55);
    gr.addColorStop(0, 'rgba(240,255,253,0.95)');
    gr.addColorStop(0.45, 'rgba(90,240,235,0.35)');
    gr.addColorStop(1, 'rgba(20,120,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return texFrom(cv);
  }
  function shardGeometry(seed, len) {
    len = len || 1.25;
    var segs = 6;
    var prof = [[0.02, 0.20], [0.13, 0.50], [0.30, 0.68], [0.48, 0.72], [0.66, 0.66], [0.84, 0.48], [0.97, 0.26], [1.00, 0.16]];
    var sd = seed || 4242;
    function r2() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
    var jit = [], i, j;
    for (i = 0; i < prof.length; i++) { jit.push([]); for (j = 0; j < segs; j++) jit[i].push(0.72 + r2() * 0.55); }
    var verts = [], uvs = [], ind = [];
    for (i = 0; i < prof.length; i++) {
      var y = (prof[i][0] - 0.5) * len, rad = prof[i][1] * len * 0.31;
      for (j = 0; j < segs; j++) {
        var a = j / segs * Math.PI * 2;
        verts.push(Math.cos(a) * rad * jit[i][j], y + (r2() - 0.5) * len * 0.035, Math.sin(a) * rad * jit[i][j]);
        uvs.push(j / segs, prof[i][0]);
      }
    }
    var rings = prof.length;
    for (i = 0; i < rings - 1; i++) for (j = 0; j < segs; j++) {
      var a0 = i * segs + j, b0 = i * segs + (j + 1) % segs, a1 = (i + 1) * segs + j, b1 = (i + 1) * segs + (j + 1) % segs;
      ind.push(a0, a1, b1, a0, b1, b0);
    }
    var tipBot = verts.length / 3; verts.push(0, -len * 0.52, 0); uvs.push(0.5, 0);
    var tipTop = verts.length / 3; verts.push(0, len * 0.52, 0); uvs.push(0.5, 1);
    for (j = 0; j < segs; j++) { ind.push(tipBot, (j + 1) % segs, j); ind.push(tipTop, (rings - 1) * segs + j, (rings - 1) * segs + (j + 1) % segs); }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(ind);
    geo.computeVertexNormals();
    return geo;
  }
  var CRY_GEO = null, CRY_ENERGY = null;
  function crystalUnit(x, y, z, sc, withLight) {
    sc = sc || 1;
    if (!CRY_GEO) { CRY_GEO = shardGeometry(4242, 1.22); CRY_ENERGY = energyTexture(); }
    var g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(1.35 * sc);
    var shell = new THREE.Mesh(CRY_GEO, new THREE.MeshPhongMaterial({ color: 0x24b9b0, emissive: 0x0b4a48, shininess: 125, specular: 0xe4fffe, flatShading: true, transparent: true, opacity: 0.88 }));
    shell.renderOrder = 2; g.add(shell);
    var core = new THREE.Mesh(CRY_GEO, new THREE.MeshBasicMaterial({ map: CRY_ENERGY, color: 0x8ffcf6, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    core.scale.set(0.62, 0.92, 0.62); core.renderOrder = 1; g.add(core);
    var cr = [[0.34, 0.40, 0.20], [-0.38, -0.28, 0.24], [0.18, -0.50, -0.28], [-0.28, 0.36, -0.22]];
    for (var i = 0; i < cr.length; i++) {
      var cm = new THREE.MeshPhongMaterial({ color: 0x54dad6, emissive: 0x08322f, shininess: 90, flatShading: true });
      var ch = new THREE.Mesh(CRY_GEO, cm);
      ch.scale.setScalar(0.12 + Math.random() * 0.09);
      ch.position.set(cr[i][0], cr[i][1], cr[i][2]);
      ch.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      g.add(ch);
    }
    var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x3fe8dc, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl.scale.set(2.0, 2.0, 1); g.add(gl);
    WORLD.add(g);
    CRYSTAL_ANIM.push({ g: g, y: y, seed: Math.random() * 6.28 });
    return g;
  }
  // ——— дождь ———
  var RAIN = null;
  function buildRain() {
    var n = 700, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 56;
      pos[i * 3 + 1] = Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var mat = new THREE.PointsMaterial({ color: 0xa8dbe2, size: 0.13, transparent: true, opacity: 0.5, depthWrite: false });
    RAIN = new THREE.Points(geo, mat);
    scene.add(RAIN);
  }

  // ——— геометрия ———
  function addRect(x, z, hx, hz) { rects.push({ x: x, z: z, hx: hx, hz: hz }); }

  function tS(t, x, z) { return (t.horiz ? x : z) - t.s0; }
  function tAC(t, x, z) { return (t.horiz ? z : x) - t.cside; }
  function tGround(t, s) {
    if (s < 6 || s > 49) return 0;
    if (s < 18) return -8.5 * (s - 6) / 12;
    if (s > 37) return -8.5 * (49 - s) / 12;
    return -8.5;
  }
  function tunnelZoneAt(x, z) {
    for (var i = 0; i < TUNNELS.length; i++) {
      var t = TUNNELS[i], s = tS(t, x, z), ac = tAC(t, x, z);
      if (s >= 5.5 && s <= 49.5 && Math.abs(ac) < 2.75) return { t: t, s: s, ac: ac, y: tGround(t, s) };
    }
    return null;
  }
  function tunnelHoleTexture() {
    var S = FIELD + 60, sz = 1024, cv = document.createElement('canvas'); cv.width = cv.height = sz;
    var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sz, sz); g.fillStyle = '#000';
    function rect(wx, wz, ww, wd) {
      var uc = (wx + S / 2) / S, vc = 0.5 - wz / S;
      g.fillRect((uc - ww / (2 * S)) * sz, (1 - vc - wd / (2 * S)) * sz, ww / S * sz, wd / S * sz);
    }
    for (var i = 0; i < TUNNELS.length; i++) {
      var t = TUNNELS[i];
      [12, 43].forEach(function (sCenter) {
        if (t.horiz) rect(t.s0 + sCenter, t.cside, 13.4, 6.4);
        else rect(t.cside, t.s0 + sCenter, 6.4, 13.4);
      });
    }
    for (var hh = 0; hh < HAZARDS.length; hh++) {
      if (HAZARDS[hh].type === 'pit') rect(HAZARDS[hh].x, HAZARDS[hh].z, 13.6, 13.6);
    }
    var tx = texFrom(cv); tx.needsUpdate = true; return tx;
  }
  function buildTunnels() {
    if (!TEX.wall) return;
    var brickBase = TEX.wall;
    var concBase = TEX.concrete;
    var copeMat = new THREE.MeshLambertMaterial({ color: 0x2a3438, emissive: new THREE.Color(0x0e1416) });
    var railMat = new THREE.MeshPhongMaterial({ color: 0x7d8a8f, specular: 0xcfeeee, shininess: 80, emissive: new THREE.Color(0x0e1316) });
    var treadMat = new THREE.MeshPhongMaterial({ color: 0x1f2b30, specular: 0x2c5a60, shininess: 45 });
    var noseMat = new THREE.MeshLambertMaterial({ color: 0x44555b });
    var riserMat = new THREE.MeshLambertMaterial({ color: 0x1d272b });
    var pipeMat = new THREE.MeshLambertMaterial({ color: 0x11171a });
    var pipeMat2 = new THREE.MeshLambertMaterial({ color: 0x0f1416 });
    var pilMat = new THREE.MeshLambertMaterial({ color: 0x141a1d });
    var darkM = new THREE.MeshLambertMaterial({ color: 0x070b0d });
    function brickMat(lm, hm) {
      var t2 = brickBase.clone(); t2.needsUpdate = true; t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
      t2.repeat.set(Math.max(1, lm / 2.4), Math.max(1, hm / 2.4));
      return new THREE.MeshLambertMaterial({ map: t2, color: 0x7d8a8f });
    }
    function concMat(lm, hm) {
      var t2 = concBase ? concBase.clone() : null;
      if (t2) { t2.needsUpdate = true; t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(Math.max(1, lm / 4), Math.max(1, hm / 4)); }
      return new THREE.MeshPhongMaterial({ map: t2, color: 0x3f484c, shininess: 90, specular: 0x5b8589 });
    }
    for (var ti = 0; ti < TUNNELS.length; ti++) {
      var t = TUNNELS[ti], hz = t.horiz;
      function P(s, ac, y) { return { x: hz ? t.s0 + s : t.cside + ac, y: y, z: hz ? t.cside + ac : t.s0 + s }; }
      function box(w, h, d, s, ac, y, m) {
        var p = P(s, ac, y);
        var o = new THREE.Mesh(new THREE.BoxGeometry(hz ? w : d, h, hz ? d : w), m);
        o.position.set(p.x, p.y, p.z); WORLD.add(o); return o;
      }
      // стены спуска и подъёма (кирпич + гранитная кромка)
      [6, 37].forEach(function (s0z) {
        var L = 12;
        [-1, 1].forEach(function (sd) {
          box(L + 0.6, 9.6, 0.5, s0z + L / 2, sd * 3.05, -3.8, brickMat(L, 9.6));
          var p = P(s0z + L / 2, sd * 3.05, 0.72);
          var cp = new THREE.Mesh(new THREE.BoxGeometry(hz ? L + 0.9 : 0.8, 0.14, hz ? 0.8 : L + 0.9), copeMat);
          cp.position.set(p.x, p.y, p.z); WORLD.add(cp);
        });
        // ступени
        var STEPS = 30, RISE = 8.5 / STEPS, TREAD = L / STEPS;
        for (var i = 0; i < STEPS; i++) {
          var ss = s0z + i * TREAD + TREAD / 2;
          var top = -RISE * (i + 1) * (s0z === 6 ? 1 : -1);
          if (s0z === 37) top = -8.5 + RISE * (i + 1);
          var tr = box(TREAD * 1.02, 0.3, 5.2, ss, 0, top - 0.15, treadMat);
          var rs = box(0.06, RISE + 0.1, 5.2, ss - (s0z === 6 ? TREAD : -TREAD) * 0.5, 0, top + RISE / 2, riserMat);
          var ns = box(0.12, 0.05, 5.2, ss + (s0z === 6 ? TREAD : -TREAD) * 0.5, 0, top + 0.03, noseMat);
        }
      });
      // портальные перемычки
      [18, 37].forEach(function (sEdge) {
        box(0.6, 3.4, 6.8, sEdge, 0, -3.9, brickMat(0.6, 3.4));
      });
      // коридор: пол, стены, потолок
      var CL = 19, CS = 27.5;
      box(CL, 0.35, 5.0, CS, 0, -8.35, concMat(CL, 5));
      box(CL, 3.2, 0.4, CS, -2.4, -6.9, brickMat(CL, 3.2));
      box(CL, 3.2, 0.4, CS, 2.4, -6.9, brickMat(CL, 3.2));
      box(3, 0.35, 5.4, 19.5, 0, -5.15, concMat(3, 5.4));
      box(12, 0.35, 5.4, 31, 0, -5.15, concMat(12, 5.4));
      // пилястры
      for (var pz = 19; pz < 36; pz += 3) {
        [-1, 1].forEach(function (sd) { box(0.35, 3.2, 0.4, pz, sd * 2.25, -6.9, pilMat); });
      }
      // трубы вдоль стен
      [-1, 1].forEach(function (sd) {
        [0.55, 2.35, 2.62].forEach(function (py, k) {
          var p = P(CS, sd * 2.28, -8.5 + py);
          var pm = new THREE.Mesh(new THREE.CylinderGeometry(k === 0 ? 0.17 : 0.08, k === 0 ? 0.17 : 0.08, CL - 1, 10), k === 0 ? pipeMat : pipeMat2);
          pm.rotation.x = hz ? 0 : Math.PI / 2; pm.rotation.z = hz ? Math.PI / 2 : 0;
          pm.position.set(p.x, p.y, p.z); WORLD.add(pm);
        });
      });
      // лампы на стенах спуска и подъёма
      [8, 12, 16, 39, 43, 47].forEach(function (ls) {
        var yl = tGround(t, ls) + 2.2;
        [-1, 1].forEach(function (sd) {
          var pl2 = P(ls, sd * 2.72, yl);
          var lbx = new THREE.Mesh(new THREE.BoxGeometry(hz ? 0.34 : 0.07, 0.16, hz ? 0.07 : 0.34), new THREE.MeshBasicMaterial({ color: 0x8fe8e0 }));
          lbx.position.set(pl2.x, pl2.y, pl2.z); WORLD.add(lbx);
        });
      });
      var tunLight = new THREE.PointLight(0x9ff4ec, 0.55, 18);
      var tlp = P(27.5, 0, -7.0); tunLight.position.set(tlp.x, tlp.y, tlp.z); WORLD.add(tunLight);
      var tlTop = new THREE.PointLight(0xcfe9e6, 0.6, 16);
      var tlt = P(10, 0, 1.0); tlTop.position.set(tlt.x, tlt.y, tlt.z); WORLD.add(tlTop);
      // лампы и свечение
      for (var lp = 20; lp < 36; lp += 5) {
        var pb = P(lp, 0, -5.28);
        var lb2 = new THREE.Mesh(new THREE.BoxGeometry(hz ? 0.24 : 0.75, 0.1, hz ? 0.75 : 0.24), new THREE.MeshBasicMaterial({ color: 0xcffbf5 }));
        lb2.position.set(pb.x, pb.y, pb.z); WORLD.add(lb2);
        var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x8ff2ea, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
        gl.scale.set(4.2, 4.2, 1); gl.position.set(pb.x, pb.y - 0.1, pb.z); WORLD.add(gl);
      }
      // лужи и обломки
      for (var pu = 0; pu < 8; pu++) {
        var pw = 1.2 + rnd() * 1.6, pd = 1.0 + rnd() * 1.8;
        var pp = P(20 + rnd() * 15, (rnd() - 0.5) * 3.6, -8.48);
        var pud = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), new THREE.MeshBasicMaterial({ color: 0x8fe6e2, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
        pud.rotation.x = -Math.PI / 2; pud.position.set(pp.x, pp.y, pp.z); WORLD.add(pud);
      }
      for (var d2 = 0; d2 < 14; d2++) {
        var bs = 0.25 + rnd() * 0.5;
        var pp2 = P(20 + rnd() * 15, (rnd() < 0.5 ? -1 : 1) * (1.6 + rnd() * 0.4), -8.5 + bs * 0.35);
        var ch = new THREE.Mesh(new THREE.BoxGeometry(bs, bs * 0.7, bs), new THREE.MeshLambertMaterial({ color: 0x6a757a }));
        ch.position.set(pp2.x, pp2.y, pp2.z); ch.rotation.set(rnd(), rnd() * 3, rnd()); WORLD.add(ch);
      }
      // завал на поверхности
      var bm = P(27.5, 0, 0);
      for (var r2 = 0; r2 < 9; r2++) {
        var rw = 1.4 + rnd() * 3.6, rh = 0.6 + rnd() * 2.8, rd = 1.4 + rnd() * 2.6;
        var off = P(27.5 + (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 18, rh / 2 - 0.1);
        var rk = new THREE.Mesh(new THREE.BoxGeometry(hz ? rw : rd, rh, hz ? rd : rw), r2 % 3 ? brickMat(rw, rh) : concMat(rw, rh));
        rk.position.set(off.x, off.y, off.z); rk.rotation.set((rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6); WORLD.add(rk);
      }
      addRect(bm.x, bm.z, hz ? 1.6 : ROAD / 2, hz ? ROAD / 2 : 1.6);
      // кристаллы в тоннеле
      [23.5, 31.5].forEach(function (cs) {
        var cp2 = P(cs, 0, -8.5);
        var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0x161d20 }));
        ped.position.set(cp2.x, -8.25, cp2.z); WORLD.add(ped);
        var cg = crystalUnit(cp2.x, -7.3, cp2.z, 0.85, false);
        crystals.push({ x: cp2.x, z: cp2.z, mesh: cg, got: false, tunnel: ti });
      });
    }
  }

  function buildHazards() {
    var conc = new THREE.MeshLambertMaterial({ color: 0x2b3337 });
    var conc2 = new THREE.MeshLambertMaterial({ color: 0x161d20 });
    var warnM = new THREE.MeshBasicMaterial({ color: 0xd8c08a, transparent: true, opacity: 0.8, depthWrite: false });
    HAZARDS.forEach(function (h) {
      if (h.type === 'pit') {
        [[0, 2.9], [0, -2.9], [2.9, 0], [-2.9, 0]].forEach(function (e) {
          var rim = new THREE.Mesh(new THREE.BoxGeometry(e[0] ? 0.4 : 6.2, 0.35, e[1] ? 0.4 : 6.2), conc2);
          rim.position.set(h.x + e[0], 0.18, h.z + e[1]); WORLD.add(rim);
        });
        for (var d = 0; d < 4; d++) {
          var bs = 0.5 + rnd() * 0.8;
          var ch = new THREE.Mesh(new THREE.BoxGeometry(bs, bs * 0.7, bs), d % 2 ? conc : conc2);
          ch.position.set(h.x + (rnd() < 0.5 ? -3.4 : 3.4), bs * 0.35, h.z + (rnd() - 0.5) * 5);
          ch.rotation.set(rnd(), rnd() * 3, rnd()); WORLD.add(ch);
        }
      } else {
        // падающие обломки: блок сверху и метка-предупреждение на земле
        var g = new THREE.Group();
        var slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 3.0), conc);
        g.add(slab);
        var slab2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1.8), conc2);
        slab2.position.set(0.4, 0.9, 0.2); slab2.rotation.y = 0.5; g.add(slab2);
        for (var rb = 0; rb < 3; rb++) {
          var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 4), new THREE.MeshLambertMaterial({ color: 0x11171a }));
          rod.position.set((rnd() - 0.5) * 2, 0.9, (rnd() - 0.5) * 2);
          rod.rotation.set((rnd() - 0.5) * 1.2, rnd() * 3, (rnd() - 0.5) * 1.2); g.add(rod);
        }
        g.position.set(h.x, 16, h.z); WORLD.add(g); h.mesh = g;
        var ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.4, 28), warnM.clone());
        ring.rotation.x = -Math.PI / 2; ring.position.set(h.x, 0.12, h.z); ring.visible = false; WORLD.add(ring); h.warn = ring;
        var shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.5, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; shadow.position.set(h.x, 0.1, h.z); WORLD.add(shadow); h.shadow = shadow;
      }
    });
  }
  function buildWorld() {
    var i, j, m;
    WORLD = new THREE.Group(); scene.add(WORLD);
    // земля
    var groundTex = TEX.road.clone(); groundTex.needsUpdate = true;
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(30, 30);
    var groundMat = new THREE.MeshPhongMaterial({ map: groundTex, color: 0x1c2529, shininess: 22, specular: 0x2a3d40, transparent: true, alphaTest: 0.5 });
    if (TUNNELS.length) { groundMat.alphaMap = tunnelHoleTexture(); groundMat.needsUpdate = true; }
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(FIELD + 60, FIELD + 60), groundMat);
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

    // кварталы (кроме тех, где двор)
    var YARD_AT = {};
    YARDS.forEach(function (y3) { YARD_AT[y3.bi + ',' + y3.bj] = y3; });
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      if (YARD_AT[i + ',' + j]) continue;
      var bx = cellX(i) + PITCH / 2, bz = cellZ(j) + PITCH / 2;
      var h = heights[Math.floor(rnd() * heights.length)];
      var fm = blockMat((i * 3 + j) % 4, BLOCK, h);
      var box = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, h, BLOCK), fm);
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
        var bx2 = new THREE.Mesh(new THREE.BoxGeometry(PITCH - ROAD, hh, ROAD), mm);
        bx2.position.set(cx, hh / 2, cz); WORLD.add(bx2);
        addRect(cx, cz, (PITCH - ROAD) / 2, ROAD / 2);
      }
      if (j < N - 1 && !openN[i][j + 1]) {
        if (i === LAB.i && j + 1 === LAB.j) continue;   // здесь стоит лаборатория, не обычная перемычка
        var cx2 = cellX(i), cz2 = cellZ(j) + PITCH / 2;
        var hh2 = heights[Math.floor(rnd() * heights.length)];
        var mL = blockMat((i * 2 + j) % 4, PITCH - ROAD, hh2);
        var mS = blockMat((i * 2 + j) % 4, ROAD, hh2);
        var bz2 = new THREE.Mesh(new THREE.BoxGeometry(ROAD, hh2, PITCH - ROAD), mL);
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
    // дверь лаборатории из квеста: железная, с надписью, заклёпками и кодовым замком
    var doorGroup = new THREE.Group(); doorGroup.position.set(0, 0, doorZ + 0.05);
    var dc = document.createElement('canvas'); dc.width = 512; dc.height = 456;
    (function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2d3538'); gr.addColorStop(0.5, '#222a2d'); gr.addColorStop(1, '#1a2124');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) { var v = Math.round(20 + Math.random() * 38); c.fillStyle = 'rgba(' + v + ',' + (v + 5) + ',' + (v + 7) + ',' + (0.15 + Math.random() * 0.3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 1 + Math.random() * 2); }
      c.strokeStyle = '#0d1315'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
      c.beginPath(); c.moveTo(w / 2, 5); c.lineTo(w / 2, h - 5); c.stroke();
      c.strokeStyle = 'rgba(95,110,115,0.55)'; c.lineWidth = 2;
      c.strokeRect(24, 24, w / 2 - 38, h - 48); c.strokeRect(w / 2 + 14, 24, w / 2 - 38, h - 48);
      c.fillStyle = '#394448';
      for (var rx = 0; rx < 2; rx++) for (var ry = 0; ry < 7; ry++) { c.beginPath(); c.arc(14 + rx * (w - 28), 30 + ry * 60, 4, 0, 6.3); c.fill(); }
      c.fillStyle = 'rgba(205,218,221,0.95)'; c.font = 'bold 58px Arial'; c.textAlign = 'center'; c.fillText('ЛАБОРАТОРИЯ', w / 2, 108);
      c.save(); c.beginPath(); c.rect(60, 126, w - 120, 22); c.clip(); c.fillStyle = 'rgba(205,218,221,0.9)';
      for (var sx2 = 30; sx2 < w + 40; sx2 += 40) { c.beginPath(); c.moveTo(sx2, 148); c.lineTo(sx2 + 20, 148); c.lineTo(sx2 + 40, 126); c.lineTo(sx2 + 20, 126); c.closePath(); c.fill(); }
      c.restore();
      c.fillStyle = '#10171a'; c.fillRect(48, h - 150, 104, 84);
      c.strokeStyle = '#2b3539'; c.lineWidth = 3;
      for (var vy = h - 144; vy < h - 70; vy += 11) { c.beginPath(); c.moveTo(52, vy); c.lineTo(148, vy); c.stroke(); }
      c.fillStyle = '#4a565b'; c.fillRect(w - 92, h / 2 - 6, 30, 10); c.fillRect(w / 2 - 10, h / 2 - 30, 6, 60);
    })(dc.getContext('2d'), 512, 456);
    var doorTexQ = texFrom(dc);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.75),
      new THREE.MeshLambertMaterial({ map: doorTexQ, color: 0x5f6b6f, emissive: new THREE.Color(0x020303) }));
    door.position.set(0, 1.42, 0); doorGroup.add(door);
    var frMat = new THREE.MeshLambertMaterial({ color: 0x11181a });
    [-1, 1].forEach(function (sd) {
      var f = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 0.3), frMat); f.position.set(sd * 1.75, 1.5, 0.12); doorGroup.add(f);
    });
    var ft = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.2, 0.3), frMat); ft.position.set(0, 3.0, 0.12); doorGroup.add(ft);
    var kp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.07), new THREE.MeshLambertMaterial({ color: 0x151c1f }));
    kp.position.set(2.05, 1.25, 0.06); doorGroup.add(kp);
    var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.09), new THREE.MeshBasicMaterial({ color: 0x30e5dc }));
    scr.position.set(2.05, 1.37, 0.1); doorGroup.add(scr);
    WORLD.add(doorGroup); DOOR = doorGroup;
    var lamp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x8ff8ee }));
    lamp.position.set(0, 3.25, 0.2); doorGroup.add(lamp);
    var dg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x7df0e6, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    dg.scale.set(3.6, 2.0, 1); dg.position.set(0, 3.2, 0.4); doorGroup.add(dg);
    var doorLight = new THREE.PointLight(0x9ff4ec, 0.9, 22);
    doorLight.position.set(0, 4.2, doorZ + 2.4); WORLD.add(doorLight);

    // внешний контур
    var ringMat = blockMat(0, 420, 30);
    var ringY = 15;
    [[-RING, 0, 21, 2 * RING + 48], [RING, 0, 21, 2 * RING + 48], [0, -RING, 2 * RING + 48, 21], [0, RING, 2 * RING + 48, 21]].forEach(function (r) {
      var rb = new THREE.Mesh(new THREE.BoxGeometry(r[2], 30, r[3]), [ringMat, ringMat, roofMat, roofMat, ringMat, ringMat]);
      rb.position.set(r[0], ringY, r[1]); WORLD.add(rb);
      addRect(r[0], r[1], r[2] / 2, r[3] / 2);
    });

    // комнаты-тупики: постамент и кристалл
    var stone = new THREE.MeshLambertMaterial({ color: 0x05080a });
    var stoneTop = new THREE.MeshLambertMaterial({ color: 0x0c1113 });
    var glow = glowTex();
    var archM = new THREE.MeshLambertMaterial({ color: 0x1b2225 });
    var rockM = new THREE.MeshLambertMaterial({ color: 0x222b2f });
    var darkM = new THREE.MeshLambertMaterial({ color: 0x0a0f11 });
    var MATBENCH = new THREE.MeshLambertMaterial({ color: 0x2a2118 });
    var warmM = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    function yardBench(bx, bz, ry) {
      var g = new THREE.Group();
      for (var i2 = 0; i2 < 3; i2++) {
        var sl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.12), MATBENCH);
        sl.position.set(0, 0.5, -0.14 + i2 * 0.14); g.add(sl);
      }
      for (var b2 = 0; b2 < 2; b2++) {
        var bk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.05), MATBENCH);
        bk.position.set(0, 0.68 + b2 * 0.16, -0.2); g.add(bk);
      }
      [-0.85, 0.85].forEach(function (dx) {
        var lg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.4), darkM);
        lg.position.set(dx, 0.25, 0); g.add(lg);
      });
      g.position.set(bx, 0, bz); g.rotation.y = ry; WORLD.add(g);
    }
    function yardTree(tx, tz) {
      var planter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 2.4), MATBENCH);
      planter.position.set(tx, 0.35, tz); WORLD.add(planter);
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 3.4, 6), darkM);
      trunk.position.set(tx, 2.2, tz); WORLD.add(trunk);
      for (var br = 0; br < 4; br++) {
        var brn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 1.9, 5), darkM);
        brn.position.set(tx + Math.cos(br * 1.7) * 0.5, 3.4 + br * 0.25, tz + Math.sin(br * 1.7) * 0.5);
        brn.rotation.set(0.7 + br * 0.1, br * 1.2, 0.5); WORLD.add(brn);
      }
    }
    function buildCourt(x, z, od) {
      var at = TEX.road.clone(); at.needsUpdate = true; at.wrapS = at.wrapT = THREE.RepeatWrapping; at.repeat.set(4, 4);
      var court = new THREE.Mesh(new THREE.PlaneGeometry(17, 17),
        new THREE.MeshPhongMaterial({ map: at, color: 0x373f43, shininess: 30, specular: 0x40595d }));
      court.rotation.x = -Math.PI / 2; court.position.set(x, 0.13, z); WORLD.add(court);
      var ag = new THREE.Group(); ag.position.set(x + od.dx * 8.4, 0, z + od.dz * 8.4);
      if (od.dx) ag.rotation.y = Math.PI / 2;
      [-4.6, 4.6].forEach(function (px) {
        var pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.2, 1.4), archM);
        pier.position.set(px, 2.6, 0); ag.add(pier);
      });
      var arcTop = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.72, 8, 22, Math.PI), archM);
      arcTop.position.set(0, 5.2, 0); ag.add(arcTop);
      WORLD.add(ag);
      var px2 = -od.dz, pz2 = od.dx;
      yardBench(x + px2 * 5.4, z + pz2 * 5.4, Math.atan2(-px2, -pz2));
      yardBench(x - px2 * 5.4, z - pz2 * 5.4, Math.atan2(px2, pz2));
      for (var rk = 0; rk < 2; rk++) {
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + rnd() * 0.45, 0), rockM);
        var sideK = rk % 2 ? 1 : -1;
        rock.position.set(x + px2 * (6 + rnd() * 1.5) * sideK, 0.4, z + pz2 * (6 + rnd() * 1.5) * sideK);
        rock.rotation.set(rnd(), rnd(), rnd()); WORLD.add(rock);
      }
      yardTree(x - px2 * 5.4, z - pz2 * 5.4 + 0.5);
      var yardLampX = x + px2 * 6.4, yardLampZ = z + pz2 * 6.4;
      var pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.6, 6), darkM);
      pole2.position.set(yardLampX, 2.8, yardLampZ); WORLD.add(pole2);
      var head2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), warmM);
      head2.position.set(yardLampX, 5.55, yardLampZ); WORLD.add(head2);
    }
    // двор в квартале: стены, ворота с аркой, плиты, постамент
    var yardWallM = null;
    function buildYard(y4) {
      var S = BLOCK, half = S / 2, x = y4.x, z = y4.z, sd = y4.sd;
      var px2 = -sd.z, pz2 = sd.x, alongX = sd.x !== 0;
      if (!yardWallM) yardWallM = blockMat(1, S, 14);
      function box(wAlong, wAcross, h, cx, cz, mat) {
        var g2 = new THREE.Mesh(new THREE.BoxGeometry(alongX ? wAlong : wAcross, h, alongX ? wAcross : wAlong), mat);
        g2.position.set(cx, h / 2, cz); WORLD.add(g2); return g2;
      }
      // пол двора — мокрые плиты
      var stx = stoneTex(); stx.repeat.set(5, 5);
      var fl = new THREE.Mesh(new THREE.PlaneGeometry(S - 1.6, S - 1.6),
        new THREE.MeshPhongMaterial({ map: stx, color: 0x3e4a4e, shininess: 34, specular: 0x4a666a }));
      fl.rotation.x = -Math.PI / 2; fl.position.set(x, 0.14, z); WORLD.add(fl);
      var t = 1.4, L = S - 0.4;
      // задняя стена
      var back = box(t, L, 14, x - sd.x * (half - t / 2), z - sd.z * (half - t / 2), yardWallM);
      addRect(back.position.x, back.position.z, (alongX ? t : L) / 2, (alongX ? L : t) / 2);
      // боковые стены
      [-1, 1].forEach(function (s2) {
        var sw = box(L, t, 14, x + px2 * s2 * (half - t / 2), z + pz2 * s2 * (half - t / 2), yardWallM);
        addRect(sw.position.x, sw.position.z, (alongX ? L : t) / 2, (alongX ? t : L) / 2);
      });
      // передняя стена с воротами: два участка и проём посередине
      var gate = 6.4, seg = (L - gate) / 2;
      [-1, 1].forEach(function (s2) {
        var off = s2 * (gate / 2 + seg / 2);
        var fw = box(t, seg, 14, x + sd.x * (half - t / 2) + px2 * off, z + sd.z * (half - t / 2) + pz2 * off, yardWallM);
        addRect(fw.position.x, fw.position.z, (alongX ? t : seg) / 2, (alongX ? seg : t) / 2);
      });
      // арка над воротами
      var ag = new THREE.Group();
      ag.position.set(x + sd.x * (half - 0.7), 0, z + sd.z * (half - 0.7));
      ag.rotation.y = Math.atan2(px2, pz2);
      [-3.2, 3.2].forEach(function (ax) {
        var pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.4, 1.6), archM);
        pier.position.set(ax, 2.7, 0); ag.add(pier);
      });
      var arcTop = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.75, 8, 20, Math.PI), archM);
      arcTop.position.set(0, 5.4, 0); ag.add(arcTop);
      WORLD.add(ag);
      // фонарь и лавка во дворе
      var lp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 6), new THREE.MeshLambertMaterial({ color: 0x10171a }));
      lp.position.set(x + px2 * 11.5, 2.7, z + pz2 * 11.5); WORLD.add(lp);
      var lh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      lh.position.set(x + px2 * 11.5, 5.35, z + pz2 * 11.5); WORLD.add(lh);
      yardBench(x - px2 * 10.5, z - pz2 * 10.5, Math.atan2(px2, pz2));
      if (y4.kind !== 'crystal') return;
      var ped = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.8, 0.72, 8), stone);
      ped.position.set(x, 0.36, z); WORLD.add(ped);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 3.1), stoneTop);
      cap.position.set(x, 0.79, z); WORLD.add(cap);
      addRect(x, z, 1.2, 1.7);
      var bigCry = crystalUnit(x, 1.62, z, 1.0, false);
      var extras = [];
      for (var ci = 0; ci < 2; ci++) {
        extras.push(crystalUnit(x + px2 * (ci ? -1.35 : 1.35), 1.42, z + pz2 * (ci ? -1.35 : 1.35), 0.62, false));
      }
      crystals.push({ x: x, z: z, mesh: bigCry, extras: extras, got: false, yard: y4 });
    }
    for (var yi = 0; yi < YARDS.length; yi++) buildYard(YARDS[yi]);
    buildTunnels();
    buildHazards();

    // маркеры карты
    MARKERS = new THREE.Group(); scene.add(MARKERS);
    DOT = new THREE.Group();
    var dring = new THREE.Mesh(new THREE.RingGeometry(5.5, 6.6, 36),
      new THREE.MeshBasicMaterial({ color: 0x2fd7c9, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    dring.rotation.x = -Math.PI / 2; dring.position.y = 0.2; DOT.add(dring);
    var darrow = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 9),
      new THREE.MeshBasicMaterial({ map: arrowTex(), transparent: true, depthTest: false, depthWrite: false }));
    darrow.rotation.set(-Math.PI / 2, 0, 0); darrow.position.set(0, 0.34, -9); darrow.renderOrder = 22; DOT.add(darrow);
    DOT.userData.arrow = darrow;
    var nose = new THREE.Mesh(new THREE.ConeGeometry(3.2, 12, 4),
      new THREE.MeshBasicMaterial({ color: 0x3df0e2, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
    nose.rotation.set(-Math.PI / 2, 0, 0);
    nose.position.set(0, 1.2, -14);
    nose.renderOrder = 31;
    DOT.add(nose);
    DOT.userData.nose = nose;

    DOT.position.set(pos.x, 0, pos.z); MARKERS.add(DOT);

    // 3D-фигурка бегуна (вид сверху на карте)
    (function () {
      var rl = new THREE.GLTFLoader();
      rl.load('../assets/task07/runner_running.glb', function (gltf) {
        var model = gltf.scene;
        model.updateMatrixWorld(true);
        var bb = new THREE.Box3().setFromObject(model), sz = new THREE.Vector3();
        bb.getSize(sz);
        var k = 19.0 / Math.max(0.001, sz.y * 20);
        k = Math.max(0.05, Math.min(700, k));
        model.scale.setScalar(k);
        model.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k);
        model.rotation.y = Math.PI;
        model.traverse(function (o) {
          if (!o.isMesh) return;
          o.frustumCulled = false;
          var mm = o.material;
          if (Array.isArray(mm)) { for (var mi = 0; mi < mm.length; mi++) { mm[mi].depthTest = false; mm[mi].depthWrite = false; } }
          else if (mm) { mm.depthTest = false; mm.depthWrite = false; }
          o.renderOrder = 23;
        });
        DOT.add(model);
        RUNNER3D = model; RUNNER_READY = true;
        ['LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand'].forEach(function (nm) {
          var bn = model.getObjectByName(nm);
          if (bn) RUNNER_ARMS.push({ b: bn, q: bn.quaternion.clone() });
        });
        if (gltf.animations && gltf.animations.length) {
          var clip0 = gltf.animations[0];
          var tracks = clip0.tracks.filter(function (tr) { return !/\.position$/i.test(tr.name); });
          try {
            RUNNER_MIXER = new THREE.AnimationMixer(model);
            RUNNER_MIXER.clipAction(new THREE.AnimationClip('run', clip0.duration, tracks)).play();
            window.__runnerAnim = tracks.length + '/' + clip0.tracks.length;
          } catch (err) { RUNNER_MIXER = null; }
        }
        window.__runnerInfo = { sz: [sz.x, sz.y, sz.z], k: k };
        window.__runner3d = 'ok';
      }, undefined, function () { window.__runner3d = 'err'; });
    })();

    // след бегуна
    trailArr = new Float32Array(240 * 3);
    trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailArr, 3));
    trailGeo.setDrawRange(0, 0);
    trailLine = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0x3fe8da, transparent: true, opacity: 0.55 }));
    trailLine.frustumCulled = false; MARKERS.add(trailLine);

for (var ss = 0; ss < SPIDERS.length; ss++) {
      var sx2 = SPIDERS[ss].x !== undefined ? SPIDERS[ss].x : cellX(SPIDERS[ss].i);
      var sz3 = SPIDERS[ss].z !== undefined ? SPIDERS[ss].z : cellZ(SPIDERS[ss].j);
      var smesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 36),
        new THREE.MeshBasicMaterial({ map: spiderIcon(), transparent: true, depthTest: true, depthWrite: false }));
      smesh.rotation.x = -Math.PI / 2; smesh.position.set(sx2, 1.2, sz3);
      smesh.renderOrder = 25; MARKERS.add(smesh);
      var sglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x2fd7c9, transparent: true, depthTest: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }));
      sglow.scale.set(16, 16, 1); sglow.position.set(sx2, 3.5, sz3); sglow.renderOrder = 24; MARKERS.add(sglow);
    }
    for (var c2 = 0; c2 < crystals.length; c2++) {
      var cb = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 22, 6),
        new THREE.MeshBasicMaterial({ color: 0x30e5dc, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
      cb.position.set(crystals[c2].x, 11, crystals[c2].z); MARKERS.add(cb);
      var s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: cryTex(), color: 0x30e5dc, transparent: true, depthTest: true, depthWrite: false }));
      s2.scale.set(15, 15, 1); s2.position.set(crystals[c2].x, 22, crystals[c2].z); s2.renderOrder = 21;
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
    var w = 512, h = 128, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(6,16,19,0.74)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(48,229,220,0.62)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#d6f4f2'; g.font = 'bold 74px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
    var t = new THREE.CanvasTexture(cv);
    try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    sp.renderOrder = 30;
    return sp;
  }

  function buildMapWorld() {
    MAPWORLD = new THREE.Group();
    var gm = new THREE.Mesh(new THREE.PlaneGeometry(FIELD, FIELD), new THREE.MeshLambertMaterial({ color: 0x243034 }));
    gm.rotation.x = -Math.PI / 2; gm.position.y = -0.02; MAPWORLD.add(gm);
    var roofM = new THREE.MeshLambertMaterial({ color: 0x0c1215 });
    var mtex = [TEX.f0, TEX.f1, TEX.f2];
    function lb(x, z, w, d, h, idx, flat) {
      var m = (flat !== undefined) ? new THREE.MeshLambertMaterial({ color: flat })
        : blockMat(idx % 4, Math.max(w, d), h);
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m, m, roofM, roofM, m, m]);
      b.position.set(x, h / 2, z); MAPWORLD.add(b);
    }
    var i, j;
    var MTY = {};
    YARDS.forEach(function (y5) { MTY[y5.bi + ',' + y5.bj] = 1; });
    for (i = 0; i < N - 1; i++) for (j = 0; j < N - 1; j++) {
      if (MTY[i + ',' + j]) continue;
      lb(cellX(i) + PITCH / 2, cellZ(j) + PITCH / 2, BLOCK, BLOCK, 16 + ((i * 3 + j) % 3) * 4, (i * 3 + j) % 3);
    }
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      if (i < N - 1 && !openE[i][j]) lb(cellX(i) + PITCH / 2, cellZ(j), PITCH - ROAD, ROAD, 9 + ((i + j) % 3) * 2, (i + j) % 3);
      if (j < N - 1 && !openN[i][j + 1] && !(i === LAB.i && j + 1 === LAB.j)) {
        lb(cellX(i), cellZ(j) + PITCH / 2, ROAD, PITCH - ROAD, 9 + ((i * 2 + j) % 3) * 2, (i * 2 + j) % 3);
      }
    }
    lb(0, cellZ(LAB.j) - PITCH / 2, ROAD, PITCH - ROAD, 26, 0, 0x0b1216);
    for (var ti2 = 0; ti2 < TUNNELS.length; ti2++) {
      var t2 = TUNNELS[ti2];
      var tx = t2.horiz ? t2.mid : t2.side, tz = t2.horiz ? t2.side : t2.mid;
      lb(tx, tz, t2.horiz ? t2.len : 5.4, t2.horiz ? 5.4 : t2.len, 0.6, 0, 0x05090b);

    }
    // дворы на карте: тёмный пол и стены с проёмом, чтобы не путались с улицей
    var yardFloorM = new THREE.MeshLambertMaterial({ color: 0x33424a });
    var yardWallMap = new THREE.MeshLambertMaterial({ color: 0x121a1e });
    YARDS.forEach(function (y6) {
      var yx = y6.x, yz = y6.z, SS = BLOCK, sd6 = y6.sd || { x: 0, z: 1 };
      var pxx = -sd6.z, pzz = sd6.x, alongX6 = sd6.x !== 0;
      var fl6 = new THREE.Mesh(new THREE.PlaneGeometry(SS - 3, SS - 3), yardFloorM);
      fl6.rotation.x = -Math.PI / 2; fl6.position.set(yx, 0.09, yz); MAPWORLD.add(fl6);
      var t6 = 2.5, L6 = SS - 1;
      function wall6(w, d, cx2, cz2) {
        var b6 = new THREE.Mesh(new THREE.BoxGeometry(w, 15, d), yardWallMap);
        b6.position.set(cx2, 7.5, cz2); MAPWORLD.add(b6);
      }
      wall6(alongX6 ? t6 : L6, alongX6 ? L6 : t6, yx - sd6.x * (SS / 2), yz - sd6.z * (SS / 2));
      [-1, 1].forEach(function (s3) {
        wall6(alongX6 ? L6 : t6, alongX6 ? t6 : L6,
              yx + pxx * s3 * (SS / 2), yz + pzz * s3 * (SS / 2));
      });
      // сторона с воротами: два коротких крыла
      [-1, 1].forEach(function (s4) {
        var off6 = s4 * (SS / 2 - 5);
        wall6(alongX6 ? t6 : 10, alongX6 ? 10 : t6,
              yx + sd6.x * (SS / 2) + pxx * off6, yz + sd6.z * (SS / 2) + pzz * off6);
      });
    });
    var dm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.6), new THREE.MeshBasicMaterial({ color: 0x30e5dc }));
    dm.position.set(0, 1.9, cellZ(LAB.j) - ROAD / 2 + 0.02); MAPWORLD.add(dm);
    var labTop = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.6, 40),
      new THREE.MeshBasicMaterial({ color: 0x30e5dc, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    labTop.rotation.x = -Math.PI / 2; labTop.position.set(0, 26.35, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labTop);
    var labTag = mapLabel('ЛАБОРАТОРИЯ');
    labTag.scale.set(96, 21, 1); labTag.position.set(0, 54, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labTag);
    var labGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x30e5dc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    labGlow.scale.set(26, 26, 1); labGlow.position.set(0, 27.5, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labGlow);
    var labPin = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 12, 6),
      new THREE.MeshBasicMaterial({ color: 0x9ff4ec, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    labPin.position.set(0, 32, cellZ(LAB.j) - PITCH / 2); MAPWORLD.add(labPin);
    [[-RING, 0, 21, 2 * RING + 48], [RING, 0, 21, 2 * RING + 48], [0, -RING, 2 * RING + 48, 21], [0, RING, 2 * RING + 48, 21]].forEach(function (r) {
      lb(r[0], r[1], r[2], r[3], 20, 0, 0x060a0b);
    });
    scene.add(MAPWORLD);
    MAPWORLD.visible = false;
  }




  function openDirOf(i, j) {
    if (i < N - 1 && openE[i][j]) return { dx: 1, dz: 0 };
    if (i > 0 && openE[i - 1][j]) return { dx: -1, dz: 0 };
    if (openN[i][j]) return { dx: 0, dz: -1 };
    if (j < N - 1 && openN[i][j + 1]) return { dx: 0, dz: 1 };
    return { dx: 0, dz: 1 };
  }
  function stoneTex() {
    var s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.fillStyle = '#2c383c'; g.fillRect(0, 0, s, s);
    for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.08).toFixed(2) + ')';
      g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
    g.strokeStyle = '#192225'; g.lineWidth = 3;
    for (var k = 0; k <= 4; k++) {
      g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, s); g.stroke();
      g.beginPath(); g.moveTo(0, k * 64); g.lineTo(s, k * 64); g.stroke();
    }
    for (var i = 0; i < 120; i++) {
      g.fillStyle = 'rgba(60,220,205,' + (0.02 + Math.random() * 0.05).toFixed(3) + ')';
      g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 8, 1 + Math.random() * 3);
    }
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
    return t;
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
  }

  // ——— пауки ———
  var SPIDERS = [], SPIDER_ROOMS = [];
  window.__spiders3d = [];
  function makeFallbackSpider() {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 10), new THREE.MeshLambertMaterial({ color: 0x0d1114 }));
    body.position.y = 1.5; g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshLambertMaterial({ color: 0x0a0e10 }));
    head.position.set(0, 1.4, -1.7); g.add(head);
    var eyeM = new THREE.MeshBasicMaterial({ color: 0x30e5dc });
    [-0.35, 0.35].forEach(function (ex) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), eyeM);
      eye.position.set(ex, 1.6, -2.4); g.add(eye);
    });
    var legM = new THREE.MeshLambertMaterial({ color: 0x141a1d });
    for (var i = 0; i < 8; i++) {
      var side = i < 4 ? -1 : 1, k = i % 4;
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 3.6, 5), legM);
      leg.position.set(side * 1.5, 1.0, -1.2 + k * 0.9);
      leg.rotation.z = side * 0.9;
      g.add(leg);
    }
    return g;
  }
  function placeSpiders(mk) {
    for (var si = 0; si < SPIDERS.length; si++) {
      var r = SPIDERS[si];
      var wrap = new THREE.Group();
      wrap.add(mk(si));
      wrap.position.set(r.x !== undefined ? r.x : cellX(r.i), -0.35, r.z !== undefined ? r.z : cellZ(r.j));
      var sd2 = r.sd || { x: 0, z: 1 };
      wrap.rotation.y = Math.atan2(sd2.x, sd2.z);
      wrap.userData.base = { x: wrap.position.x, z: wrap.position.z };
      WORLD.add(wrap); window.__spiders3d[si] = wrap;
    }
  }
  function loadSpiders() {
    if (!SPIDERS.length) { window.__spiderStatus = 'no rooms'; return; }
    window.__spiderStatus = 'loading';
    var placedReal = false;
    setTimeout(function () {
      if (!placedReal && window.__spiderStatus !== 'ok') window.__spiderStatus = 'timeout';
    }, 12000);
    var loader = new THREE.GLTFLoader();
    loader.load('../assets/mon_spider3d.glb', function (gltf) {
      window.__spiderStatus = 'parsed';
      try {
        var base = gltf.scene;
        base.traverse(function (o) {
          if (!o.isMesh) return;
          o.frustumCulled = false;
          var m = o.material; if (Array.isArray(m)) return;
          m.metalness = 0; if ('metalnessMap' in m) m.metalnessMap = null;
          m.roughness = 1; m.color = new THREE.Color(0xb7bcbe);
          m.emissive = new THREE.Color(0x0a0e10); m.emissiveIntensity = 0.12;
          if (m.map) { try { m.map.encoding = THREE.sRGBEncoding; } catch (e) {} try { m.map.anisotropy = 8; } catch (e) {} }
          m.needsUpdate = true;
        });
        base.updateMatrixWorld(true);
        var bb = new THREE.Box3().setFromObject(base), sz = new THREE.Vector3(); bb.getSize(sz);
        var k = 5.5 / Math.max(0.001, sz.y);
        for (var si = 0; si < SPIDERS.length; si++) {
          var r = SPIDERS[si];
          var root = si === 0 ? base : base.clone(true);
          root.scale.setScalar(k);
          root.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k);
          var wrap = new THREE.Group(); wrap.add(root);
          var sx0 = r.x !== undefined ? r.x : cellX(r.i), sz0 = r.z !== undefined ? r.z : cellZ(r.j);
          wrap.position.set(sx0, -0.35, sz0);
          var sd0 = r.sd || { x: 0, z: 1 };
          wrap.rotation.y = Math.atan2(sd0.x, sd0.z);
          wrap.userData.base = { x: sx0, z: sz0 };
          WORLD.add(wrap); window.__spiders3d[si] = wrap;
          var shadow = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5),
            new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.5 }));
          shadow.rotation.x = -Math.PI / 2; shadow.position.set(sx0, 0.16, sz0); WORLD.add(shadow);
        }
        placedReal = true;
        window.__spiderStatus = 'ok';
        if (note && !window.__ready) note.classList.add('hide');
      } catch (e) { window.__spiderStatus = 'err:' + e.message; }
    }, undefined, function () { window.__spiderStatus = 'err'; });
  }
  function cellAt(x, z) {
    var i = Math.round((x + CX) / PITCH), j = Math.round((z + CZ) / PITCH);
    i = Math.max(0, Math.min(N - 1, i)); j = Math.max(0, Math.min(N - 1, j));
    return { i: i, j: j };
  }
  function pathBetween(si, sj, ti, tj) {
    var prev = {}, q = [{ i: si, j: sj }], seen = {};
    seen[si + ',' + sj] = 1;
    while (q.length) {
      var c = q.shift();
      if (c.i === ti && c.j === tj) break;
      var a = nbrs(c.i, c.j);
      for (var k = 0; k < a.length; k++) {
        var n = a[k], key = n.i + ',' + n.j;
        if (seen[key]) continue;
        seen[key] = 1; prev[key] = c; q.push(n);
      }
    }
    var path = [], at = { i: ti, j: tj };
    if (!seen[ti + ',' + tj]) return [];
    while (at) { path.unshift(at); if (at.i === si && at.j === sj) break; at = prev[at.i + ',' + at.j]; }
    return path;
  }
  function routeTarget() {
    var best = null, bd = 1e18;
    for (var i2 = 0; i2 < crystals.length; i2++) {
      var cr = crystals[i2];
      if (cr.got || cr.tunnel !== undefined) continue;
      var dx2 = cr.x - pos.x, dz2 = cr.z - pos.z, d2 = dx2 * dx2 + dz2 * dz2;
      if (d2 < bd) { bd = d2; best = cr; }
    }
    if (!best) return { i: LAB.i, j: LAB.j, key: 'lab' };
    var cc = (best.i !== undefined && best.j !== undefined) ? { i: best.i, j: best.j } : cellAt(best.x, best.z);
    return { i: cc.i, j: cc.j, key: 'c' + cc.i + ',' + cc.j };
  }
  function updateRoute() {
    var c = cellAt(pos.x, pos.z), tg = routeTarget();
    var key = c.i + ',' + c.j + '|' + tg.key;
    if (key === routeCellKey) return;
    routeCellKey = key;
    var p = pathBetween(c.i, c.j, tg.i, tg.j);
    if (!p.length) { if (ROUTE_GROUP) ROUTE_GROUP.visible = false; return; }
    var pts = [];
    for (var i = 0; i < p.length; i++) pts.push(new THREE.Vector3(cellX(p[i].i), 0.5, cellZ(p[i].j)));
    if (!ROUTE_GROUP) { ROUTE_GROUP = new THREE.Group(); MARKERS.add(ROUTE_GROUP); }
    ROUTE_GROUP.visible = true;
    if (!window.__arrowGeo) window.__arrowGeo = new THREE.PlaneGeometry(6.5, 6.5);
    if (!window.__arrowMat) window.__arrowMat = new THREE.MeshBasicMaterial({ map: arrowTex(), color: 0xe6ffff, transparent: true, depthWrite: false, opacity: 0.95 });
    var need = p.length;
    while (ROUTE_GROUP.children.length < need) {
      var ar0 = new THREE.Mesh(window.__arrowGeo, window.__arrowMat);
      ar0.rotation.x = -Math.PI / 2; ar0.renderOrder = 20; ar0.visible = false;
      ROUTE_GROUP.add(ar0);
    }
    for (var di = 0; di < ROUTE_GROUP.children.length; di++) ROUTE_GROUP.children[di].visible = false;
    for (var dj = 1; dj < p.length; dj++) {
      var nxt = p[Math.min(p.length - 1, dj + 1)];
      var dx = cellX(nxt.i) - cellX(p[dj].i), dz = cellZ(nxt.j) - cellZ(p[dj].j);
      var yaw = Math.atan2(dx, dz);
      var ar = ROUTE_GROUP.children[dj - 1];
      ar.rotation.set(-Math.PI / 2, 0, -yaw);
      ar.position.set(cellX(p[dj].i), 0.8, cellZ(p[dj].j));
      ar.visible = true;
    }
  }
  function applyMapCam() {
    mapZoom = Math.max(0.35, Math.min(2.6, mapZoom));
    mapTX = Math.max(-(CX + 60), Math.min(CX + 60, mapTX));
    mapTZ = Math.max(-(CZ + 60), Math.min(CZ + 60, mapTZ));
    mapCam.position.set(mapTX, 780 * mapZoom, mapTZ + 620 * mapZoom);
    mapCam.lookAt(mapTX, 0, mapTZ);
  }

  function fadeFlash() {
    var f = document.getElementById('fade');
    if (!f) return;
    f.classList.add('on');
    setTimeout(function () { f.classList.remove('on'); }, 170);
  }
  function showMsg(text, t) { /* как в квесте: без надписей, только эффекты */ }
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
    var tgt = (keys.l ? 1 : 0) - (keys.r ? 1 : 0);
    turnVel += (tgt * TURN - turnVel) * Math.min(1, dt * 7);
    if (!tgt && Math.abs(turnVel) < 0.004) turnVel = 0;
    yaw += turnVel * dt;
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var mv = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
    var tz = tunnelZoneAt(pos.x, pos.z);
    if (mv !== 0) {
      var sp = mv > 0 ? SPEED : BACK;
      var nx = pos.x + fx * sp * dt * mv, nz = pos.z + fz * sp * dt * mv;
      if (tz) {
        var sN = clamp(tS(tz.t, nx, nz), 2.6, 52.4), acN = clamp(tAC(tz.t, nx, nz), -2.1, 2.1);
        pos.x = tz.t.horiz ? tz.t.s0 + sN : tz.t.cside + acN;
        pos.z = tz.t.horiz ? tz.t.cside + acN : tz.t.s0 + sN;
        tMove += dt;
      } else {
        if (walkable(nx, pos.z)) pos.x = nx;
        if (walkable(pos.x, nz)) pos.z = nz;
        tMove += dt;
      }
    }
    for (var fi = 0; fi < HAZARDS.length; fi++) {
      var fh = HAZARDS[fi];
      if (fh.type !== 'fall' || !fh.mesh) continue;
      fh.t += dt;
      var cyc = fh.t % 5.4;
      if (cyc < 2.2) { fh.mesh.visible = false; fh.warn.visible = false; fh.hitDone = false; }
      else if (cyc < 3.5) {
        fh.mesh.visible = true; fh.mesh.position.y = 16 - (cyc - 2.2) * 1.2;
        fh.warn.visible = true; fh.warn.material.opacity = 0.35 + 0.4 * Math.abs(Math.sin(fh.t * 9));
      } else if (cyc < 3.9) {
        var ff = (cyc - 3.5) / 0.4;
        fh.mesh.visible = true; fh.mesh.position.y = 14.4 * (1 - ff);
        fh.warn.visible = true;
      } else {
        fh.mesh.visible = true; fh.mesh.position.y = 0.55; fh.warn.visible = false;
        if (!fh.hitDone) {
          fh.hitDone = true;
          var fdx = pos.x - fh.x, fdz = pos.z - fh.z;
          if (fdx * fdx + fdz * fdz < 2.7 * 2.7) {
            pos.x -= fx * 4.5; pos.z -= fz * 4.5;
            showMsg('ОБЛОМКИ! УХОДИ В СТОРОНУ', 2.2);
          }
        }
      }
    }
    if (hazBlock) {
      if (hazMsgT <= 0) { showMsg(hazBlock === 'pipe' ? 'НИЗКАЯ ТРУБА — ПРИГНИСЬ' : 'ПРОВАЛ — ПРЫГАЙ', 2); hazMsgT = 2.6; }
      hazBlock = '';
    }
    hazMsgT = Math.max(0, hazMsgT - dt);
    if (tz && tz.y < -1.2) {
      if (hintT <= 0) { showMsg('ПОД ЗЕМЛЁЙ — ТОННЕЛЬ', 1.8); hintT = 24; }
    }
    hintT = Math.max(0, hintT - dt);

    if (keys.j && jumpT <= 0) jumpT = 0.9;
    if (keys.d && duckT <= 0) duckT = 0.75;
    jumpT = Math.max(0, jumpT - dt); duckT = Math.max(0, duckT - dt);
    var jumpK = jumpT > 0 ? Math.sin(Math.PI * (1 - jumpT / 0.9)) : 0;
    var duckK = duckT > 0 ? Math.sin(Math.PI * (1 - duckT / 0.75)) : 0;
    var bob = mv !== 0 ? Math.sin(tMove * 8.2) * 0.035 : 0;
    var tz2 = tunnelZoneAt(pos.x, pos.z);
    var gY = tz2 ? tz2.y : 0;
    if (gY < viewY - 1.2) { viewY += (gY - viewY) * Math.min(1, dt * 4.2); }
    else viewY = gY;
    if (gY < -3 && !fellMsg) { fellMsg = true; showMsg('ПРОВАЛ — ПОД ЗЕМЛЁЙ', 2.4); }
    if (gY > -0.5) fellMsg = false;
    var eye = viewY + EYE + bob + jumpK * 1.6 - duckK * 0.9;
    camera.position.set(pos.x, eye, pos.z);
    var pitch = tz2 ? (Math.abs(tz2.y) > 0.2 ? 3.4 : 1.6) : 0.35;
    camera.lookAt(pos.x + fx * 22, eye - pitch + bob * 0.3 - jumpK * 0.9, pos.z + fz * 22);

    if (DOT) {
      DOT.position.set(pos.x, 0, pos.z); DOT.rotation.y = yaw;
      var back = keys.b && !keys.f, ar = DOT.userData.arrow;
      if (ar) {
        ar.position.z = back ? 10 : -10;
        ar.rotation.set(-Math.PI / 2, 0, back ? Math.PI : 0);
      }
      if (DOT.userData.nose) {
        DOT.userData.nose.position.z = back ? 8 : -14;
        DOT.userData.nose.rotation.set(-Math.PI / 2, 0, back ? Math.PI : 0);
      }
    }
    if (RUNNER_MIXER) { RUNNER_MIXER.update(dt); for (var ra = 0; ra < RUNNER_ARMS.length; ra++) RUNNER_ARMS[ra].b.quaternion.copy(RUNNER_ARMS[ra].q); }
    trailT += dt;
    if (trailT > 0.18 && trailGeo) {
      trailT = 0;
      TRAIL_PTS.push(pos.x, 0.42, pos.z);
      if (TRAIL_PTS.length > 240 * 3) TRAIL_PTS.splice(0, 3);
      for (var ti = 0; ti < TRAIL_PTS.length; ti++) trailArr[ti] = TRAIL_PTS[ti];
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.setDrawRange(0, TRAIL_PTS.length / 3);
    }
    updateRoute();

    for (var i = 0; i < crystals.length; i++) {
      var c = crystals[i];
      if (c.got) continue;
      var dx = c.x - pos.x, dz = c.z - pos.z;
      if (dx * dx + dz * dz < 2.6 * 2.6) {
        c.got = true; collected++;
        c.mesh.visible = false; if (c.extras) c.extras.forEach(function (e) { e.visible = false; }); if (c.mark) c.mark.visible = false; if (c.glow) c.glow.visible = false; if (c.beam) c.beam.visible = false;
        elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length;
      }
    }
    if (SPIDER_ROOMS.length && window.__spiders3d) {
      for (var ssi = 0; ssi < SPIDER_ROOMS.length; ssi++) {
        var sr = SPIDER_ROOMS[ssi], w = window.__spiders3d[ssi];
        if (!w) continue;
        var srx = sr.x !== undefined ? sr.x : cellX(sr.i);
        var srz = sr.z !== undefined ? sr.z : cellZ(sr.j);
        var sdx = pos.x - srx, sdz = pos.z - srz;
        var sdist = Math.sqrt(sdx * sdx + sdz * sdz);
        var sod = sr.sd ? { dx: sr.sd.x, dz: sr.sd.z } : openDirOf(sr.i, sr.j);
        if (w.userData.lungeT > 0) {
          w.userData.lungeT -= dt;
          var lk = Math.sin(Math.PI * (1 - Math.max(0, w.userData.lungeT) / 0.45));
          w.position.x = w.userData.base.x + sdx * 0.22 * lk;
          w.position.z = w.userData.base.z + sdz * 0.22 * lk;
          w.position.y = -0.35 + lk * 1.1;
          w.rotation.y = Math.atan2(sdx, sdz);
        } else if (sdist < 6.5 && caughtT <= 0) {
          caughtT = 2.6; msgT = 2.2; w.userData.lungeT = 0.45;
          showMsg('ПАУК БРОСИЛСЯ — НАЗАД!', 2.2);
          pos.x = srx + sod.dx * 12.5; pos.z = srz + sod.dz * 12.5;
          yaw = Math.atan2(-sod.dx, -sod.dz); jumpT = 0; duckT = 0; turnVel = 0;
        } else if (sdist < 9.5 && w.userData.base) {
          w.position.x = w.userData.base.x + sdx * 0.10;
          w.position.z = w.userData.base.z + sdz * 0.10;
          w.position.y = -0.35;
          w.rotation.y = Math.atan2(sdx, sdz);
        } else if (w.userData.base) {
          w.position.x = w.userData.base.x; w.position.z = w.userData.base.z; w.position.y = -0.35;
        }
      }
    }
    caughtT = Math.max(0, caughtT - dt);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0 && elMsg) elMsg.classList.remove('show'); }
    if (PATH.length > 1) {
      var bestI = 0, bestD = 1e9;
      for (var pi = 0; pi < PATH.length; pi++) {
        var pdx = pos.x - cellX(PATH[pi].i), pdz = pos.z - cellZ(PATH[pi].j);
        var pd2 = pdx * pdx + pdz * pdz;
        if (pd2 < bestD) { bestD = pd2; bestI = pi; }
      }
      var secNo = 1 + Math.min(9, Math.floor(bestI / (PATH.length - 1) * 9.999));
      if (elSec && elSec.textContent !== 'УЧАСТОК ' + secNo + ' ИЗ 10') elSec.textContent = 'УЧАСТОК ' + secNo + ' ИЗ 10';
    }
    if (!doorOpen && collected >= crystals.length) {
      var ddx = pos.x, ddz = pos.z - (cellZ(LAB.j) - ROAD / 2);
      if (ddx * ddx + ddz * ddz < 7 * 7) {
        doorOpen = true; WIN = true;
        showMsg('ЛАБОРАТОРИЯ ОТКРЫТА — ВЫ ВОШЛИ', 7);
        if (elSec) elSec.textContent = 'ФИНИШ';
      } else if (elSec) elSec.textContent = 'К ДВЕРИ ЛАБОРАТОРИИ';
    }
    if (doorOpen && DOOR) DOOR.position.y = Math.min(9, DOOR.position.y + dt * 2.4);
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
    if (RAIN) RAIN.visible = !mapOn;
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
      applyMapCam();
      setMode(true); renderView(mapCam, 0, 0, w, h);
    } else {
      setMode(false); renderView(camera, 0, 0, w, h);
    }
  }

  // ——— сборка ———
  function start() {
    var T0 = performance.now(); window.__t = {};
    makeMaze();
    window.__t.plan = Math.round(performance.now() - T0);
    if (!PATH.length) { note.textContent = 'Лабиринт не связался'; return; }
    SPIDERS = SPIDER_ROOMS;
    planTunnels();
    planHazards();
    pos.x = cellX(START.i); pos.z = cellZ(START.j);
    var p1 = PATH.length > 1 ? PATH[1] : PATH[0];
    yaw = Math.atan2(-(p1.i - START.i), -(p1.j - START.j));

    var TOUCH = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(TOUCH ? 1.0 : 1.35, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    try { renderer.outputEncoding = THREE.sRGBEncoding; } catch (e) {}
    try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.7; } catch (e) {}
    renderer.autoClear = true;
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      if (note) { note.textContent = 'Сцена перегружена — обновите страницу'; note.classList.remove('hide'); }
    });
    canvas.addEventListener('webglcontextrestored', function () { if (note) note.classList.add('hide'); });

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
    loadCaps(); hullSet(100);
    mapCam = new THREE.PerspectiveCamera(42, 1, 1, 2200);
    mapCam.position.set(0, 780, 620);
    mapCam.up.set(0, 0, -1);
    mapCam.lookAt(0, 0, 0);
    pipCam = new THREE.PerspectiveCamera(44, 1, 1, 1200);
    pipCam.up.set(0, 0, -1);

    scene.add(new THREE.HemisphereLight(0xc9d2d4, 0x1c2224, 0.75));
    var key = new THREE.DirectionalLight(0xe9eff0, 0.85); key.position.set(-70, 120, 60); scene.add(key);
    var fill = new THREE.DirectionalLight(0x9fc6c9, 0.32); fill.position.set(80, 40, -90); scene.add(fill);
    var fillS = new THREE.DirectionalLight(0x7f9aa3, 0.3); fillS.position.set(10, 40, -80); scene.add(fillS);

    var T1 = performance.now();
    buildWorld();
    window.__t.world = Math.round(performance.now() - T1);
    buildRain();
    loadSpiders();
    elCry.textContent = 'КРИСТАЛЛЫ 0 / ' + crystals.length;
    note.classList.add('hide');
    clock = new THREE.Clock();
    bind();
    tick();
    window.__ready = true;
  }

  function tick() {
    var tAnim = performance.now() / 1000;
    FRAMES++;
    requestAnimationFrame(tick);
    var dt = Math.min(0.09, clock.getDelta());
    update(dt);
    if (RAIN) {
      var rp = RAIN.geometry.attributes.position;
      for (var ri = 0; ri < rp.count; ri++) {
        var ry = rp.array[ri * 3 + 1] - dt * 22;
        if (ry < 0) ry += 24;
        rp.array[ri * 3 + 1] = ry;
      }
      rp.needsUpdate = true;
      RAIN.position.set(camera.position.x, 0, camera.position.z);
    }
    for (var ca = 0; ca < CRYSTAL_ANIM.length; ca++) {
      var ce = CRYSTAL_ANIM[ca];
      ce.g.rotation.y = tAnim * 0.25 + ce.seed;
      ce.g.position.y = ce.y + Math.sin(tAnim * 1.3 + ce.seed) * 0.12;
    }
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
      if (VIEW === 'map') { mapTX = pos.x; mapTZ = pos.z; applyMapCam(); }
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
    var files = { road: '../assets/task07/road.jpg', f0: '../assets/task07/facade1.jpg', f1: '../assets/task07/facade2.jpg', f2: '../assets/task07/facade3.jpg', wall: '../assets/task07/tex_wall.jpg', concrete: '../assets/task07/concrete.png' };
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


  (function () {
    var pointers = {}, pinch0 = 0, last = null;
    function isMap() { return VIEW === 'map'; }
    canvas.addEventListener('wheel', function (e) {
      if (!isMap()) return;
      e.preventDefault();
      mapZoom *= (1 + e.deltaY * 0.0022);
      applyMapCam();
    }, { passive: false });
    canvas.addEventListener('pointerdown', function (e) {
      if (!isMap()) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      }
      last = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!isMap() || !pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length >= 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) mapZoom *= pinch0 / d;
        pinch0 = d; applyMapCam();
      } else if (last) {
        var dx = e.clientX - last.x, dy = e.clientY - last.y;
        mapTX -= dx * 1.4 * mapZoom;
        mapTZ -= dy * 1.4 * mapZoom;
        applyMapCam();
      }
      last = { x: e.clientX, y: e.clientY };
    });
    function up(e) { delete pointers[e.pointerId]; last = null; pinch0 = 0; }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    var zin = document.getElementById('zin'), zout = document.getElementById('zout');
    if (zin) zin.addEventListener('click', function () { mapZoom /= 1.3; applyMapCam(); });
    if (zout) zout.addEventListener('click', function () { mapZoom *= 1.3; applyMapCam(); });
  })();


  // ══════════════════════════════════════════════════════════════════
  //  УРОВЕНЬ: 10 участков примерно по 60 секунд
  //  Улица идёт ломаной (не меньше 3 поворотов на участок),
  //  на каждом участке три тупика: с кристаллом, с пауком и пустой.
  //  Обломки и провалы — по механике квеста.
  // ══════════════════════════════════════════════════════════════════
  var SEC_COUNT = 10;
  var EMPTY_ROOMS = [];
  var CAPTEX = {}, CAP_NAME = '';
  var integrity = 100, SHAKE = 0;
  var PROG_I = 0, SECT_NO = 1;
  var phase = 'run', phaseT = 0, PIT_FALL = null, PIT_ROOM = null;
  var TOUR = [], TOUR_MAIN = [], CHECK = [], PITS = [], TUNNEL_STEPS = [], YARDS = [];
  var elHull = document.getElementById('hull');

  function sgn(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
  function tourDir(k) {
    var a = TOUR[Math.max(0, k - 1)], b = TOUR[Math.min(TOUR.length - 1, k)];
    var dx = sgn(b.i - a.i), dz = sgn(b.j - a.j);
    if (!dx && !dz) return { x: 0, z: -1 };
    return { x: dx, z: dz };
  }
  function dirAtStep(k) {
    if (k < 1 || k >= TOUR.length) return null;
    var dx = sgn(TOUR[k].i - TOUR[k - 1].i), dz = sgn(TOUR[k].j - TOUR[k - 1].j);
    if (!dx && !dz) return null;
    return { x: dx, z: dz };
  }
  var DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function mazeClear() {
    for (var i = 0; i < N; i++) { openE[i] = []; openN[i] = []; for (var j = 0; j < N; j++) { openE[i][j] = false; openN[i][j] = false; } }
  }
  function setEdge(a, b, val) {
    if (a.i === b.i) { openN[a.i][Math.max(a.j, b.j)] = val; }
    else { openE[Math.min(a.i, b.i)][a.j] = val; }
  }
  // маршрут-улица: самонепересекающаяся, поворот не реже чем через две клетки
  var WALK_STEPS = 0, WALK_LIMIT = 40000;
  function buildWalk(x0, z0, target, banned) {
    var used = {}, route = [{ i: x0, j: z0 }];
    used[x0 + ',' + z0] = 1;
    for (var b = 0; b < banned.length; b++) used[banned[b].i + ',' + banned[b].j] = 1;
    function dfs(cur, prevDir, runLen) {
      if (route.length >= target) return true;
      if (++WALK_STEPS > WALK_LIMIT) return false;
      var opts = [], d, q;
      for (d = 0; d < 4; d++) {
        var nx = cur.i + DIRS4[d][0], nz = cur.j + DIRS4[d][1];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        if (used[nx + ',' + nz]) continue;
        if (prevDir === d && runLen >= 2) continue;
        if (prevDir >= 0 && prevDir !== d && (prevDir ^ 1) === d) continue;
        var free = 0;
        for (q = 0; q < 4; q++) {
          var ax = nx + DIRS4[q][0], az = nz + DIRS4[q][1];
          if (ax >= 0 && az >= 0 && ax < N && az < N && !used[ax + ',' + az]) free++;
        }
        opts.push({ i: nx, j: nz, d: d, s: free * 2 - rnd() * 3 });
      }
      opts.sort(function (u, v) { return v.s - u.s; });
      for (var k = 0; k < opts.length; k++) {
        var o = opts[k];
        used[o.i + ',' + o.j] = 1; route.push({ i: o.i, j: o.j });
        if (dfs({ i: o.i, j: o.j }, o.d, prevDir === o.d ? runLen + 1 : 1)) return true;
        route.pop(); delete used[o.i + ',' + o.j];
      }
      return false;
    }
    return dfs({ i: x0, j: z0 }, -1, 0) ? route : null;
  }
  // город: связный лабиринт улиц (все клетки соединены), как в прежней версии
  function dfsCity() {
    var vis = {}, stack = [], cur = { i: LAB.i, j: LAB.j }, d;
    vis[cur.i + ',' + cur.j] = 1;
    while (true) {
      var nb = [];
      for (d = 0; d < 4; d++) {
        var nx = cur.i + DIRS4[d][0], nz = cur.j + DIRS4[d][1];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        if (vis[nx + ',' + nz]) continue;
        nb.push({ i: nx, j: nz });
      }
      if (nb.length) {
        var nx2 = nb[Math.floor(rnd() * nb.length)];
        setEdge(cur, nx2, true);
        stack.push(cur); cur = nx2; vis[cur.i + ',' + cur.j] = 1;
      } else if (stack.length) { cur = stack.pop(); } else break;
    }
  }
  function opens(a, b) {
    if (a.i === b.i) return !!openN[a.i][Math.max(a.j, b.j)];
    return !!openE[Math.min(a.i, b.i)][a.j];
  }
  // ветка от тупика до улицы: сколько кварталов вглубь и куда выходит
  function branchOf(leaf, onRoute) {
    var path = [leaf], cur = leaf, prev = null, d;
    for (var k = 0; k < 4; k++) {
      var nb = [];
      for (d = 0; d < 4; d++) {
        var nx = cur.i + DIRS4[d][0], nz = cur.j + DIRS4[d][1];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        if (prev && nx === prev.i && nz === prev.j) continue;
        if (!opens(cur, { i: nx, j: nz })) continue;
        nb.push({ i: nx, j: nz });
      }
      if (nb.length !== 1) return null;
      var n = nb[0], key = n.i + ',' + n.j;
      if (onRoute[key] !== undefined) return { leaf: leaf, attach: n, at: onRoute[key], depth: path.length };
      path.push(n); prev = cur; cur = n;
    }
    return null;
  }
  function tryArea(target) {
    var i, k;
    mazeClear();
    dfsCity();
    openN[LAB.i][LAB.j] = false;
    openN[LAB.i][LAB.j + 1] = true;
    // один обход от лаборатории: расстояния и родители
    var dist = {}, prev = {}, qq = [{ i: LAB.i, j: LAB.j }];
    dist[LAB.i + ',' + LAB.j] = 0;
    while (qq.length) {
      var cq = qq.shift(), aq = [], dq;
      for (dq = 0; dq < 4; dq++) {
        var nq = { i: cq.i + DIRS4[dq][0], j: cq.j + DIRS4[dq][1] };
        if (nq.i < 0 || nq.j < 0 || nq.i >= N || nq.j >= N) continue;
        if (!opens(cq, nq)) continue;
        if (dist[nq.i + ',' + nq.j] !== undefined) continue;
        dist[nq.i + ',' + nq.j] = dist[cq.i + ',' + cq.j] + 1;
        prev[nq.i + ',' + nq.j] = cq;
        qq.push(nq);
      }
    }
    var bestS = null;
    for (i = 0; i < N; i++) for (k = 0; k < N; k++) {
      if (i === LAB.i && k === LAB.j) continue;
      if (deg(i, k) < 2) continue;
      var dd0 = dist[i + ',' + k];
      if (dd0 === undefined) continue;
      var dd = Math.abs(dd0 + 1 - target);
      if (!bestS || dd < bestS.dd) bestS = { dd: dd, i: i, j: k, len: dd0 + 1 };
    }
    if (!bestS || bestS.len < 88) return { why: 'short' + (bestS ? bestS.len : 0) };
    var route = [{ i: bestS.i, j: bestS.j }], at2 = { i: bestS.i, j: bestS.j };
    while (at2 && !(at2.i === LAB.i && at2.j === LAB.j)) {
      at2 = prev[at2.i + ',' + at2.j];
      if (!at2) break;
      route.push({ i: at2.i, j: at2.j });
    }
    if (route.length < 88) return { why: 'route' + route.length };
    var onRoute = {};
    for (i = 0; i < route.length; i++) onRoute[route[i].i + ',' + route[i].j] = i;

    // участки по улице
    var bounds = [0], lastB = 0, s4, k4;
    for (s4 = 1; s4 < SEC_COUNT; s4++) {
      var want = Math.round(s4 * (route.length - 1) / SEC_COUNT);
      if (want <= lastB + 3) want = lastB + 3;
      if (want >= route.length - 3) want = route.length - 4;
      bounds.push(want); lastB = want;
    }
    bounds.push(route.length - 1);

    // дворы: кварталы по сторонам улицы, по три на участок
    var yards = [], used = {};
    for (var sc = 0; sc < SEC_COUNT; sc++) {
      var lo = bounds[sc], hi = bounds[sc + 1];
      var cand = [];
      for (k = lo + 1; k < hi - 1; k++) {
        var c = route[k], n2 = route[Math.min(route.length - 1, k + 1)];
        var d = { x: sgn(n2.i - c.i), z: sgn(n2.j - c.j) };
        if (!d.x && !d.z) continue;
        var blocks;
        if (d.x !== 0) {
          // улица вдоль x: кварталы сверху и снизу
          blocks = [{ bi: Math.min(c.i, c.i + d.x), bj: c.j - 1, sd: { x: 0, z: 1 } },
                    { bi: Math.min(c.i, c.i + d.x), bj: c.j, sd: { x: 0, z: -1 } }];
        } else {
          blocks = [{ bi: c.i - 1, bj: Math.min(c.j, c.j + d.z), sd: { x: 1, z: 0 } },
                    { bi: c.i, bj: Math.min(c.j, c.j + d.z), sd: { x: -1, z: 0 } }];
        }
        for (var bi2 = 0; bi2 < blocks.length; bi2++) {
          var b3 = blocks[bi2];
          if (b3.bi < 0 || b3.bj < 0 || b3.bi >= N - 1 || b3.bj >= N - 1) continue;
          if (used[b3.bi + ',' + b3.bj]) continue;
          cand.push({ bi: b3.bi, bj: b3.bj, sd: b3.sd, at: k });
        }
      }
      if (cand.length < 3) return { why: 'blocks' + cand.length };
      var kinds = ['crystal', 'spider', 'empty'];
      for (var q = 0; q < 3; q++) {
        var pick = cand[Math.min(cand.length - 1, Math.floor((q + 0.5) * cand.length / 3))];
        var tries = 0;
        while (used[pick.bi + ',' + pick.bj] && tries < cand.length) { pick = cand[(cand.indexOf(pick) + 1) % cand.length]; tries++; }
        if (used[pick.bi + ',' + pick.bj]) break;
        used[pick.bi + ',' + pick.bj] = 1;
        yards.push({ bi: pick.bi, bj: pick.bj, sd: pick.sd, at: pick.at, kind: kinds[q] });
      }
    }
    var rooms2 = yards.filter(function (y2) { return y2.kind === 'crystal'; });
    var spiders = yards.filter(function (y2) { return y2.kind === 'spider'; });
    var empties = yards.filter(function (y2) { return y2.kind === 'empty'; });
    if (rooms2.length < SEC_COUNT - 1) return { why: 'yards' + rooms2.length };

    var tour = route.slice(), main = [];
    for (i = 0; i < tour.length; i++) main.push(true);
    var turns = [];
    for (s4 = 0; s4 < SEC_COUNT; s4++) {
      var t = 0;
      for (k4 = bounds[s4] + 1; k4 < bounds[s4 + 1]; k4++) {
        if (k4 + 1 >= tour.length) break;
        var a2 = { x: sgn(tour[k4].i - tour[k4 - 1].i), z: sgn(tour[k4].j - tour[k4 - 1].j) };
        var b2 = { x: sgn(tour[k4 + 1].i - tour[k4].i), z: sgn(tour[k4 + 1].j - tour[k4].j) };
        if (a2.x === b2.x && a2.z === b2.z) continue;
        if (a2.x === -b2.x && a2.z === -b2.z) continue;
        t++;
      }
      turns.push(t);
    }
    return { ok: true, route: route, rooms: rooms2, spiders: spiders, empties: empties, yards: yards,
             tour: tour, main: main, check: bounds, turns: turns,
             failTurns: turns.filter(function (q) { return q < 3; }).length };
  }
  makeMaze = function () {
    var best = null, tStart = Date.now();
    for (var att = 0; att < 320; att++) {
      if (Date.now() - tStart > 4000) break;
      var attSeed = 20261201 + att * 7919;
      seed = attSeed;
      WALK_STEPS = 0;
      var c = tryArea(100);
      if (!c || !c.ok) { window.__why = window.__why || {}; var w = (c && c.why) || 'null'; window.__why[w] = (window.__why[w] || 0) + 1; continue; }
      var score = c.failTurns * 24 + Math.abs(c.tour.length - 100) * 0.5 +
        Math.abs(c.spiders.length - SEC_COUNT) * 2 + Math.abs(c.empties.length - SEC_COUNT) * 2;
      if (!best || score < best.score) best = { score: score, att: att, seed: attSeed, c: c };
      if (score <= 1) break;
    }
    if (!best) { mazeClear(); return; }
    seed = best.seed;
    var c2 = best.c;
    // повторяем ту же последовательность rnd(), чтобы стены совпали с расчётом
    mazeClear();
    var again = tryArea(100);
    window.__againInfo = { ok: !!(again && again.ok), why: again && again.why, len: again && again.route ? again.route.length : 0 };
    if (!again || !again.ok) again = c2;
    START = again.route[0]; PATH = again.route;
    rooms = again.rooms; SPIDER_ROOMS = again.spiders;
    YARDS = again.yards; EMPTY_ROOMS = again.empties;
    YARDS.forEach(function (y2) {
      y2.x = cellX(y2.bi) + PITCH / 2;
      y2.z = cellZ(y2.bj) + PITCH / 2;
      y2.sd = y2.sd || { x: 0, z: 1 };
    });
    rooms.forEach(function (r2) { r2.x = r2.x || (cellX(r2.bi) + PITCH / 2); r2.z = r2.z || (cellZ(r2.bj) + PITCH / 2); });
    SPIDER_ROOMS.forEach(function (r3) { r3.x = r3.x || (cellX(r3.bi) + PITCH / 2); r3.z = r3.z || (cellZ(r3.bj) + PITCH / 2); });
    TOUR = again.tour; TOUR_MAIN = again.main; CHECK = again.check;
    window.__plan = {
      att: best.att, seed: best.seed, route: again.route.length, tour: TOUR.length,
      turns: again.turns, failTurns: again.failTurns, crystals: rooms.length,
      spiders: SPIDER_ROOMS.length, empties: EMPTY_ROOMS.length,
      start: START, lab: LAB
    };
  };

  // ——— два тоннеля на маршруте ———
  planTunnels = function () {
    TUNNELS = []; TUNNEL_STEPS = [];
    if (TOUR.length < 40) return;
    var fr = [0.25, 0.65], n, q;
    for (n = 0; n < fr.length; n++) {
      var k = Math.round(fr[n] * (TOUR.length - 1));
      for (var d = 0; d < 16; d++) {
        var kk = k + d;
        if (kk < 9 || kk > TOUR.length - 9) break;
        if (!TOUR_MAIN[kk] || !TOUR_MAIN[kk - 1]) continue;
        var p1 = TOUR[kk - 1], p2 = TOUR[kk];
        if (Math.abs(p1.i - p2.i) + Math.abs(p1.j - p2.j) !== 1) continue;
        var mx = (cellX(p1.i) + cellX(p2.i)) / 2, mz = (cellZ(p1.j) + cellZ(p2.j)) / 2;
        var clear = true;
        for (q = 0; q < rooms.length; q++) {
          var ddx = mx - cellX(rooms[q].i), ddz = mz - cellZ(rooms[q].j);
          if (ddx * ddx + ddz * ddz < 70 * 70) { clear = false; break; }
        }
        if (!clear) continue;
        var dup = false;
        for (q = 0; q < TUNNELS.length; q++) {
          var t0 = TUNNELS[q];
          if ((t0.a.i === p1.i && t0.a.j === p1.j && t0.b.i === p2.i && t0.b.j === p2.j) ||
              (t0.a.i === p2.i && t0.a.j === p2.j && t0.b.i === p1.i && t0.b.j === p1.j)) dup = true;
        }
        if (dup) continue;
        TUNNELS.push(makeTunnel(p1, p2));
        TUNNEL_STEPS.push(kk);
        break;
      }
    }
    window.__tunnels = TUNNELS;
  };

  // ——— обломки, провалы, участки ———
  function sectionOfStep(k) {
    var s = 1;
    for (var i = 1; i < CHECK.length - 1; i++) if (k >= CHECK[i]) s = i + 1;
    return Math.min(SEC_COUNT, s);
  }
  function nearStep(k, list, span) {
    for (var i = 0; i < list.length; i++) if (Math.abs(list[i] - k) <= span) return true;
    return false;
  }
  function straightStep(k) {
    if (k < 1 || k + 1 >= TOUR.length) return false;
    if (!TOUR_MAIN[k] || !TOUR_MAIN[k - 1]) return false;
    var a = dirAtStep(k), b = dirAtStep(k + 1);
    if (!a || !b) return false;
    return a.x === b.x && a.z === b.z;
  }
  planHazards = function () {
    HAZARDS = []; PITS = [];
    var tunSec = {}, q;
    for (q = 0; q < TUNNEL_STEPS.length; q++) tunSec[sectionOfStep(TUNNEL_STEPS[q])] = 1;
    var info = [];
    for (var s = 1; s <= SEC_COUNT; s++) {
      var a = CHECK[s - 1], b = CHECK[s], cand = [], k;
      for (k = a + 1; k < b; k++) {
        if (!TOUR_MAIN[k] || !TOUR_MAIN[k - 1]) continue;
        if (!dirAtStep(k)) continue;
        cand.push(k);
      }
      var src = cand.filter(function (kk) { return !nearStep(kk, TUNNEL_STEPS, 2); });
      if (src.length < 3) src = cand;
      info.push(src.length);
      if (!src.length) continue;
      var iA = Math.round(0.15 * (src.length - 1)), iB = Math.round(0.82 * (src.length - 1));
      var picks = [src[iA]];
      if (src[iB] !== src[iA]) picks.push(src[iB]);
      picks.forEach(function (kk) {
        for (var bad = 0; bad < HAZARDS.length; bad++) if (HAZARDS[bad].k === kk) return;
        HAZARDS.push({ type: 'fall', k: kk, x: cellX(TOUR[kk].i), z: cellZ(TOUR[kk].j),
                       dir: dirAtStep(kk), done: false, cool: 0, pieces: null });
      });
      {
        var kp = null, mid = src[Math.round((src.length - 1) / 2)];
        for (var k2 = 0; k2 < src.length; k2++) {
          var kc = src[k2], d1 = dirAtStep(kc), d2 = dirAtStep(kc + 1);
          if (d1 && d2 && d1.x === d2.x && d1.z === d2.z) {
            if (kp === null || Math.abs(kc - mid) < Math.abs(kp - mid)) kp = kc;
          }
        }
        if (kp === null) kp = mid;
        var busy = false;
        for (var h2 = 0; h2 < HAZARDS.length; h2++) if (HAZARDS[h2].k === kp) busy = true;
        if (busy) { kp = kp + 1; busy = false; for (var h3 = 0; h3 < HAZARDS.length; h3++) if (HAZARDS[h3].k === kp) busy = true; }
        if (!busy) {
          var hp = { type: 'pit', k: kp, x: cellX(TOUR[kp].i), z: cellZ(TOUR[kp].j),
                     dir: dirAtStep(kp), cool: 0, mesh: null };
          HAZARDS.push(hp); PITS.push(hp);
        }
      }
    }
    window.__haz = HAZARDS;
    window.__hazInfo = { list: info, tunSec: Object.keys(tunSec), check: CHECK, tsteps: TUNNEL_STEPS };
  };

  // ——— геометрия обломков и провалов ———
  function chunkMesh2(size) {
    var base = TEX.concrete
      ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x2a3134, emissive: new THREE.Color(0x070a0b) })
      : new THREE.MeshLambertMaterial({ color: 0x3c4448 });
    var geo = new THREE.BoxGeometry(size, size * 0.85, size * 0.95, 2, 2, 2);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) + (rnd() - 0.5) * size * 0.22,
                  p.getY(i) + (rnd() - 0.5) * size * 0.22,
                  p.getZ(i) + (rnd() - 0.5) * size * 0.22);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, base);
  }
  buildHazards = function () {
    var conc = new THREE.MeshLambertMaterial({ color: 0x2b3337 });
    var conc2 = new THREE.MeshLambertMaterial({ color: 0x161d20 });
    HAZARDS.forEach(function (h) {
      if (h.type === 'pit') { buildPit(h, conc, conc2); return; }
      // падающие обломки: куски бетона сверху и след обвала на дороге
      var g = new THREE.Group(); g.position.set(h.x, 0, h.z); WORLD.add(g);
      for (var i = 0; i < 2; i++) {
        var m2 = chunkMesh2(3.8 + rnd() * 0.9);
        m2.userData.off = (rnd() - 0.5) * 1.6;
        m2.userData.dl = (rnd() - 0.5) * 1.2;
        m2.visible = false; g.add(m2);
      }
      h.mesh = g; h.pieces = g.children; h.shards = [];
      for (var si3 = 0; si3 < 9; si3++) {
        var bs3 = 0.18 + rnd() * 0.34;
        var sh3 = new THREE.Mesh(new THREE.BoxGeometry(bs3, bs3 * 0.8, bs3), conc2);
        sh3.visible = false; WORLD.add(sh3); h.shards.push(sh3);
      }
      var dust = new THREE.Mesh(new THREE.PlaneGeometry(10, 10),
        new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.4, depthWrite: false }));
      dust.rotation.x = -Math.PI / 2; dust.position.set(h.x, 0.07, h.z); WORLD.add(dust);
      for (var r2 = 0; r2 < 6; r2++) {
        var bs = 0.3 + rnd() * 0.5;
        var ch = new THREE.Mesh(new THREE.BoxGeometry(bs, bs * 0.5, bs), conc2);
        ch.position.set(h.x + (rnd() - 0.5) * 9, bs * 0.25, h.z + (rnd() - 0.5) * 9);
        ch.rotation.set(rnd(), rnd() * 3, rnd()); WORLD.add(ch);
      }
    });
  };
  function buildPit(h, conc, conc2) {
    var R = 6.8, D = 8.6;
    var g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    g.rotation.y = Math.atan2(h.dir.x, h.dir.z);   // локальная +z — вперёд по улице
    WORLD.add(g);
    var deepM = new THREE.MeshLambertMaterial({ color: 0x0a1012, side: THREE.DoubleSide });
    var funnel = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.99, R * 0.60, 5.2, 30, 1, true), deepM);
    funnel.position.y = -2.6; g.add(funnel);
    var botM = TEX.concrete ? new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0x414a4e })
                            : new THREE.MeshLambertMaterial({ color: 0x414a4e });
    var bottom = new THREE.Mesh(new THREE.CircleGeometry(R * 0.62, 26), botM);
    bottom.rotation.x = -Math.PI / 2; bottom.position.y = -5.15; g.add(bottom);
    // рваный асфальт по краю
    var asph = new THREE.MeshLambertMaterial({ color: 0x1b2225 });
    // рваная кромка асфальта: видно, что дорога обрушилась
    var rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.25, 0.42, 6, 40), new THREE.MeshLambertMaterial({ color: 0x14191c }));
    rim.rotation.x = Math.PI / 2; rim.position.y = -0.3; g.add(rim);
    for (var i = 0; i < 14; i++) {
      var a = i / 14 * Math.PI * 2 + 0.2;
      var slab = new THREE.Mesh(new THREE.BoxGeometry(1.6 + rnd() * 1.0, 0.26, 1.8 + rnd() * 1.0), asph);
      slab.position.set(Math.cos(a) * (R + 0.7 + rnd() * 0.9), 0.12 + rnd() * 0.05, Math.sin(a) * (R + 0.7 + rnd() * 0.9));
      slab.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5);
      g.add(slab);
    }
    var rodM = new THREE.MeshLambertMaterial({ color: 0x14191b });
    for (var r2 = 0; r2 < 10; r2++) {
      var ra = rnd() * Math.PI * 2, rr = R * (0.35 + rnd() * 0.55);
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8 + rnd() * 2.4, 4), rodM);
      rod.position.set(Math.cos(ra) * rr, -0.3 - rnd() * 2.4, Math.sin(ra) * rr);
      rod.rotation.set(1.2 + rnd(), rnd() * 3, rnd()); g.add(rod);
    }
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x59e6dc, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    glow.scale.set(11, 11, 1); glow.position.y = -2.2; g.add(glow);
    // пыль, поднимающаяся из провала: дыру видно издалека
    for (var sm = 0; sm < 3; sm++) {
      var smoke = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fb0b2, transparent: true,
        depthWrite: false, opacity: 0.16 - sm * 0.03 }));
      smoke.scale.set(10 + sm * 5, 7 + sm * 4, 1);
      smoke.position.set((rnd() - 0.5) * 3, 0.6 + sm * 1.3, (rnd() - 0.5) * 3);
      g.add(smoke);
    }
    // обвал по бокам: мимо дыры не пройти, только прыжком
    [-1, 1].forEach(function (sd) {
      var px = sd * 9.4;
      for (var b2 = 0; b2 < 6; b2++) {
        var bs = 0.9 + rnd() * 1.5;
        var ch = new THREE.Mesh(new THREE.BoxGeometry(bs, bs * 0.8, bs), conc2);
        ch.position.set(px + (rnd() - 0.5) * 2.2, bs * 0.4, (rnd() - 0.5) * 8);
        ch.rotation.set(rnd(), rnd() * 3, rnd()); g.add(ch);
      }
      var alongX = Math.abs(h.dir.x) > 0.5;
      addRect(h.x - h.dir.z * px, h.z + h.dir.x * px, alongX ? 10.5 : 2.0, alongX ? 2.0 : 10.5);
    });
    // подземный ход под провалом — как тоннель в квесте: кирпич, трубы, лампы, лестница наверх
    var RL = 26, HW = 4.8, HY = 3.2;
    var brickT = TEX.wall ? TEX.wall.clone() : null;
    if (brickT) { brickT.needsUpdate = true; brickT.wrapS = brickT.wrapT = THREE.RepeatWrapping; }
    function brick(lm, hm) {
      var t2 = brickT ? brickT.clone() : null;
      if (t2) { t2.needsUpdate = true; t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(Math.max(1, lm / 2.4), Math.max(1, hm / 2.4)); }
      return new THREE.MeshLambertMaterial({ map: t2, color: 0x7d8a8f });
    }
    var fl = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 0.3, RL), botM);
    fl.position.set(0, -D - 0.15, 0); g.add(fl);
    [-1, 1].forEach(function (sd) {
      var w = new THREE.Mesh(new THREE.BoxGeometry(0.4, HY + 1, RL), brick(RL, HY));
      w.position.set(sd * HW, -D + (HY + 1) / 2, 0); g.add(w);
    });
    var back = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, HY + 1, 0.4), brick(HW * 2, HY));
    back.position.set(0, -D + (HY + 1) / 2, -RL / 2 + 0.2); g.add(back);
    var ceil = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 0.3, RL), new THREE.MeshLambertMaterial({ color: 0x1c2427 }));
    ceil.position.set(0, -D + HY, 0); g.add(ceil);
    var portal = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, HY, 0.7), brick(HW * 2, HY));
    portal.position.set(0, -D + HY / 2, RL / 2 - 6.5); g.add(portal);
    var pipeM = new THREE.MeshLambertMaterial({ color: 0x11171a });
    [-1, 1].forEach(function (sd) {
      [0.5, 2.4].forEach(function (py, kk) {
        var pm = new THREE.Mesh(new THREE.CylinderGeometry(kk ? 0.08 : 0.16, kk ? 0.08 : 0.16, RL - 2, 8), pipeM);
        pm.rotation.x = Math.PI / 2;
        pm.position.set(sd * (HW - 0.35), -D + py, 0); g.add(pm);
      });
    });
    for (var lz = -9; lz <= 5; lz += 4.6) {
      var lampB2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: 0xcffbf5 }));
      lampB2.position.set(0, -D + HY - 0.25, lz); g.add(lampB2);
      var lg2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x8ff2ea, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
      lg2.scale.set(5, 4, 1); lg2.position.set(0, -D + HY - 0.5, lz); g.add(lg2);
      var pd = new THREE.Mesh(new THREE.CircleGeometry(1.6 + rnd(), 14),
        new THREE.MeshPhongMaterial({ color: 0x26363a, shininess: 90, specular: 0x6f9ba0, transparent: true, opacity: 0.55 }));
      pd.rotation.x = -Math.PI / 2; pd.position.set((rnd() - 0.5) * 5, -D + 0.03, lz + 1.4); g.add(pd);
    }
    var STEPS = 22, RISE = D / STEPS, TREAD = 4.2 / STEPS;
    for (var st2 = 0; st2 < STEPS; st2++) {
      var sz2 = RL / 2 - 4.2 + st2 * TREAD + TREAD / 2;
      var sy2 = -D + RISE * (st2 + 1);
      var tr = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, TREAD * 1.05), new THREE.MeshPhongMaterial({ color: 0x1f2b30, shininess: 45 }));
      tr.position.set(0, sy2 - 0.14, sz2); g.add(tr);
      var rs = new THREE.Mesh(new THREE.BoxGeometry(5.4, RISE + 0.06, 0.06), new THREE.MeshLambertMaterial({ color: 0x1d272b }));
      rs.position.set(0, sy2 + RISE / 2 - 0.14, sz2 - TREAD / 2); g.add(rs);
    }
    [-1, 1].forEach(function (sd3) {
      var sw2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, D + 1.2, 4.4), brick(4.4, D));
      sw2.position.set(sd3 * 2.95, -D / 2 + 0.2, RL / 2 - 2.1); g.add(sw2);
      var cope = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 4.6), new THREE.MeshLambertMaterial({ color: 0x2a3438 }));
      cope.position.set(sd3 * 2.95, 0.15, RL / 2 - 2.1); g.add(cope);
    });
    var topGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xbff7f2, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    topGlow.scale.set(7, 6, 1); topGlow.position.set(0, -0.5, RL / 2 - 1.6); g.add(topGlow);
    h.mesh = g;
  }

  // ——— провал: прыжок или падение ———
  function startPitFall(p) {
    PIT_FALL = { p: p, out: { x: p.x + p.dir.x * 10.5, z: p.z + p.dir.z * 10.5 } };
    phase = 'pitfall'; phaseT = 0;
    yaw = Math.atan2(-p.dir.x, -p.dir.z);
    turnVel = 0;
    damage(15);
  }
  function roomLocal(x, z, p) {
    var dx = x - p.x, dz = z - p.z;
    return { f: dx * p.dir.x + dz * p.dir.z, l: -dx * p.dir.z + dz * p.dir.x };
  }

  // ——— корпус капсулы ———
  function capsTex() {
    if (!caps || !caps.material) return;
    var key = integrity > 60 ? 'ok' : (integrity > 30 ? 'dmg' : 'crit');
    if (!CAPTEX[key] || CAP_NAME === key) return;
    CAP_NAME = key;
    caps.material.map = CAPTEX[key];
    caps.material.needsUpdate = true;
  }
  function loadCaps() {
    var l = new THREE.TextureLoader();
    [['ok', 'capsule_hands.png'], ['dmg', 'capsule_hands_damaged.png'], ['crit', 'capsule_hands_critical.png']].forEach(function (p) {
      l.load('../assets/task07/' + p[1], function (t) {
        try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
        CAPTEX[p[0]] = t; capsTex();
      }, undefined, function () {});
    });
  }
  function hullSet(v) {
    integrity = Math.max(0, Math.min(100, Math.round(v)));
    if (elHull) {
      elHull.textContent = 'КОРПУС ' + integrity + '%';
      elHull.className = integrity <= 30 ? 'bad' : (integrity <= 60 ? 'warn' : '');
    }
    capsTex();
  }
  function damage(d) {
    hullSet(integrity - d);
    SHAKE = Math.max(SHAKE, 1.5);
    if (integrity <= 0) { hullSet(30); SHAKE = 2.2; }
    if (integrity <= 30) ensureHeal();
  }
  function ensureHeal() {
    if (integrity > 30) return;
    var need = Math.max(1, Math.min(6, Math.ceil((100 - integrity) / 10))), have = 0, i;
    for (i = 0; i < crystals.length; i++) if (crystals[i].heal && !crystals[i].got) have++;
    for (var k = PROG_I + 6; k < Math.min(TOUR.length - 2, PROG_I + 46) && have < need; k += 6) {
      var t = TOUR[k], d = tourDir(k);
      var cx = cellX(t.i) - d.z * 4.2, cz = cellZ(t.j) + d.x * 4.2;
      var g = crystalUnit(cx, 1.62, cz, 0.8, false);
      crystals.push({ x: cx, z: cz, mesh: g, got: false, heal: true });
      have++;
    }
    if (elCry) elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length;
  }

  // ——— обломки: падают по подходу бегуна, как в квесте ———
  function shatterAt(h) {
    h.shards = h.shards || [];
    for (var i = 0; i < h.shards.length; i++) {
      var sh = h.shards[i];
      sh.visible = true;
      sh.userData.vx = (rnd() - 0.5) * 9;
      sh.userData.vz = (rnd() - 0.5) * 9;
      sh.userData.vy = 2 + rnd() * 5;
      sh.position.set(h.x + (rnd() - 0.5) * 2.4, 0.6 + rnd() * 0.4, h.z + (rnd() - 0.5) * 2.4);
      sh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    }
  }
  function updateDebris(dt) {
    for (var i = 0; i < HAZARDS.length; i++) {
      var h = HAZARDS[i];
      if (h.type !== 'fall' || !h.pieces) continue;
      var dx = h.x - pos.x, dz = h.z - pos.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (h.state === undefined) h.state = 'idle';
      if (h.state === 'idle') {
        if (dist < 27) { h.state = 'fall'; h.t = 0; }
        else { for (var q0 = 0; q0 < h.pieces.length; q0++) h.pieces[q0].visible = false; }
      }
      if (h.state === 'fall') {
        h.t += dt;
        var k = Math.min(1, h.t / 0.9);
        for (var q = 0; q < h.pieces.length; q++) {
          var pc = h.pieces[q];
          pc.visible = true;
          pc.position.set(pc.userData.off * (1 - k * 0.3), 9.5 * (1 - k) * (1 - k) + 0.55, pc.userData.dl);
          pc.rotation.set(k * 3.1, k * 2.2, k * 1.4);
        }
        if (k >= 1) {
          h.state = 'impact'; h.t = 0;
          shatterAt(h);
          if (dist < 3.2) damage(15);
        }
      } else if (h.state === 'impact') {
        h.t += dt;
        for (var q2 = 0; q2 < h.pieces.length; q2++) h.pieces[q2].visible = false;
        for (var si = 0; si < (h.shards || []).length; si++) {
          var sh2 = h.shards[si];
          if (!sh2.visible) continue;
          sh2.userData.vy -= 18 * dt;
          sh2.position.x += sh2.userData.vx * dt;
          sh2.position.z += sh2.userData.vz * dt;
          sh2.position.y += sh2.userData.vy * dt;
          if (sh2.position.y < 0.12) { sh2.position.y = 0.12; sh2.userData.vy = 0; sh2.userData.vx *= 0.6; sh2.userData.vz *= 0.6; }
          sh2.rotation.x += dt * 4; sh2.rotation.z += dt * 3;
        }
        if (h.t > 1.6) {
          h.state = 'idle'; h.t = 0;
          for (var si2 = 0; si2 < (h.shards || []).length; si2++) h.shards[si2].visible = false;
        }
      }
    }
  }

  // ——— прогресс по маршруту и номер участка ———
  function tourProgress(x, z) {
    var lo = Math.max(0, PROG_I - 6), hi = Math.min(TOUR.length - 1, PROG_I + 14);
    var bd = 1e18, bi = PROG_I;
    for (var i = lo; i <= hi; i++) {
      var dx = x - cellX(TOUR[i].i), dz = z - cellZ(TOUR[i].j), d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; bi = i; }
    }
    if (bd < 30 * 30 && bi > PROG_I) PROG_I = bi;
    return PROG_I;
  }
  function sectionNow() {
    var s = 1;
    for (var k = 1; k < CHECK.length - 1; k++) if (PROG_I >= CHECK[k]) s = k + 1;
    return Math.min(SEC_COUNT, s);
  }

  // ——— главный цикл бегуна ———
  update = function (dt) {
    var i, k;
    var tgt = (keys.l ? 1 : 0) - (keys.r ? 1 : 0);
    turnVel += (tgt * TURN - turnVel) * Math.min(1, dt * 7);
    if (!tgt && Math.abs(turnVel) < 0.004) turnVel = 0;
    yaw += turnVel * dt;
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var mv = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
    var tz = tunnelZoneAt(pos.x, pos.z);

    if (phase === 'pitfall') {
      phaseT += dt;
      var kf = Math.min(1, phaseT / 0.9);
      viewY = -8.6 * kf * kf;
      if (phaseT > 1.35) {
        phase = 'run'; phaseT = 0; PIT_ROOM = { p: PIT_FALL.p };
        pos.x = PIT_FALL.p.x - PIT_FALL.p.dir.x * 11.0;
        pos.z = PIT_FALL.p.z - PIT_FALL.p.dir.z * 11.0;
        viewY = -8.6;
        yaw = Math.atan2(-PIT_FALL.p.dir.x, -PIT_FALL.p.dir.z);
        PIT_FALL = null;
      }
    } else if (phase === 'climb') {
      phaseT += dt;
      var kc = Math.min(1, phaseT / 1.2);
      viewY = -8.6 * (1 - kc);
      if (kc >= 1) {
        var q = PIT_ROOM.p;
        pos.x = q.x + q.dir.x * 10.5; pos.z = q.z + q.dir.z * 10.5;
        viewY = 0; phase = 'run'; phaseT = 0; PIT_ROOM = null; q.cool = 2.5;
      }
    } else if (mv !== 0 || PIT_ROOM) {
      if (mv !== 0) {
        var sp = mv > 0 ? SPEED : BACK;
        var nx = pos.x + fx * sp * dt * mv, nz = pos.z + fz * sp * dt * mv;
        if (PIT_ROOM) {
          var q2 = PIT_ROOM.p, loc = roomLocal(nx, nz, q2);
          loc.f = clamp(loc.f, -12.4, 12.4); loc.l = clamp(loc.l, -4.3, 4.3);
          pos.x = q2.x + q2.dir.x * loc.f - q2.dir.z * loc.l;
          pos.z = q2.z + q2.dir.z * loc.f + q2.dir.x * loc.l;
          tMove += dt;
        } else if (tz) {
          var sN = clamp(tS(tz.t, nx, nz), 2.6, 52.4), acN = clamp(tAC(tz.t, nx, nz), -2.1, 2.1);
          pos.x = tz.t.horiz ? tz.t.s0 + sN : tz.t.cside + acN;
          pos.z = tz.t.horiz ? tz.t.cside + acN : tz.t.s0 + sN;
          tMove += dt;
        } else {
          if (walkable(nx, pos.z)) pos.x = nx;
          if (walkable(pos.x, nz)) pos.z = nz;
          tMove += dt;
        }
      }
      if (PIT_ROOM) {
        var loc2 = roomLocal(pos.x, pos.z, PIT_ROOM.p);
        if (loc2.f > 11.0) { phase = 'climb'; phaseT = 0; }
      } else {
        for (i = 0; i < PITS.length; i++) {
          var p2 = PITS[i];
          if (p2.cool > 0) { p2.cool -= dt; continue; }
          var loc3 = roomLocal(pos.x, pos.z, p2);
          var ahead3 = -loc3.f;
          if (ahead3 > -1 && ahead3 < 16 && Math.abs(loc3.l) < 9 && jumpT > 0.04) {
            pos.x = p2.x + p2.dir.x * 12; pos.z = p2.z + p2.dir.z * 12;
            p2.cool = 1.6; jumpT = Math.max(jumpT, 0.4);
            break;
          }
          if (Math.abs(loc3.f) < 6.2 && Math.abs(loc3.l) < 6.2) { startPitFall(p2); break; }
        }
      }
    }

    if (keys.j && jumpT <= 0) jumpT = 0.9;
    if (keys.d && duckT <= 0) duckT = 0.75;
    jumpT = Math.max(0, jumpT - dt); duckT = Math.max(0, duckT - dt);
    var jumpK = jumpT > 0 ? Math.sin(Math.PI * (1 - jumpT / 0.9)) : 0;
    var duckK = duckT > 0 ? Math.sin(Math.PI * (1 - duckT / 0.75)) : 0;
    var bob = mv !== 0 ? Math.sin(tMove * 8.2) * 0.035 : 0;
    var tz2 = tunnelZoneAt(pos.x, pos.z);
    var gY = PIT_ROOM ? -8.6 : (tz2 ? tz2.y : 0);
    if (phase === 'run') {
      if (gY < viewY - 1.2) viewY += (gY - viewY) * Math.min(1, dt * 4.2);
      else if (Math.abs(gY - viewY) > 0.02) viewY += (gY - viewY) * Math.min(1, dt * 6);
      else viewY = gY;
    }
    var eye = viewY + EYE + bob + jumpK * 1.6 - duckK * 0.9;
    if (SHAKE > 0) {
      SHAKE = Math.max(0, SHAKE - dt * 1.8);
      eye += Math.sin(performance.now() / 21) * 0.1 * SHAKE;
    }
    camera.position.set(pos.x, eye, pos.z);
    var pitch = tz2 ? (Math.abs(tz2.y) > 0.2 ? 3.4 : 1.6) : 0.35;
    camera.lookAt(pos.x + fx * 22, eye - pitch + bob * 0.3 - jumpK * 0.9, pos.z + fz * 22);

    if (DOT) {
      DOT.position.set(pos.x, 0, pos.z); DOT.rotation.y = yaw;
      var back = keys.b && !keys.f, ar = DOT.userData.arrow;
      if (ar) {
        ar.position.z = back ? 10 : -10;
        ar.rotation.set(-Math.PI / 2, 0, back ? Math.PI : 0);
      }
    }
    if (RUNNER_MIXER) { RUNNER_MIXER.update(dt); for (var ra = 0; ra < RUNNER_ARMS.length; ra++) RUNNER_ARMS[ra].b.quaternion.copy(RUNNER_ARMS[ra].q); }
    trailT += dt;
    if (trailT > 0.18 && trailGeo) {
      trailT = 0;
      TRAIL_PTS.push(pos.x, 0.42, pos.z);
      if (TRAIL_PTS.length > 240 * 3) TRAIL_PTS.splice(0, 3);
      for (var ti = 0; ti < TRAIL_PTS.length; ti++) trailArr[ti] = TRAIL_PTS[ti];
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.setDrawRange(0, TRAIL_PTS.length / 3);
    }
    updateRoute();
    updateDebris(dt);

    for (i = 0; i < crystals.length; i++) {
      var c = crystals[i];
      if (c.got) continue;
      var dx2 = c.x - pos.x, dz2 = c.z - pos.z;
      if (dx2 * dx2 + dz2 * dz2 < 2.6 * 2.6) {
        c.got = true; collected++;
        c.mesh.visible = false;
        if (c.extras) c.extras.forEach(function (e) { e.visible = false; });
        if (c.mark) c.mark.visible = false;
        if (c.glow) c.glow.visible = false;
        if (c.beam) c.beam.visible = false;
        hullSet(integrity + 10);
        elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length;
      }
    }
    if (SPIDER_ROOMS.length && window.__spiders3d) {
      for (var ssi = 0; ssi < SPIDER_ROOMS.length; ssi++) {
        var sr = SPIDER_ROOMS[ssi], w = window.__spiders3d[ssi];
        if (!w) continue;
        var srx2 = sr.x !== undefined ? sr.x : cellX(sr.i);
        var srz2 = sr.z !== undefined ? sr.z : cellZ(sr.j);
        var sdx = pos.x - srx2, sdz = pos.z - srz2;
        var sdist = Math.sqrt(sdx * sdx + sdz * sdz);
        var sod = sr.sd ? { dx: sr.sd.x, dz: sr.sd.z } : openDirOf(sr.i, sr.j);
        if (w.userData.lungeT > 0) {
          w.userData.lungeT -= dt;
          var lk = Math.sin(Math.PI * (1 - Math.max(0, w.userData.lungeT) / 0.45));
          w.position.x = w.userData.base.x + sdx * 0.22 * lk;
          w.position.z = w.userData.base.z + sdz * 0.22 * lk;
          w.position.y = -0.35 + lk * 1.1;
          w.rotation.y = Math.atan2(sdx, sdz);
        } else if (sdist < 6.5 && caughtT <= 0) {
          caughtT = 2.6; w.userData.lungeT = 0.45;
          pos.x = srx2 + sod.dx * 12.5; pos.z = srz2 + sod.dz * 12.5;
          yaw = Math.atan2(-sod.dx, -sod.dz); jumpT = 0; duckT = 0; turnVel = 0;
          damage(10);
        } else if (sdist < 9.5 && w.userData.base) {
          w.position.x = w.userData.base.x + sdx * 0.10;
          w.position.z = w.userData.base.z + sdz * 0.10;
          w.position.y = -0.35;
          w.rotation.y = Math.atan2(sdx, sdz);
        } else if (w.userData.base) {
          w.position.x = w.userData.base.x; w.position.z = w.userData.base.z; w.position.y = -0.35;
        }
      }
    }
    caughtT = Math.max(0, caughtT - dt);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0 && elMsg) elMsg.classList.remove('show'); }

    tourProgress(pos.x, pos.z);
    var sn = sectionNow();
    if (sn !== SECT_NO) SECT_NO = sn;
    if (!WIN && elSec && elSec.textContent !== 'УЧАСТОК ' + SECT_NO + ' ИЗ 10') {
      elSec.textContent = 'УЧАСТОК ' + SECT_NO + ' ИЗ 10';
    }

    var ddz = pos.z - (cellZ(LAB.j) - ROAD / 2);
    if (!WIN && pos.x * pos.x + ddz * ddz < 8 * 8) {
      WIN = true; doorOpen = true;
      if (elSec) elSec.textContent = 'ФИНИШ';
      fadeFlash();
    }
    if (doorOpen && DOOR) DOOR.position.y = Math.min(9, DOOR.position.y + dt * 2.4);
  };

  window.__maze = {
    z: function () { return mapZoom; },
    zoom: function (z, tx, tz) { if (typeof z === 'number') mapZoom = z; if (typeof tx === 'number') mapTX = tx; if (typeof tz === 'number') mapTZ = tz; applyMapCam(); },
    pos: function (x, z, y) { pos.x = x; pos.z = z; if (typeof y === 'number') yaw = y; },
    view: function (v) { VIEW = v; SPLIT = (v === 'split'); document.body.classList.toggle('map', v === 'map'); },
    keys: function () { return keys; },
    frames: function () { return FRAMES; },
    press: function (k, v) { keys[k] = v ? 1 : 0; },
    step: function (dt) { update(dt || 0.016); render(); },
    fast: function (n, dt) { for (var i = 0; i < (n || 1); i++) update(dt || 0.05); return { x: pos.x, z: pos.z, hull: integrity, sect: SECT_NO, prog: PROG_I, win: WIN, phase: phase }; },
    reset: function () {
      pos.x = cellX(START.i); pos.z = cellZ(START.j); yaw = 0; PROG_I = 0; SECT_NO = 1;
      phase = 'run'; PIT_ROOM = null; PIT_FALL = null; viewY = 0; SHAKE = 0; collected = 0; WIN = false; doorOpen = false;
      hullSet(100); elCry.textContent = 'КРИСТАЛЛЫ 0 / ' + crystals.length;
      for (var i = 0; i < HAZARDS.length; i++) { HAZARDS[i].done = false; HAZARDS[i].cool = 0; }
      for (var p2 = 0; p2 < PITS.length; p2++) PITS[p2].cool = 0;
      return this.hull();
    },
    hull: function () { return { hull: integrity, sect: SECT_NO, prog: PROG_I, win: WIN, phase: phase, crystals: collected, total: crystals.length, cap: CAP_NAME, door: doorOpen }; },
    route: function () { return PATH.map(function (p) { return [p.i, p.j]; }); },
    pathLine: function (on) {
      if (!window.__pline) {
        var g = new THREE.Group();
        var mat = new THREE.MeshBasicMaterial({ color: 0x3df0e2, depthTest: false, transparent: true, opacity: 0.95 });
        for (var i = 0; i < PATH.length; i++) {
          var cell1 = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 3), mat);
          cell1.position.set(cellX(PATH[i].i), 0.55, cellZ(PATH[i].j));
          cell1.renderOrder = 40;
          g.add(cell1);
          if (i > 0) {
            var dxs = cellX(PATH[i].i) - cellX(PATH[i - 1].i);
            var dzs = cellZ(PATH[i].j) - cellZ(PATH[i - 1].j);
            var seg = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(dxs) || 3.4, 0.6, Math.abs(dzs) || 3.4), mat);
            seg.position.set(cellX(PATH[i].i) - dxs / 2, 0.55, cellZ(PATH[i].j) - dzs / 2);
            seg.renderOrder = 40;
            g.add(seg);
          }
        }
        window.__pline = g;
      }
      window.__pline.visible = on !== false;
      if (!window.__pline.parent) MARKERS.add(window.__pline);
      return PATH.length;
    },
    open: function (i, j, di, dj) {
      if (di === 1) return !!openE[i][j];
      if (dj === 1) return !!openN[i][j + 1];
      return null;
    },
    again: function () { return window.__againInfo || null; },
    rects: function (x, z) {
      var out = [];
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        if (Math.abs(x - r.x) < r.hx + 0.5 && Math.abs(z - r.z) < r.hz + 0.5) out.push(r);
      }
      return out;
    },
    sroom: function (k) {
      var r = SPIDER_ROOMS[k]; if (!r) return null;
      var od = openDirOf(r.i, r.j);
      pos.x = cellX(r.i) + od.dx * 8.0; pos.z = cellZ(r.j) + od.dz * 8.0;
      yaw = Math.atan2(od.dx, od.dz);
      return { i: r.i, j: r.j, od: od };
    },
    room: function (k) {
      var r = rooms[k]; if (!r) return null;
      var od = openDirOf(r.i, r.j);
      pos.x = cellX(r.i) + od.dx * 8.0; pos.z = cellZ(r.j) + od.dz * 8.0;
      yaw = Math.atan2(od.dx, od.dz);
      return { i: r.i, j: r.j, od: od };
    },
    cryinfo: function () { var c = crystals[0]; var wp = new THREE.Vector3(); if (c && c.mesh) c.mesh.getWorldPosition(wp); return { vis: c && c.mesh ? c.mesh.visible : null, got: c && c.got, x: c && c.x, z: c && c.z, wp: [wp.x, wp.y, wp.z], cam: [camera.position.x, camera.position.y, camera.position.z], yaw: yaw }; },
    give: function () { for (var gi = 0; gi < crystals.length; gi++) { var gc = crystals[gi]; if (gc.got) continue; gc.got = true; collected++; gc.mesh.visible = false; if (gc.extras) gc.extras.forEach(function (e) { e.visible = false; }); if (gc.mark) gc.mark.visible = false; if (gc.glow) gc.glow.visible = false; if (gc.beam) gc.beam.visible = false; } elCry.textContent = 'КРИСТАЛЛЫ ' + collected + ' / ' + crystals.length; return collected; },
    state: function () { return { x: pos.x, z: pos.z, yaw: yaw, view: VIEW, tunnel: (function(){ var z0=tunnelZoneAt(pos.x,pos.z); return z0 ? {s: Math.round(z0.s), y: +z0.y.toFixed(2)} : null; })(), rooms: rooms.length, collected: collected, total: crystals.length, path: PATH.length, route: PATH.map(function (p) { return [p.i, p.j]; }), crystals: crystals.map(function (c) { return [Math.round(c.x), Math.round(c.z), c.got ? 1 : 0]; }) }; }
  };

  loadAll(function () { try { start(); } catch (e) { note.textContent = 'Сбой: ' + e.message; if (window.console) console.error(e); } });
})();
