/* УЛИЦА — проба качества. Отдельная страница, к квесту не подключена. */
(function () {
  'use strict';
  window.onerror = function (m, src, line) { var n = document.getElementById('note'); if (n) { n.classList.remove('hide'); n.textContent = 'Сбой: ' + m + ' строка ' + line; } };
  var canvas = document.getElementById('c');
  var note = document.getElementById('note');
  var bar = document.getElementById('bar');
  var renderer, scene, camera, clock;
  var seed = 424242;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  var TEX = {}, MAT = {}, GLOW;
  var VIEWS = [
    { p: [0, 1.75, 8], t: [0, 2.0, -40] },
    { p: [-3.2, 1.75, -28], t: [8.5, 3.2, -46] },
    { p: [-2, 1.75, -66], t: [-30, 2.2, -68] },
    { p: [3.5, 1.75, -44], t: [10.5, 10.0, -47] }
  ];

  function tex(path, rep) {
    var t = new THREE.TextureLoader().load(path, function (x) { try { x.encoding = THREE.sRGBEncoding; } catch (e) {} });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rep) t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 8;
    return t;
  }
  function lam(color, map) { return new THREE.MeshLambertMaterial({ color: color, map: map || null }); }
  function phong(color, map, sh, sp) { return new THREE.MeshPhongMaterial({ color: color, map: map || null, shininess: sh || 20, specular: sp || 0x444444 }); }


  // фасад рисуется процедурно: ровная сетка окон, панели, часть окон светится
  function facadeTexture(w, h) {
    var pal = ['#283237', '#2b353a', '#303a3e', '#252f34', '#2e383c'];
    var wall = pal[Math.floor(Math.random() * pal.length)];
    var stair = Math.random() < 0.4;
    var base = 0.0, floorH = 3.0, colW = 2.5 + Math.random() * 1.0;
    var cols = Math.max(2, Math.round(w / colW));
    var floors = Math.max(2, Math.floor((h - base) / floorH));
    var cell = 96;
    var cw = cols * cell;
    var basePx = Math.round(cell * base / floorH);
    var chh = floors * cell + basePx;
    var cv = document.createElement('canvas');
    cv.width = cw; cv.height = chh;
    var g = cv.getContext('2d');
    var ev = document.createElement('canvas'); ev.width = cw; ev.height = chh;
    var ge = ev.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, cw, chh);
    // стена
    g.fillStyle = wall; g.fillRect(0, 0, cw, chh);
    for (var i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.02 + Math.random() * 0.05).toFixed(3) + ')';
      g.fillRect(Math.random() * cw, Math.random() * chh, Math.random() * 26, Math.random() * 5);
    }
    for (var i2 = 0; i2 < 40; i2++) {
      g.fillStyle = 'rgba(255,255,255,0.025)';
      g.fillRect(Math.random() * cw, Math.random() * chh, Math.random() * 20, Math.random() * 3);
    }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, chh - basePx); g.lineTo(cw, chh - basePx); g.stroke();
    // швы панелей
    for (var f = 0; f <= floors; f++) {
      var y = chh - basePx - f * cell;
      g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke();
    }
    for (var c = 0; c <= cols; c++) {
      var x = c * cell;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, chh - basePx); g.stroke();
    }
    // окна: часть замурована бетоном, часть светится, редкие — аномальные
    for (var fl = 0; fl < floors; fl++) {
      for (var cl = 0; cl < cols; cl++) {
        var ox = cl * cell, oy = chh - basePx - (fl + 1) * cell;
        var wx = ox + cell * 0.22, wy = oy + cell * 0.19;
        var ww = cell * 0.56, wh = cell * 0.54;
        var roll = Math.random();
        var brick = roll < 0.12;
        var part = !brick && roll < 0.18;
        var anom = !brick && !part && roll > 0.94;
        var lit = !brick && !part && !anom && roll > 0.5;
        if (anom) {
          var halo = g.createRadialGradient(wx + ww / 2, wy + wh / 2, ww * 0.2, wx + ww / 2, wy + wh / 2, ww * 1.5);
          halo.addColorStop(0, 'rgba(55,235,220,0.32)');
          halo.addColorStop(1, 'rgba(55,235,220,0)');
          g.fillStyle = halo; g.fillRect(wx - ww, wy - wh, ww * 3, wh * 3);
        }
        g.fillStyle = '#141b1e'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
        g.fillStyle = '#3f4c51'; g.fillRect(wx, wy, ww, wh);
        if (brick || part) {
          var fill = brick ? wh - 6 : (wh - 6) * 0.62;
          g.fillStyle = '#3a4449'; g.fillRect(wx + 3, wy + 3 + (wh - 6 - fill), ww - 6, fill);
          for (var mot = 0; mot < 9; mot++) {
            g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.05)';
            g.fillRect(wx + 3 + Math.random() * (ww - 9), wy + 3 + (wh - 6 - fill) + Math.random() * fill, 2 + Math.random() * 5, 1 + Math.random() * 3);
          }
          g.strokeStyle = 'rgba(10,14,16,.75)'; g.lineWidth = 2;
          g.strokeRect(wx + 3, wy + 3 + (wh - 6 - fill), ww - 6, fill);
          g.fillStyle = '#2b343a';
          for (var mLine = 1; mLine < 4; mLine++) {
            var my = wy + 3 + (wh - 6 - fill) + fill * mLine / 4;
            g.fillRect(wx + 3, my, ww - 6, 1.5);
          }
          if (Math.random() < 0.4) {
            var cx = wx + ww * (0.3 + Math.random() * 0.4);
            g.strokeStyle = 'rgba(70,240,225,.5)'; g.lineWidth = 1;
            g.beginPath(); g.moveTo(cx, wy + 4); g.lineTo(cx + 2, wy + 11); g.lineTo(cx - 1, wy + 17); g.stroke();
            ge.strokeStyle = 'rgba(90,245,230,.75)'; ge.lineWidth = 1;
            ge.beginPath(); ge.moveTo(cx, wy + 4); ge.lineTo(cx + 2, wy + 11); ge.lineTo(cx - 1, wy + 17); ge.stroke();
          }
          if (part) { g.fillStyle = '#081315'; g.fillRect(wx + 3, wy + 3, ww - 6, (wh - 6) * 0.38); }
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
          ge.fillStyle = '#ffffff'; ge.fillRect(wx + 3, wy + 3, ww - 6, 3);
          if (anom) {
            var halo2 = ge.createRadialGradient(wx + ww / 2, wy + wh / 2, ww * 0.2, wx + ww / 2, wy + wh / 2, ww * 1.3);
            halo2.addColorStop(0, 'rgba(70,235,220,0.5)');
            halo2.addColorStop(1, 'rgba(70,235,220,0)');
            ge.fillStyle = halo2; ge.fillRect(wx - ww, wy - wh, ww * 3, wh * 3);
          }
        }
        if (!lit && !anom) {
          g.fillStyle = 'rgba(70,210,200,.12)'; g.fillRect(wx + 5, wy + 4, 3, wh * 0.5);
        }
        g.strokeStyle = 'rgba(80,230,215,.35)'; g.lineWidth = 1;
        g.strokeRect(wx + 3.5, wy + 3.5, ww - 7, wh - 7);
        g.fillStyle = '#4b595e';
        g.fillRect(wx + ww / 2 - 1, wy + 3, 2, wh - 6);
        g.fillRect(wx + 3, wy + wh / 2 - 1, ww - 6, 2);
        g.fillStyle = '#46525a'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
        if (Math.random() < 0.12) {
          g.fillStyle = '#3f4a4e';
          g.fillRect(wx + ww * 0.08, wy + wh + 9, ww * 0.3, wh * 0.2);
        }
      }
    }

    // застеклённая лестничная клетка
    if (stair) {
      var mid = Math.floor(cols / 2);
      var sx0 = mid * cell + cell * 0.40, sw = cell * 0.20;
      g.fillStyle = '#0a2a28'; g.fillRect(sx0, 0, sw, chh);
      for (var sf = 0; sf < floors; sf++) {
        var sy = chh - (sf + 1) * cell + cell * 0.24;
        g.fillStyle = '#1fbfae'; g.fillRect(sx0 + 2, sy, sw - 4, cell * 0.46);
        ge.fillStyle = '#1fbfae'; ge.fillRect(sx0 + 2, sy, sw - 4, cell * 0.46);
        g.fillStyle = '#0f5b53'; g.fillRect(sx0 + 2, sy + cell * 0.22, sw - 4, 2);
      }
    }
    var t = new THREE.CanvasTexture(cv);
    t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    var e = new THREE.CanvasTexture(ev);
    e.anisotropy = 4; e.wrapS = e.wrapT = THREE.ClampToEdgeWrapping;
    return { m: t, e: e };
  }

  function facadeMat(w, h) {
    var f = facadeTexture(w, h);
    return new THREE.MeshLambertMaterial({ map: f.m, emissive: 0x0f9c8e, emissiveMap: f.e, emissiveIntensity: 0.55 });
  }

  function faceMat(tex, w, h, tint) {
    var key = 'f_' + tex.uuid + '_' + Math.round(w) + '_' + Math.round(h);
    if (MAT[key]) return MAT[key];
    var t = tex.clone(); t.needsUpdate = true;
    var m = new THREE.MeshLambertMaterial({ map: t, color: tint || 0xa8b1b4, emissive: 0x0d2a29, emissiveMap: t, emissiveIntensity: 0.9 });
    MAT[key] = m;
    m.userData = { tex: t, w: w, h: h };
    return m;
  }
  function applyFaceUV(m) {
    var u = m.userData, t = u.tex;
    var iw = (t.image && t.image.width) || 232, ih = (t.image && t.image.height) || 512; if (!t.image) return;
    var tileW = 5.6, tileH = tileW * ih / iw;
    var cols = Math.max(1, Math.round(u.w / tileW));
    var rows = Math.max(1, Math.round(u.h / tileH));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(cols, rows);
    t.anisotropy = 8;
    try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    t.needsUpdate = true;
  }

  function box(x, y, z, sx, sy, sz, m, ry) {
    var b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    b.position.set(x, y, z);
    if (ry) b.rotation.y = ry;
    scene.add(b);
    return b;
  }
  function plane(x, y, z, sx, sy, m, ry) {
    var p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), m);
    p.position.set(x, y, z);
    if (ry !== undefined) p.rotation.y = ry;
    scene.add(p);
    return p;
  }
  function cyl(x, y, z, r, h, m) {
    var c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m);
    c.position.set(x, y, z); scene.add(c); return c;
  }

  var WALK_TEX = null;
  function walkTexture() {
    var s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d');
    g.fillStyle = '#5c696d'; g.fillRect(0, 0, s, s);
    for (var y = 0; y < s; y += 32) for (var x = 0; x < s; x += 32) {
      var v = 78 + Math.floor(Math.random() * 22);
      g.fillStyle = 'rgb(' + v + ',' + (v + 7) + ',' + (v + 9) + ')';
      g.fillRect(x + 1, y + 1, 30, 30);
      g.fillStyle = 'rgba(20,30,34,.30)'; g.fillRect(x, y, 32, 2); g.fillRect(x, y, 2, 32);
    }
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 18); try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    return t;
  }
  function signTexture(text) {
    var w = 512, h = 128, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.fillStyle = '#0a1a1c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(48,229,220,.55)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#6ff7ec'; g.font = '700 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
    var t = new THREE.CanvasTexture(cv); try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    return t;
  }
  function glowTexture() {
    var s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var g = cv.getContext('2d'), rg = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    rg.addColorStop(0, 'rgba(220,255,250,.95)'); rg.addColorStop(.3, 'rgba(80,235,225,.45)');
    rg.addColorStop(1, 'rgba(20,120,120,0)');
    g.fillStyle = rg; g.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(cv);
  }

  // ——— дом ———
  function building(sideX, facing, zc, w, h, d, tex, tint) {
    var relief = rnd() < 0.45 ? (0.2 + rnd() * 0.7) : 0;
    var front = front + facing * relief;
    var bodyX = front - facing * d / 2;
    var sideM = facadeMat(d, h);
    var body = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), [sideM, sideM, MAT.roof, MAT.concrete, sideM, sideM]);
    body.position.set(bodyX, h / 2, zc); scene.add(body);
    // фасад от земли, без цоколя
    var m = facadeMat(w, h);
    var ry = facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    var f = plane(front + facing * 0.03, h / 2, zc, w, h, m, ry);
    // подъезд: дверь, рама, козырёк, лампа
    var dz = zc;
    box(front + facing * 0.05, 1.10, dz, 0.05, 2.20, 1.50, MAT.dark);
    box(front + facing * 0.07, 1.08, dz, 0.05, 2.15, 1.35, MAT.door);
    box(front + facing * 0.09, 1.12, dz - 0.76, 0.08, 2.30, 0.09, MAT.metal);
    box(front + facing * 0.09, 1.12, dz + 0.76, 0.08, 2.30, 0.09, MAT.metal);
    box(front + facing * 0.09, 2.26, dz, 0.08, 0.09, 1.60, MAT.metal);
    box(front + facing * 0.55, 2.55, dz, 1.05, 0.10, 2.20, MAT.concrete);
    box(front + facing * 0.08, 2.38, dz, 0.05, 0.07, 0.40, MAT.warmHead);
    // балконы: 2 колонки, этажи выше цоколя
    var floors = Math.max(2, Math.floor((h - 4) / 3.05));
    var cols = [zc - w * 0.24, zc + w * 0.24];
    for (var c = 0; c < cols.length; c++) {
      for (var fl = 1; fl < floors; fl++) {
        var y = 4 + fl * 3.02;
        if (y + 1.2 > h) break;
        box(front + facing * 0.5, y, cols[c], 0.95, 0.12, 2.5, MAT.balcony);
        for (var bb = 0; bb < 6; bb++) box(front + facing * 1.0, y + 0.48, cols[c] - 1.05 + bb * 0.42, 0.04, 0.90, 0.04, MAT.metal);
        box(front + facing * 1.0, y + 0.98, cols[c], 0.10, 0.06, 2.6, MAT.metal);
        box(front + facing * 0.5, y + 0.48, cols[c] - 1.22, 0.95, 0.90, 0.04, MAT.metal);
        box(front + facing * 0.5, y + 0.48, cols[c] + 1.22, 0.95, 0.90, 0.04, MAT.metal);
      }
    }
    // кондиционеры
    for (var k = 0; k < 2; k++) {
      if (rnd() < 0.5) {
        var ay = 5.2 + Math.floor(rnd() * (floors - 1)) * 3.02;
        box(front + facing * 0.55, ay, zc + (rnd() - 0.5) * (w - 3), 0.55, 0.5, 0.85, MAT.ac);
      }
    }
    // труба по краю
    cyl(front + facing * 0.22, h / 2, zc - w / 2 + 0.4, 0.07, h, MAT.pipe);
    // крыша
    box(bodyX, h + 0.4, zc, d, 0.8, 0.28, MAT.concrete);
    box(front - facing * d / 2, h + 0.4, zc - w / 2, d, 0.8, 0.28, MAT.concrete);
    box(front - facing * d / 2, h + 0.4, zc + w / 2, d, 0.8, 0.28, MAT.concrete);
    box(bodyX, h + 0.4, zc, 0.28, 0.8, w, MAT.concrete);
    box(front - facing * (d / 2), h + 0.4, zc, 0.28, 0.8, w, MAT.concrete);
    box(bodyX + rnd() * 3 - 1.5, h + 1.1, zc + rnd() * 4 - 2, 2.6, 1.4, 2.0, MAT.roof);
    box(bodyX + 1.2, h + 1.6, zc - 2.0, 0.9, 0.7, 0.7, MAT.metal);
    if (rnd() < 0.4) cyl(bodyX - 2.0, h + 2.4, zc + 1.2, 0.05, 3.2, MAT.metal);
  }

  function row(sideX, facing, z0, z1) {
    var z = z0;
    var facades = [TEX.f1, TEX.f2, TEX.f3];
    var tints = [0x8e989b, 0x879194, 0x99a3a6];
    var n = 0;
    while (z > z1) {
      var w = 13 + rnd() * 5;
      if (z - w < z1 + 8) w = Math.max(9, z - z1);
      var h = 18 + Math.floor(rnd() * 4) * 3;   // 18..27
      if (rnd() < 0.25) h += 4;
      var d = 12 + rnd() * 4;
      var i = n % 3;
      building(sideX, facing, z - w / 2, w, h, d, facades[i], tints[i]);
      z -= w;
      n++;
    }
  }


  function rowX(zFront, facing, x0, x1) {
    var x = x0;
    var facades = [TEX.f1, TEX.f2, TEX.f3];
    var n = 0;
    while (x < x1) {
      var w = 13 + rnd() * 5;
      if (x + w > x1 - 6) w = Math.max(9, x1 - x);
      var h = 18 + Math.floor(rnd() * 4) * 3;
      var d = 12 + rnd() * 4;
      var tex = facades[n % 3];
      var bodyZ = zFront - facing * d / 2;
      var sideM = facadeMat(d, h);
      var body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideM, sideM, MAT.roof, MAT.concrete, sideM, sideM]);
      body.position.set(x + w / 2, h / 2, bodyZ); scene.add(body);
      var m = facadeMat(w, h);
      var ry = facing > 0 ? 0 : Math.PI;
      plane(x + w / 2, h / 2, zFront + facing * 0.03, w, h, m, ry);
      var dz2 = x + w / 2;
      box(dz2, 1.10, zFront + facing * 0.05, 1.50, 2.20, 0.05, MAT.dark);
      box(dz2, 1.08, zFront + facing * 0.07, 1.35, 2.15, 0.05, MAT.door);
      box(dz2 - 0.76, 1.12, zFront + facing * 0.09, 0.09, 2.30, 0.08, MAT.metal);
      box(dz2 + 0.76, 1.12, zFront + facing * 0.09, 0.09, 2.30, 0.08, MAT.metal);
      box(dz2, 2.26, zFront + facing * 0.09, 1.60, 0.09, 0.08, MAT.metal);
      box(dz2, 2.55, zFront + facing * 0.55, 2.20, 0.10, 1.05, MAT.concrete);
      box(dz2, 2.38, zFront + facing * 0.08, 0.40, 0.07, 0.05, MAT.warmHead);
      box(x + w / 2, h + 0.4, zFront - facing * d / 2, w, 0.8, 0.28, MAT.concrete);
      x += w;
      n++;
    }
  }
  function farRow() {
    var x = -34;
    var facades = [TEX.f1, TEX.f2, TEX.f3];
    while (x < 34) {
      var w = 14 + rnd() * 4;
      var h = 18 + Math.floor(rnd() * 4) * 3;
      var d = 13;
      box(x + w / 2, h / 2, -75 - d / 2, w, h, d, MAT.concrete);
      var m = faceMat(facades[Math.floor(rnd() * 3)], w, h, 0xa8b1b4);
      plane(x + w / 2, h / 2, -74.97, w, h, m, 0);
      x += w + 1.6;
    }
  }

  function lamp(x, z, warm) {
    var pole = cyl(x, 3.6, z, 0.09, 7.2, MAT.metal);
    var arm = box(x + (x < 0 ? 1.2 : -1.2), 7.0, z, 2.4, 0.09, 0.09, MAT.metal);
    var lx = x + (x < 0 ? 2.3 : -2.3);
    box(lx, 6.9, z, 0.36, 0.12, 0.20, warm ? MAT.warm : MAT.lampHead);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: MAT.glowMap, color: warm ? 0xffb066 : 0xbdf6f0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    sp.scale.set(3.8, 3.8, 1); sp.position.set(lx, 6.85, z); scene.add(sp);
    if (warm) {
      var p = new THREE.PointLight(0xffb066, 0.8, 26); p.position.set(lx, 6.4, z); scene.add(p);
    }
  }



  function glowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(150,255,244,0.95)');
    gr.addColorStop(0.35, 'rgba(50,220,205,0.45)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }


  function anomalySpot(x, y, z, s) {
    var cm = new THREE.MeshBasicMaterial({ color: 0x5ffff1 });
    for (var i = 0; i < 5; i++) {
      var h = (0.45 + Math.random() * 0.7) * s;
      var c = new THREE.Mesh(new THREE.ConeGeometry((0.09 + Math.random() * 0.08) * s, h, 4), cm);
      c.position.set(x + (Math.random() - 0.5) * 0.6 * s, y + h / 2, z + (Math.random() - 0.5) * 0.6 * s);
      c.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 3.14, (Math.random() - 0.5) * 0.6);
      scene.add(c);
    }
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x2fd7c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }));
    sp.scale.set(2.6 * s, 2.6 * s, 1); sp.position.set(x, y + 0.45 * s, z); scene.add(sp);
    var l = new THREE.PointLight(0x2fd7c9, 0.7, 9 * s); l.position.set(x, y + 0.4 * s, z); scene.add(l);
  }
  function vein(x, y, z, h, side) {
    var vm = new THREE.MeshBasicMaterial({ color: 0x3fe8da });
    for (var i = 0; i < 3; i++) {
      var seg = new THREE.Mesh(new THREE.BoxGeometry(0.028, h * 0.4, 0.02), vm);
      seg.position.set(x + (i - 1) * 0.05 * side, y + i * h * 0.3, z + (i - 1) * 0.04);
      seg.rotation.z = (i - 1) * 0.22;
      scene.add(seg);
    }
  }

  function anomalyNest(x, z, s) {
    var base = new THREE.Mesh(new THREE.CircleGeometry(1.7 * s, 24), new THREE.MeshBasicMaterial({ color: 0x061212 }));
    base.rotation.x = -Math.PI / 2; base.position.set(x, 0.17, z); scene.add(base);
    var cm = new THREE.MeshBasicMaterial({ color: 0x66fff2 });
    for (var i = 0; i < 11; i++) {
      var h = (0.3 + Math.random() * 1.2) * s;
      var c = new THREE.Mesh(new THREE.ConeGeometry((0.07 + Math.random() * 0.11) * s, h, 4), cm);
      var ang = Math.random() * 6.28, rad = Math.random() * 0.85 * s;
      c.position.set(x + Math.cos(ang) * rad, h / 2, z + Math.sin(ang) * rad);
      c.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * 3.14, (Math.random() - 0.5) * 0.7);
      scene.add(c);
    }
    var big = new THREE.Mesh(new THREE.ConeGeometry(0.2 * s, 1.9 * s, 5), cm);
    big.position.set(x, 0.95 * s, z); big.rotation.z = 0.08; scene.add(big);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x2fd7c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    sp.scale.set(4.4 * s, 4.4 * s, 1); sp.position.set(x, 0.9 * s, z); scene.add(sp);
    var l = new THREE.PointLight(0x2fd7c9, 1.1, 12 * s); l.position.set(x, 0.9 * s, z); scene.add(l);
  }

  function tealPool(x, z, sx, sz, op) {
    var m = new THREE.MeshBasicMaterial({ map: GLOW, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x2fd7c9, opacity: op });
    var p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), m);
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.055, z); scene.add(p);
  }

  function bench(x, z, ry) {
    var g = new THREE.Group();
    for (var i = 0; i < 4; i++) {
      var sl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 0.11), MAT.wood);
      sl.position.set(0, 0.52, -0.21 + i * 0.14); g.add(sl);
    }
    for (var b = 0; b < 3; b++) {
      var bk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.11, 0.05), MAT.wood);
      bk.position.set(0, 0.72 + b * 0.17, -0.27); g.add(bk);
    }
    [-0.9, 0.9].forEach(function (dx) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.44), MAT.metal);
      leg.position.set(dx, 0.26, 0); g.add(leg);
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), MAT.metal);
      arm.position.set(dx, 0.78, -0.27); arm.rotation.x = 0.12; g.add(arm);
    });
    g.position.set(x, 0, z); if (ry) g.rotation.y = ry; scene.add(g);
  }
  function bin(x, z) {
    var b = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.75, 10), MAT.metal);
    b.position.set(x, 0.38, z); scene.add(b);
    var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 10), MAT.dark);
    lid.position.set(x, 0.78, z); scene.add(lid);
  }
  function tree(x, z) {
    var bark = MAT.bark;
    cyl(x, 3.1, z, 0.24, 6.2, bark);
    for (var i = 0; i < 12; i++) {
      var a = i * 0.55 + rnd() * 0.4, ln = 1.4 + rnd() * 1.8, z0 = 2.6 + rnd() * 3.0;
      var bx = x + Math.cos(a) * 0.2, bz = z + Math.sin(a) * 0.2;
      var br = cyl(bx + Math.cos(a) * ln * 0.32, z0 + ln * 0.3, bz + Math.sin(a) * ln * 0.32, 0.045, ln, bark);
      br.rotation.set(Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9);
    }
  }

  function busStop() {
    box(-8.1, 0.16, -34, 4.6, 0.10, 2.2, MAT.walk);
    box(-8.1, 2.65, -34, 4.8, 0.10, 2.4, MAT.metal);
    box(-10.2, 1.35, -34, 0.06, 2.6, 2.2, MAT.railGlass);
    box(-8.1, 1.35, -35.05, 4.4, 2.6, 0.06, MAT.railGlass);
    box(-6.0, 1.3, -34, 0.08, 2.6, 0.08, MAT.metal);
    box(-10.2, 1.3, -34, 0.08, 2.6, 0.08, MAT.metal);
    box(-8.1, 0.65, -34.4, 3.2, 0.10, 0.5, MAT.concrete);
    var p = new THREE.PointLight(0x9ff4ec, 0.35, 12); p.position.set(-8.0, 2.2, -34); scene.add(p);
  }

  function car(x, z) {
    var m = MAT.car;
    box(x, 0.55, z, 1.8, 0.55, 4.2, m);
    box(x, 1.05, z - 0.15, 1.6, 0.55, 2.2, m);
    box(x, 0.95, z - 0.15, 1.62, 0.42, 2.1, MAT.railGlass);
    for (var i = 0; i < 4; i++) {
      var dx = i < 2 ? -0.82 : 0.82, dz = i % 2 ? -1.35 : 1.35;
      var w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), MAT.tyre);
      w.rotation.z = Math.PI / 2; w.position.set(x + dx, 0.32, z + dz); scene.add(w);
    }
  }

  function build() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1f3237);
    scene.fog = new THREE.FogExp2(0x223a3e, 0.014);

    MAT.concrete = lam(0x3b464a);
    MAT.plinth = lam(0x0d1214);
    MAT.balcony = lam(0x0b1012);
    MAT.metal = lam(0x0c1113);
    MAT.roof = lam(0x1c2528);
    MAT.ac = lam(0x2a3235);
    MAT.pipe = lam(0x232b2e);
    MAT.dark = lam(0x101719);
    MAT.door = lam(0x070b0d);
    MAT.wood = lam(0x2a2118);
    MAT.bark = lam(0x1b1d1e);
    MAT.tyre = lam(0x0a0e10);
    MAT.car = lam(0x0d181b);
    MAT.glass = new THREE.MeshPhongMaterial({ color: 0x020a0b, emissive: 0x000000, emissiveIntensity: 0, shininess: 60, specular: 0x2a4a4a, transparent: true, opacity: 0.78 });
    MAT.railGlass = new THREE.MeshPhongMaterial({ color: 0x0a2224, emissive: 0x081f1e, emissiveIntensity: 0.35, shininess: 70, specular: 0x74c8c2, transparent: true, opacity: 0.4 });
    MAT.balconyGlass = new THREE.MeshLambertMaterial({ color: 0x041012, emissive: 0x041514, emissiveIntensity: 0.3, transparent: true, opacity: 0.36 });
    MAT.neon = new THREE.MeshBasicMaterial({ color: 0x1aa39c });
    MAT.lampHead = new THREE.MeshBasicMaterial({ color: 0xd8fbf6 });
    MAT.warmHead = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    GLOW = glowTexture();
    MAT.warm = new THREE.MeshBasicMaterial({ color: 0xffc08a });
    MAT.walk = phong(0x2a3438, walkTexture(), 6, 0x1d282c);
    MAT.glowMap = glowTexture();

    var roadTex = TEX.road.clone(); roadTex.needsUpdate = true; roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; roadTex.repeat.set(26, 26);
    MAT.road = phong(0x1c2529, roadTex, 22, 0x2a3d40);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), MAT.road);
    ground.rotation.x = -Math.PI / 2; scene.add(ground);

    // тротуары и бордюры главной улицы (разрыв на перекрёстке)
    MAT.curb = lam(0x20282b);
    [-1, 1].forEach(function (s) {
      box(s * 8.5, 0.075, -9, 4, 0.15, 98, MAT.walk);
      box(s * 8.5, 0.075, -87.5, 4, 0.15, 25, MAT.walk);
      box(s * 6.65, 0.15, -9, 0.35, 0.3, 98, MAT.curb);
      box(s * 6.65, 0.15, -87.5, 0.35, 0.3, 25, MAT.curb);
    });
    // тротуары поперечной улицы
    box(-45.2, 0.075, -60, 69.6, 0.15, 4, MAT.walk);
    box(45.2, 0.075, -60, 69.6, 0.15, 4, MAT.walk);
    box(-45.2, 0.075, -73, 69.6, 0.15, 4, MAT.walk);
    box(45.2, 0.075, -73, 69.6, 0.15, 4, MAT.walk);

    // трамвайные рельсы
    var railM = new THREE.MeshLambertMaterial({ color: 0x05080a });
    [-3.5, -1.98, 1.98, 3.5].forEach(function (x) {
      var r = box(x, 0.04, -30, 0.05, 0.04, 138, railM);
      box(x, 0.018, -30, 0.18, 0.035, 138, MAT.dark);
    });

    // дома
    row(-10.5, 1, 14, -58);
    row(10.5, -1, 14, -58);
    rowX(-58, -1, -80, -11.5);
    rowX(-58, -1, 11.5, 80);
    rowX(-75, 1, -80, -11.5);
    rowX(-75, 1, 11.5, 80);


    // фонари
    lamp(-7.8, 2, false); lamp(7.8, -24, false); lamp(-7.8, -50, false); lamp(7.8, -50, true); lamp(-7.8, -57, true); lamp(7.8, -57, false);

    // остановка, дерево, забор
    busStop();
    tree(6.9, -56);
    for (var i = 0; i < 8; i++) box(6.85, 0.8, -20 - i * 2.1, 0.06, 1.3, 0.06, MAT.metal);
    box(6.85, 1.32, -27.3, 0.05, 0.05, 15.2, MAT.metal);
    box(6.85, 0.82, -27.3, 0.05, 0.05, 15.2, MAT.metal);

    anomalySpot(10.24, 1.7, -13, 1.35);
    anomalySpot(-10.24, 1.4, -41, 1.1);
    anomalySpot(5.4, 0.15, -55, 1.25);
    anomalySpot(7.2, 0.15, -22, 1.05);
    anomalySpot(-10.2, 1.2, -33, 1.15);
    bench(7.0, -8, -Math.PI / 2); bin(7.0, -10);
    bench(-7.0, -18, Math.PI / 2); bin(-7.0, -16);
    bench(7.0, -47, -Math.PI / 2); bin(7.0, -45);
    anomalyNest(9.6, -27, 1.4);
    anomalyNest(-9.6, -49, 1.3);
    vein(10.44, 0.9, -13.4, 2.6, 1);
    vein(-10.44, 0.8, -41.4, 2.2, -1);
    tealPool(9.0, -13, 5.5, 6.5, 0.45);
    tealPool(-9.0, -41, 4.5, 5.5, 0.4);
    tealPool(5.4, -55, 6.0, 7.0, 0.48);
    tealPool(7.2, -22, 4.5, 5.0, 0.4);
    tealPool(-9.6, -33, 3.5, 4.5, 0.32);
    tealPool(0, -30, 8, 10, 0.14);
    // провода-перекидки между домами
    var wireM = new THREE.LineBasicMaterial({ color: 0x0a0f11 });
    [-8, -26, -44, -56].forEach(function (wz, wi) {
      var pts = [];
      for (var t = 0; t <= 12; t++) {
        var u = t / 12;
        var sag = Math.sin(u * Math.PI) * (1.1 + wi * 0.12);
        pts.push(new THREE.Vector3(-10.4 + u * 20.8, 7.6 - sag - wi * 0.25, wz + u * 1.6));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    });
    for (var hz = 0; hz < 4; hz++) {
      var hm = new THREE.SpriteMaterial({ map: GLOW, color: 0x1fb4a4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.07 });
      var hs = new THREE.Sprite(hm); hs.scale.set(22, 5, 1); hs.position.set(0, 1.1, -12 - hz * 16); scene.add(hs);
    }
    var farGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x2fd7c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.22 }));
    farGlow.scale.set(26, 10, 1); farGlow.position.set(0, 4, -70); scene.add(farGlow);

    


    // обломки, лужи, трещины
    for (var k = 0; k < 26; k++) {
      var s = 0.3 + rnd() * 0.9;
      var x = (rnd() < 0.5 ? -1 : 1) * (5.9 + rnd() * 1.2);
      var z = 8 - rnd() * 62;
      box(x, s * 0.2, z, s, s * 0.55, s * 0.8, MAT.concrete, rnd() * 3);
    }
    var puddleM = new THREE.MeshPhongMaterial({ color: 0x081012, shininess: 60, specular: 0x2a4a4c });
    for (var q = 0; q < 4; q++) {
      var px = (rnd() - 0.5) * 11, pz = 6 - rnd() * 60;
      var pd = new THREE.Mesh(new THREE.CylinderGeometry(0.5 + rnd() * 0.8, 0.5 + rnd() * 0.8, 0.012, 16), puddleM);
      pd.position.set(px, 0.016, pz); pd.scale.z = 0.5 + rnd() * 0.5; scene.add(pd);
    }
    var crackM = new THREE.MeshBasicMaterial({ color: 0x146b66 });
    for (var cr = 0; cr < 6; cr++) {
      var cx = (rnd() - 0.5) * 11, cz = 6 - rnd() * 58;
      box(cx, 0.02, cz, 0.045, 0.01, 1.2 + rnd() * 2.6, crackM, rnd() * 3);
    }
    // провода между фонарями
    var wireM = new THREE.LineBasicMaterial({ color: 0x1b2225 });
    for (var w = 0; w < 2; w++) {
      var z0 = -24 - w * 26, z1 = z0 - 26;
      var pts = [];
      for (var t = 0; t <= 10; t++) {
        var u = t / 10;
        pts.push(new THREE.Vector3(-7.8 + Math.sin(u * Math.PI) * 0.4, 6.9 - Math.sin(u * Math.PI) * 1.1, z0 + (z1 - z0) * u));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    }

    // свет
    scene.add(new THREE.HemisphereLight(0xc9d2d4, 0x1c2224, 0.95));
    var key = new THREE.DirectionalLight(0xe9eff0, 0.95); key.position.set(-40, 90, 40); scene.add(key);
    var fill = new THREE.DirectionalLight(0x9fc6c9, 0.3); fill.position.set(60, 30, -60); scene.add(fill);
    var fillS = new THREE.DirectionalLight(0x7f9aa3, 0.45); fillS.position.set(10, 40, -80); scene.add(fillS);

    // материал фасадов: пересчитать UV после загрузки
    for (var mk in MAT) { if (MAT[mk] && MAT[mk].userData && MAT[mk].userData.tex) applyFaceUV(MAT[mk]); }

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);
    setView(0);
    clock = new THREE.Clock();
    note.classList.add('hide');
    window.__ready = true;
    tick();
  }

  function setView(n) {
    var v = VIEWS[n] || VIEWS[0];
    camera.position.set(v.p[0], v.p[1], v.p[2]);
    camera.lookAt(new THREE.Vector3(v.t[0], v.t[1], v.t[2]));
    if (renderer && scene && camera) renderer.render(scene, camera);
    var bs = bar.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', +bs[i].getAttribute('data-v') === n);
    window.__view = n;
  }

  function tick() {
    requestAnimationFrame(tick);
    renderer.render(scene, camera);
  }

  function start() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    try { renderer.outputEncoding = THREE.sRGBEncoding; } catch (e) {}
    try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78; } catch (e) {}
    var loader = new THREE.TextureLoader();
    var files = { road: '../assets/task07/road.jpg', f1: '../assets/task07/facade1.jpg', f2: '../assets/task07/facade2.jpg', f3: '../assets/task07/facade3.jpg' };
    var left = Object.keys(files).length;
    Object.keys(files).forEach(function (k) {
      loader.load(files[k], function (t) {
        try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
        t.wrapS = t.wrapT = THREE.RepeatWrapping; TEX[k] = t;
        if (--left === 0) build();
      }, undefined, function () { if (--left === 0) build(); });
    });
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (b) setView(+b.getAttribute('data-v'));
    });
    window.addEventListener('resize', function () { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); });
    window.__street = setView;
    window.__pick = function (nx, ny) {
      var r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(nx, ny), camera);
      var h = r.intersectObjects(scene.children, true);
      if (!h.length) return null;
      var o = h[0].object;
      return { d: +h[0].distance.toFixed(2), type: o.type, geo: o.geometry && o.geometry.type,
        mat: o.material && o.material.color ? o.material.color.getHexString() : '',
        map: !!(o.material && o.material.map), pos: h[0].point.toArray().map(function (v) { return +v.toFixed(2); }),
        obj: o.position.toArray().map(function (v) { return +v.toFixed(2); }) };
    };
    window.__state = function () { return { view: window.__view, ready: !!window.__ready }; };
  }

  window.__street = function (n) { if (camera) setView(n); };
  try { start(); } catch (e) { note.textContent = 'Сбой: ' + e.message; }
})();
