/* eyk.kr — 이력 무한 격자(WebGL).
   칸 그림은 2D 캔버스로 한 번 그려 텍스처로 올리고, 화면에서는 칸마다 잘게 나눈 판을 정점 셰이더에서 렌즈처럼 휘게 한다.
   - 무한: 가상 원환(가로 C × 세로 R 칸)을 끝없이 되풀이. 같은 이력이 가까이 붙지 않게 미리 섞어 둔다.
   - 화면은 늘 둥글게 휜 상태(처음 접속 장면 그대로 유지 — K_REST · 11-30 사용자). 끌기 · 관성 · 휠 · 방향키.
     빠르게 움직이면 조금 더 휘고 살짝 물러난다.
   - 마우스가 지나간 칸은 그 이력의 색으로 작은 네모 단위로 차올랐다가 천천히 빠진다(그림 자리는 그대로).
   - 클릭(거의 안 움직인 눌림)하면 opts.onOpen(이력 번호).
   WebGL 이 없으면 init 이 false 를 돌려주고, 화면은 목록 보기로만 쓴다. */
(function () {
  'use strict';

  var D = window.EYK_DATA;
  var SANS = '"Inter Tight", "Pretendard Variable", Pretendard, system-ui, sans-serif';
  var MONO = '"Geist Mono", "Pretendard Variable", Pretendard, ui-monospace, monospace';
  var KO = '"Pretendard Variable", Pretendard, sans-serif';
  var U = 248;                                     // 디자인 기준 칸 크기(px) — 글자 · 여백은 이 값의 비율로 그린다
  var COVER = { x: 38.5, y: 38, s: 171 };          // 칸 안 그림 자리(디자인 px)

  function lang() { return document.documentElement.getAttribute('data-lang') === 'en' ? 'en' : 'ko'; }
  function T(v) { if (v == null) return ''; if (typeof v === 'string') return v; return v[lang()] || v.ko || v.en || ''; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function damp(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }
  function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); var n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function lum(h) { var c = hexRgb(h).map(function (v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function rng(seed) { var a = 0; for (var i = 0; i < seed.length; i++) a = (a * 31 + seed.charCodeAt(i)) | 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shortDate(it) { var d = T(it.date); return d.split(' — ')[0].slice(0, 7); }
  function hasKo(s) { return /[ㄱ-힝]/.test(s); }
  function hexA(h, a) { var c = hexRgb(h); return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')'; }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- 그림 불러오기 ---------- */
  var imgs = {};
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (src in imgs) return Promise.resolve(imgs[src]);
    return new Promise(function (res) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () {
        if (!im.naturalWidth) { im.width = 256; im.height = 256; }   // 크기 없는 SVG 대비
        imgs[src] = im; res(im);
      };
      im.onerror = function () { imgs[src] = null; res(null); };
      im.src = src;
    });
  }
  function nat(im) { return { w: im.naturalWidth || im.width || 256, h: im.naturalHeight || im.height || 256 }; }

  /* ---------- 잡음(그림 결) ---------- */
  var noise = null;
  function noiseCanvas() {
    if (noise) return noise;
    noise = document.createElement('canvas'); noise.width = noise.height = 160;
    var g = noise.getContext('2d'), d = g.createImageData(160, 160), r = rng('grain');
    for (var i = 0; i < d.data.length; i += 4) { var v = r() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    return noise;
  }

  /* ---------- 칸 가운데 표지 그림(이력마다 직접 그린다) ---------- */
  function fitFont(g, text, weight, family, maxW, maxH) {
    var size = maxH;
    g.font = weight + ' ' + size + 'px ' + family;
    var w = g.measureText(text).width;
    if (w > maxW) size = size * maxW / w;
    return Math.max(6, Math.floor(size));
  }
  function wrapWords(word, maxLines) {
    var parts = word.split(' ');
    if (maxLines < 2 || parts.length < 2) return [word];
    var best = [word], bestDiff = Infinity;
    for (var i = 1; i < parts.length; i++) {
      var a = parts.slice(0, i).join(' '), b = parts.slice(i).join(' '), d = Math.abs(a.length - b.length);
      if (d < bestDiff) { bestDiff = d; best = [a, b]; }
    }
    return best;
  }
  /* 큰 글자 한두 줄(로고가 없는 표지 · 로고를 못 불러왔을 때) */
  function bigWords(g, word, cx, cy, W, S, big, glow) {
    var lines = wrapWords(word, big ? 1 : 2), fam = hasKo(word) ? KO : SANS;
    var maxW = Math.min(W * 0.84, S * 1.5), maxH = S * (big ? 0.42 : lines.length > 1 ? 0.24 : 0.3), fs = Infinity;
    lines.forEach(function (ln) { fs = Math.min(fs, fitFont(g, ln, 800, fam, maxW, maxH)); });
    g.font = '800 ' + fs + 'px ' + fam; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.shadowColor = glow; g.shadowBlur = S * 0.08;
    var lh = fs * 0.98, y0 = cy - (lines.length - 1) * lh / 2;
    lines.forEach(function (ln, i) { g.fillText(ln, cx, y0 + i * lh); });
    g.shadowBlur = 0;
  }
  /* W × H 크기 표지. 칸(정사각) · 상세 큰 그림(가로) · 관련 카드 · 소개 띠가 모두 이것을 쓴다. 이력마다 고정 난수라 늘 같은 그림. */
  function drawCover(it, W, H) {
    H = H || W;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), cv = it.cover || {}, r = rng(it.id), ac = it.accent || '#888';
    var S = Math.min(W, H), cx = W / 2, cy = H / 2;
    var bg0 = (cv.bg && cv.bg[0]) || '#0b0b0b', bg1 = (cv.bg && cv.bg[1]) || ac;
    g.fillStyle = bg0; g.fillRect(0, 0, W, H);
    // 빛 덩이 둘 — 자리는 이력마다 다르게(고정 난수)
    for (var k = 0; k < 2; k++) {
      var gx = W * (0.2 + r() * 0.6), gy = H * (k === 0 ? 0.75 + r() * 0.35 : -0.1 + r() * 0.4), gr = Math.max(W, H) * (0.55 + r() * 0.35);
      var rad = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
      rad.addColorStop(0, hexA(bg1, k === 0 ? 0.85 : 0.45)); rad.addColorStop(0.45, hexA(bg1, k === 0 ? 0.28 : 0.12)); rad.addColorStop(1, hexA(bg1, 0));
      g.fillStyle = rad; g.fillRect(0, 0, W, H);
    }
    // 가는 선 무늬(고정폭 표지는 주사선)
    g.save(); g.globalAlpha = 0.09; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, S / 340);
    var step = S / (8 + Math.floor(r() * 5));
    if (cv.kind === 'mono') { g.globalAlpha = 0.07; g.fillStyle = '#000'; for (var y = 0; y < H; y += S / 90) g.fillRect(0, y, W, S / 180); }
    else { for (var x = (W / 2) % step; x < W; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } }
    g.restore();

    var glow = hexA(bg1, 0.85);
    if (cv.kind === 'brand') {
      /* 로고 + 아래 이름(11-30 사용자 "로고 있으면 로고 + 밑에 문구") */
      var im = imgs[cv.logo], cap = T(cv.caption) || T(it.title);
      if (!im) { bigWords(g, cap, cx, cy, W, S, false, glow); }
      else {
        var n = nat(im), ar = n.w / n.h;
        var lh = S * (ar > 2.4 ? 0.15 : ar > 1.35 ? 0.25 : 0.3), lw = lh * ar;
        if (lw > Math.min(W * 0.62, S * 0.7)) { lw = Math.min(W * 0.62, S * 0.7); lh = lw / ar; }
        var capFam = hasKo(cap) ? KO : SANS, capLines = wrapWords(cap, 2), capMaxW = Math.min(W * 0.82, S * 1.25);
        var oneFs = fitFont(g, cap, 800, capFam, capMaxW, S * 0.088);
        if (oneFs >= S * 0.06 || capLines.length < 2) capLines = [cap];
        var capFs = Infinity;
        capLines.forEach(function (ln) { capFs = Math.min(capFs, fitFont(g, ln, 800, capFam, capMaxW, S * 0.088)); });
        var capH = capFs * 1.08 * capLines.length, gap = S * 0.075, total = lh + gap + capH, y0 = cy - total / 2;
        g.save(); g.shadowColor = hexA(bg1, 0.9); g.shadowBlur = S * 0.1;
        if (cv.round) { roundRect(g, cx - lw / 2, y0, lw, lh, Math.min(lw, lh) * 0.22); g.clip(); }
        g.drawImage(im, cx - lw / 2, y0, lw, lh);
        g.restore();
        g.font = '800 ' + capFs + 'px ' + capFam; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#fff';
        g.shadowColor = hexA('#000000', 0.35); g.shadowBlur = S * 0.03;
        capLines.forEach(function (ln, i) { g.fillText(ln, cx, y0 + lh + gap + i * capFs * 1.08); });
        g.shadowBlur = 0;
      }
    } else if (cv.kind === 'logo') {
      var im2 = imgs[cv.logo];
      if (im2) {
        var n2 = nat(im2), ar2 = n2.w / n2.h, wide = W / H > 1.3, lw2 = S * (ar2 > 1.4 ? (wide ? 0.5 : 0.62) : (wide ? 0.3 : 0.40)), lh2 = lw2 / ar2;
        if (lh2 > S * 0.42) { lh2 = S * 0.42; lw2 = lh2 * ar2; }
        g.save(); g.shadowColor = hexA(bg1, 0.9); g.shadowBlur = S * 0.12;
        if (cv.round) { roundRect(g, cx - lw2 / 2, cy - lh2 / 2, lw2, lh2, lw2 * 0.22); g.clip(); }
        g.drawImage(im2, cx - lw2 / 2, cy - lh2 / 2, lw2, lh2);
        g.restore();
      }
    } else if (cv.kind === 'type') {
      bigWords(g, T(cv.word) || T(it.title), cx, cy, W, S, cv.big, glow);
    } else if (cv.kind === 'mono') {
      var w2 = T(cv.word);
      var fs2 = fitFont(g, w2 + '_', 600, MONO, Math.min(W * 0.8, S * 1.2), S * 0.2);
      g.font = '600 ' + fs2 + 'px ' + MONO; g.textAlign = 'left'; g.textBaseline = 'middle';
      var tw = g.measureText(w2).width, x0 = cx - (tw + fs2 * 0.6) / 2;
      g.fillStyle = ac; g.shadowColor = hexA(ac, 0.8); g.shadowBlur = S * 0.06;
      g.fillText(w2, x0, cy);
      g.fillRect(x0 + tw + fs2 * 0.12, cy - fs2 * 0.42, fs2 * 0.5, fs2 * 0.84);   // 커서 네모
      g.shadowBlur = 0;
      g.font = '500 ' + Math.round(S * 0.045) + 'px ' + MONO; g.fillStyle = hexA('#ffffff', 0.55);
      g.fillText('~/' + it.id.split('-')[0], S * 0.07, S * 0.1);
    }
    // 그림 결
    g.save(); g.globalAlpha = 0.1; g.globalCompositeOperation = 'overlay';
    var nz = noiseCanvas(); for (var yy = 0; yy < H; yy += nz.height) for (var xx = 0; xx < W; xx += nz.width) g.drawImage(nz, xx, yy);
    g.restore();
    return c;
  }

  /* ---------- 칸 하나 그리기(검은 바탕 · 흰 글자). 마우스를 올린 상태는 셰이더가 같은 그림으로 색을 바꾼다 ---------- */
  function ellipsis(g, s, maxW) {
    if (g.measureText(s).width <= maxW) return s;
    while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }
  function paintTile(it, P) {
    var c = document.createElement('canvas'); c.width = c.height = P;
    var g = c.getContext('2d'), u = P / U;
    g.fillStyle = '#000'; g.fillRect(0, 0, P, P);
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    // 위 왼쪽: 기관(글자 로고 또는 마크 + 이름)
    var o = it.org || {}, oy = 21 * u;
    if (o.img && imgs[o.img]) {
      var im = imgs[o.img], n = nat(im), h = (o.h >= 18 ? 11.5 : 9.5) * u, w = h * n.w / n.h;
      if (w > 104 * u) { w = 104 * u; h = w * n.h / n.w; }
      g.drawImage(im, 10 * u, oy - h + 1 * u, w, h);
    } else {
      var tx = 10 * u;
      if (o.mark && imgs[o.mark]) { var mi = imgs[o.mark], mn = nat(mi), mh = 11 * u, mw = Math.min(mh * mn.w / mn.h, 22 * u); g.drawImage(mi, tx, oy - mh + 1.5 * u, mw, mw * mn.h / mn.w > mh ? mh : mw * mn.h / mn.w); tx += mw + 5 * u; }
      g.font = '500 ' + (11.5 * u) + 'px ' + SANS;
      g.fillText(ellipsis(g, T(o.text), 104 * u - (tx - 10 * u)), tx, oy);
    }
    // 위 오른쪽: 이름(고정폭 · 대문자) — 같은 이름이 둘인 것(HANFLOW)은 작은 이름까지
    g.font = '500 ' + (8.2 * u) + 'px ' + MONO; g.textAlign = 'right';
    var name = T(it.title) + (it.sub ? ' · ' + T(it.sub) : '');
    g.fillText(ellipsis(g, name.toUpperCase(), 118 * u), (U - 10) * u, oy);
    g.textAlign = 'left';
    // 가운데 그림
    var cs = Math.round(COVER.s * u);
    if (!it._cover || it._cover.width !== cs || it._coverLang !== lang()) { it._cover = drawCover(it, cs); it._coverLang = lang(); }
    g.drawImage(it._cover, Math.round(COVER.x * u), Math.round(COVER.y * u));
    // 아래 왼쪽: 분류 + 꼬리표(알약) · 아래 오른쪽: 시작 날짜
    var by = 229 * u, x = 10 * u;
    g.font = '500 ' + (7.6 * u) + 'px ' + MONO;
    var cat = T(it.cat).toUpperCase();
    g.fillText(cat, x, by); x += g.measureText(cat).width + 6 * u;
    var pills = [];
    if (it.status) pills.push({ t: T(it.status).toUpperCase(), dot: it.status === D.LIVE });
    (it.tags || []).forEach(function (t) { pills.push({ t: t.toUpperCase() }); });
    var ph = 12.5 * u, maxX = (U - 46) * u;
    pills.forEach(function (p) {
      var tw = g.measureText(p.t).width + (p.dot ? 8 * u : 0), pw = tw + 10 * u;
      if (x + pw > maxX) return;
      g.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(g, x, by - ph + 3.4 * u, pw, ph, ph / 2); g.fill();
      var tx2 = x + 5 * u;
      if (p.dot) { g.fillStyle = '#2bff88'; g.beginPath(); g.arc(tx2 + 2.5 * u, by - 2.9 * u, 2.2 * u, 0, Math.PI * 2); g.fill(); tx2 += 8 * u; }
      g.fillStyle = '#fff'; g.fillText(p.t, tx2, by);
      x += pw + 4 * u;
    });
    g.textAlign = 'right'; g.fillText(shortDate(it), (U - 10) * u, by); g.textAlign = 'left';
    return c;
  }

  /* ---------- 가상 원환 배치 ---------- */
  function buildTorus(list) {
    var n = list.length, C = 8, R = Math.max(6, Math.ceil(n * 3 / C));
    if (R % 2) R++;
    var slots = new Array(C * R), used = list.map(function () { return 0; }), r = rng('torus' + n);
    function at(cx, cy) { return slots[((cy % R) + R) % R * C + ((cx % C) + C) % C]; }
    for (var y = 0; y < R; y++) for (var x = 0; x < C; x++) {
      var best = 0, bestS = Infinity;
      for (var i = 0; i < n; i++) {
        var near = 0;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          if (!dx && !dy) continue;
          if (at(x + dx, y + dy) === i) near += (Math.abs(dx) + Math.abs(dy) <= 2 ? 3 : 1);
        }
        var s = used[i] * 4 + near * 50 + r() * 3;
        if (s < bestS) { bestS = s; best = i; }
      }
      slots[y * C + x] = best; used[best]++;
    }
    return { C: C, R: R, slots: slots, list: list, at: function (cx, cy) { return list[at(cx, cy)]; } };
  }

  /* ---------- WebGL ---------- */
  var VS = [
    'attribute vec2 aPos;',
    'uniform vec2 uOrigin; uniform float uCell; uniform vec2 uCam; uniform vec2 uView; uniform float uK; uniform float uS;',
    'varying vec2 vUv; varying float vR; varying float vShade;',
    'void main() {',
    '  vec2 world = uOrigin + aPos * uCell;',
    '  float R = length(uView) * 0.5;',
    '  vec2 n = (world - uCam) * uS / R;',
    '  float r2 = dot(n, n);',
    '  vR = sqrt(r2);',
    '  vec2 q = n * (1.0 + uK) / (1.0 + uK * r2);',
    '  vShade = 1.0 - uK * 0.75 * clamp(r2, 0.0, 1.0);',
    '  vUv = aPos;',
    '  vec2 sp = q * R;',
    '  gl_Position = vec4(sp.x / (uView.x * 0.5), -sp.y / (uView.y * 0.5), 0.0, 1.0);',
    '}'].join('\n');
  var FS = [
    'precision mediump float;',
    'varying vec2 vUv; varying float vR; varying float vShade;',
    'uniform sampler2D uTex; uniform float uHover; uniform float uSeed; uniform float uFold; uniform float uAlpha;',
    'uniform vec2 uLineW; uniform vec3 uLine; uniform vec3 uAccent; uniform vec3 uInk; uniform vec4 uCover;',
    'void main() {',
    '  if (vR > uFold) discard;',
    '  vec3 c = texture2D(uTex, vUv).rgb;',
    '  vec2 blk = floor(vUv * 16.0);',
    '  float rnd = fract(sin(dot(blk + vec2(uSeed, uSeed * 1.73), vec2(12.9898, 78.233))) * 43758.5453);',
    '  float m = smoothstep(rnd - 0.1, rnd + 0.1, uHover * 1.2 - 0.1);',
    '  float inCover = step(uCover.x, vUv.x) * step(vUv.x, uCover.z) * step(uCover.y, vUv.y) * step(vUv.y, uCover.w);',
    '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
    '  vec3 hov = mix(uAccent, uInk, l);',
    '  c = mix(c, hov, m * (1.0 - inCover));',
    '  float lx = 1.0 - smoothstep(0.0, uLineW.x, vUv.x);',
    '  float ly = 1.0 - smoothstep(0.0, uLineW.y, vUv.y);',
    '  c = mix(c, uLine, max(lx, ly));',
    '  gl_FragColor = vec4(c * vShade * uAlpha, 1.0);',
    '}'].join('\n');

  var G = {
    ok: false, gl: null, canvas: null, prog: null, loc: {}, buf: null, ibuf: null, nIdx: 0,
    dpr: 1, vw: 0, vh: 0, cell: 248, texP: 512, tex: [], torus: null, all: [],
    cam: { x: 0, y: 0 }, prev: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, pend: { x: 0, y: 0 },
    spd: 0, kVel: 0, kMode: 0, sMode: 1, aMode: 1, mode: 'grid', intro: -1, t0: 0,
    drag: null, ptr: { x: -1, y: -1, in: false, type: 'mouse' }, hover: {}, hoverKey: '', opts: {}, raf: 0, last: 0, painted: false
  };

  function computeCell() {
    var w = window.innerWidth;
    if (w < 640) return Math.round(clamp(w * 0.56, 190, 300));
    return Math.round(clamp(w * 0.1722, 214, 330));
  }

  function makeProgram(gl) {
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function setupGL() {
    var gl = G.gl;
    G.prog = makeProgram(gl); gl.useProgram(G.prog);
    G.loc = {};
    G.loc.aPos = gl.getAttribLocation(G.prog, 'aPos');
    ['uOrigin', 'uCell', 'uCam', 'uView', 'uK', 'uS', 'uTex', 'uHover', 'uSeed', 'uFold', 'uAlpha', 'uLineW', 'uLine', 'uAccent', 'uInk', 'uCover']
      .forEach(function (n) { G.loc[n] = gl.getUniformLocation(G.prog, n); });
    var N = 12, v = [], idx = [];
    for (var y = 0; y <= N; y++) for (var x = 0; x <= N; x++) v.push(x / N, y / N);
    for (var yy = 0; yy < N; yy++) for (var xx = 0; xx < N; xx++) { var a = yy * (N + 1) + xx, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    G.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    G.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    G.nIdx = idx.length;
    gl.enableVertexAttribArray(G.loc.aPos); gl.vertexAttribPointer(G.loc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(G.loc.uTex, 0);
    gl.uniform4f(G.loc.uCover, COVER.x / U, COVER.y / U, (COVER.x + COVER.s) / U, (COVER.y + COVER.s) / U);
    gl.uniform3f(G.loc.uLine, 0.165, 0.165, 0.165);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  }

  function texSize() {
    var need = G.cell * G.dpr * 1.15;
    var mobile = window.innerWidth < 640;
    return need <= 300 ? 256 : (need <= 640 || mobile ? 512 : 1024);
  }

  function uploadAll() {
    var gl = G.gl; if (!gl) return;
    G.texP = texSize();
    var ext = gl.getExtension('EXT_texture_filter_anisotropic');
    G.all.forEach(function (it, i) {
      var cnv = paintTile(it, G.texP);
      var t = G.tex[i] || gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cnv);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      G.tex[i] = t;
      it._gl = { accent: hexRgb(it.accent || '#888'), ink: lum(it.accent || '#888') > 0.45 ? [0, 0, 0] : [1, 1, 1] };
    });
    G.painted = true;
  }

  function resize() {
    var c = G.canvas;
    G.dpr = Math.min(window.devicePixelRatio || 1, 2);
    G.vw = window.innerWidth; G.vh = window.innerHeight;
    c.width = Math.round(G.vw * G.dpr); c.height = Math.round(G.vh * G.dpr);
    c.style.width = G.vw + 'px'; c.style.height = G.vh + 'px';
    var oldCell = G.cell;
    G.cell = computeCell();
    if (oldCell && oldCell !== G.cell) { G.cam.x *= G.cell / oldCell; G.cam.y *= G.cell / oldCell; G.prev.x = G.cam.x; G.prev.y = G.cam.y; }
    if (G.painted && G.gl && texSize() !== G.texP) uploadAll();
  }

  /* 처음 접속했을 때의 둥근 휘어짐을 펴지 않고 그대로 유지한다(11-30 사용자 "처음에 접속하면 화면 커브 유지되게").
     가운데 칸은 원래 크기(S × (1 + K) ≈ 1) · 가장자리로 갈수록 둥글게 말려 들어간다.
     첫 장면은 조금 더 멀리서(더 작게 · 더 휘게) 시작해 1.8초 동안 이 상태로 다가온다. */
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var K_REST = 0.8, S_REST = 0.55;
  function params() {
    var el = G.intro < 0 ? 0 : performance.now() - G.t0;
    var t = G.intro < 0 ? 0 : REDUCE ? 1 : clamp(el / 1800, 0, 1);
    var e = 1 - Math.pow(1 - t, 3);
    var kIntro = 0.88 + (K_REST - 0.88) * e, sIntro = 0.44 + (S_REST - 0.44) * e;
    var aIntro = G.intro < 0 ? 0 : REDUCE ? 1 : clamp(el / 600, 0, 1);
    // 이미 휘어 있으니 끌기 · 목록 전환 때는 조금만 더 휜다(접힘 한도 0.9 안에서)
    var K = clamp(kIntro + (REDUCE ? 0 : G.kVel * 0.25) + G.kMode * 0.15, 0, 0.9);
    var S = sIntro * G.sMode * (1 - 0.07 * clamp(G.spd / 2600, 0, 1));
    return { K: K, S: S, A: aIntro * G.aMode };
  }
  function finv(y, k) { if (k < 1e-4 || y < 1e-6) return y; var b = 1 + k, d = b * b - 4 * k * y * y; if (d < 0) return 1 / Math.sqrt(k); return (b - Math.sqrt(d)) / (2 * k * y); }
  function screenToWorld(sx, sy, P) {
    var R = Math.hypot(G.vw, G.vh) / 2, ox = sx - G.vw / 2, oy = sy - G.vh / 2;
    var y = Math.hypot(ox, oy) / R, r = finv(y, P.K), f = y > 1e-6 ? r / y : 1;
    return { x: G.cam.x + ox * f / P.S, y: G.cam.y + oy * f / P.S };
  }
  function cellAt(sx, sy) {
    var P = params(), w = screenToWorld(sx, sy, P);
    return { cx: Math.floor(w.x / G.cell), cy: Math.floor(w.y / G.cell) };
  }

  function frame(now) {
    G.raf = requestAnimationFrame(frame);
    if (!G.ok || !G.torus) return;
    var dt = clamp((now - (G.last || now)) / 1000, 0, 0.05); G.last = now;
    if (document.hidden) return;

    // 움직임: 끌기 중이 아니면 관성 · 휠 남은 양
    if (!G.drag) {
      G.cam.x += G.vel.x * dt; G.cam.y += G.vel.y * dt;
      var fr = Math.exp(-3.4 * dt); G.vel.x *= fr; G.vel.y *= fr;
      if (Math.abs(G.vel.x) < 2) G.vel.x = 0;
      if (Math.abs(G.vel.y) < 2) G.vel.y = 0;
    }
    var stp = 1 - Math.exp(-11 * dt);
    G.cam.x += G.pend.x * stp; G.cam.y += G.pend.y * stp; G.pend.x -= G.pend.x * stp; G.pend.y -= G.pend.y * stp;
    var inst = Math.hypot(G.cam.x - G.prev.x, G.cam.y - G.prev.y) / Math.max(dt, 1 / 240);
    G.prev.x = G.cam.x; G.prev.y = G.cam.y;
    G.spd = damp(G.spd, inst, 9, dt);
    G.kVel = damp(G.kVel, clamp(G.spd / 5200, 0, 0.38), 6, dt);
    var tk = G.mode === 'grid' ? 0 : 0.55, ts = G.mode === 'grid' ? 1 : 0.74, ta = G.mode === 'grid' ? 1 : 0.22;
    G.kMode = damp(G.kMode, tk, 4.2, dt); G.sMode = damp(G.sMode, ts, 4.2, dt); G.aMode = damp(G.aMode, ta, 4.2, dt);

    // 마우스 아래 칸
    var key = '';
    if (G.mode === 'grid' && G.ptr.in && !G.drag && G.ptr.type === 'mouse') {
      var ce = cellAt(G.ptr.x, G.ptr.y); key = ce.cx + ',' + ce.cy;
      if (!G.hover[key]) G.hover[key] = { v: 0, t: 1 };
    }
    if (key !== G.hoverKey) {
      if (key && window.PhSound) window.PhSound.ui('hover');
      G.hoverKey = key;
      if (G.opts.onHover) { var hc = key ? key.split(',') : null; G.opts.onHover(hc ? G.torus.at(+hc[0], +hc[1]) : null); }
    }
    for (var k in G.hover) {
      var h = G.hover[k]; h.t = k === key ? 1 : 0;
      h.v = h.t > h.v ? damp(h.v, 1, 10, dt) : damp(h.v, 0, 2.6, dt);
      if (h.t === 0 && h.v < 0.004) delete G.hover[k];
    }

    // 상세 화면이 격자를 다 덮은 뒤에는 그리지 않는다(바탕이 불투명) — 배터리
    if (G.mode === 'detail' && Math.abs(G.aMode - 0.22) < 0.01 && !G.drag) return;
    draw(params());
  }

  function draw(P) {
    var gl = G.gl, L = G.loc;
    gl.viewport(0, 0, G.canvas.width, G.canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (P.A <= 0.001) return;
    gl.useProgram(G.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.vertexAttribPointer(L.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.ibuf);
    gl.uniform1f(L.uCell, G.cell); gl.uniform2f(L.uCam, G.cam.x, G.cam.y); gl.uniform2f(L.uView, G.vw, G.vh);
    gl.uniform1f(L.uK, P.K); gl.uniform1f(L.uS, P.S); gl.uniform1f(L.uAlpha, P.A);
    gl.uniform1f(L.uFold, P.K > 0.001 ? 0.995 / Math.sqrt(P.K) : 99);
    var lw = 1 / (G.cell * P.S * (1 + P.K));
    gl.uniform2f(L.uLineW, lw, lw);
    // 보이는 범위: 화면 테두리(네 모서리 + 16 방향)를 원본 공간으로 되돌려 상자를 잡는다
    var R = Math.hypot(G.vw, G.vh) / 2, minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    var pts = [[0, 0], [G.vw, 0], [0, G.vh], [G.vw, G.vh]];
    for (var i = 0; i < 16; i++) {
      var a = i / 16 * Math.PI * 2, ex = Math.cos(a), ey = Math.sin(a);
      var s = Math.min(Math.abs(G.vw / 2 / (ex || 1e-6)), Math.abs(G.vh / 2 / (ey || 1e-6)));
      pts.push([G.vw / 2 + ex * s, G.vh / 2 + ey * s]);
    }
    pts.forEach(function (p) {
      var w = screenToWorld(p[0], p[1], P);
      minx = Math.min(minx, w.x); maxx = Math.max(maxx, w.x); miny = Math.min(miny, w.y); maxy = Math.max(maxy, w.y);
    });
    var c0 = Math.floor(minx / G.cell) - 1, c1 = Math.floor(maxx / G.cell) + 1, r0 = Math.floor(miny / G.cell) - 1, r1 = Math.floor(maxy / G.cell) + 1;
    // 칸이 지나치게 많으면(아주 큰 화면 · 강한 축소) 가운데를 기준으로 줄인다
    var ccx = Math.floor(G.cam.x / G.cell), ccy = Math.floor(G.cam.y / G.cell), HALF = 15;
    c0 = Math.max(c0, ccx - HALF); c1 = Math.min(c1, ccx + HALF); r0 = Math.max(r0, ccy - HALF); r1 = Math.min(r1, ccy + HALF);
    gl.activeTexture(gl.TEXTURE0);
    var lim = R / P.S * 1.02;
    for (var cy = r0; cy <= r1; cy++) for (var cx = c0; cx <= c1; cx++) {
      var x0 = cx * G.cell, y0 = cy * G.cell;
      var nx = clamp(G.cam.x, x0, x0 + G.cell) - G.cam.x, ny = clamp(G.cam.y, y0, y0 + G.cell) - G.cam.y;
      if (Math.hypot(nx, ny) > lim) continue;                      // 화면 원 밖
      var it = G.torus.at(cx, cy), idx = G.all.indexOf(it);
      if (idx < 0 || !G.tex[idx]) continue;
      gl.bindTexture(gl.TEXTURE_2D, G.tex[idx]);
      var hv = G.hover[cx + ',' + cy];
      gl.uniform1f(L.uHover, hv ? hv.v : 0);
      gl.uniform1f(L.uSeed, ((cx * 73856093) ^ (cy * 19349663)) % 997);
      gl.uniform2f(L.uOrigin, x0, y0);
      gl.uniform3fv(L.uAccent, it._gl.accent); gl.uniform3fv(L.uInk, it._gl.ink);
      gl.drawElements(gl.TRIANGLES, G.nIdx, gl.UNSIGNED_SHORT, 0);
    }
  }

  /* ---------- 입력 ---------- */
  function overlayOpen() { var b = document.body.classList; return b.contains('is-contact') || b.contains('is-detail'); }
  function bindInput() {
    var c = G.canvas, samples = [];
    function pos(e) { return { x: e.clientX, y: e.clientY }; }
    c.addEventListener('pointerdown', function (e) {
      if (G.mode !== 'grid' || overlayOpen()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var p = pos(e);
      G.drag = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y, t: performance.now(), moved: 0 };
      G.vel.x = G.vel.y = 0; G.pend.x = G.pend.y = 0; samples = [];
      try { c.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      c.classList.add('is-grabbing');
    });
    c.addEventListener('pointermove', function (e) {
      var p = pos(e);
      G.ptr.x = p.x; G.ptr.y = p.y; G.ptr.in = true; G.ptr.type = e.pointerType;
      if (!G.drag || e.pointerId !== G.drag.id) return;
      var P = params(), sc = P.S * (1 + P.K), dx = p.x - G.drag.x, dy = p.y - G.drag.y;
      G.cam.x -= dx / sc; G.cam.y -= dy / sc;
      G.drag.x = p.x; G.drag.y = p.y; G.drag.moved += Math.abs(dx) + Math.abs(dy);
      var now = performance.now(); samples.push({ t: now, x: -dx / sc, y: -dy / sc });
      while (samples.length && now - samples[0].t > 90) samples.shift();
    });
    function end(e) {
      if (!G.drag || (e && e.pointerId !== G.drag.id)) return;
      var d = G.drag; G.drag = null; c.classList.remove('is-grabbing');
      var dur = performance.now() - d.t;
      if (d.moved < 7 && dur < 600 && e && e.type === 'pointerup') { click(d.x, d.y); return; }
      if (samples.length > 1) {
        var span = Math.max(16, samples[samples.length - 1].t - samples[0].t), sx = 0, sy = 0;
        samples.forEach(function (s) { sx += s.x; sy += s.y; });
        G.vel.x = clamp(sx / span * 1000, -6000, 6000); G.vel.y = clamp(sy / span * 1000, -6000, 6000);
        var sp = Math.hypot(G.vel.x, G.vel.y);
        if (sp > 700 && window.PhSound) window.PhSound.ui('whoosh', { v: clamp(sp / 4000, 0.15, 1) });
      }
    }
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') G.ptr.in = false; });
    window.addEventListener('wheel', function (e) {
      if (G.mode !== 'grid' || !G.ok || e.ctrlKey || overlayOpen()) return;              // Ctrl+휠(확대) · 열린 창은 그대로 둔다
      var t = e.target;
      if (t && t.closest && t.closest('.ph-scroll, .ph-modal, .ph-filters')) return;
      e.preventDefault();
      var m = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? G.vh : 1;
      var dx = e.deltaX * m, dy = e.deltaY * m;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      G.pend.x += dx * 1.1; G.pend.y += dy * 1.1;
      var big = Math.hypot(dx, dy);
      if (big > 60 && window.PhSound) window.PhSound.ui('whoosh', { v: clamp(big / 600, 0.1, 0.6) });
    }, { passive: false });
    window.addEventListener('keydown', function (e) {
      if (G.mode !== 'grid' || !G.ok || overlayOpen()) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;                      // Alt+← (뒤로 가기) 등은 브라우저에
      var t = e.target;
      if (t && (/input|textarea|select/i.test(t.tagName) || (t.closest && t.closest('.ph-filters, .ph-modal, .ph-list')))) return;
      var s = G.cell, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (k) { e.preventDefault(); G.pend.x += k[0]; G.pend.y += k[1]; }
    });
  }
  function click(sx, sy) {
    var ce = cellAt(sx, sy), it = G.torus.at(ce.cx, ce.cy);
    if (window.PhSound) window.PhSound.ui('click');
    if (G.opts.onOpen) G.opts.onOpen(D.items.indexOf(it));
  }

  /* ---------- 글꼴 · 그림 미리 받기 ---------- */
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var txt = D.items.map(function (it) {
      var o = it.org || {}, cv = it.cover || {};
      return [it.title.ko, it.title.en, it.sub && it.sub.ko, o.text && (o.text.ko || o.text), it.cat.ko, it.status ? it.status.ko : '',
        cv.word && (cv.word.ko || cv.word), cv.caption && (cv.caption.ko || cv.caption)].join('');
    }).join('');
    var safe = function (p) { return p.catch(function () { /* 글꼴을 못 받아도 기본 글꼴로 그린다 */ }); };
    var loads = ['500 20px "Inter Tight"', '800 40px "Inter Tight"', '500 20px "Geist Mono"', '600 20px "Geist Mono"']
      .map(function (f) { return safe(document.fonts.load(f)); });
    loads.push(safe(document.fonts.load('500 20px "Pretendard Variable"', txt)), safe(document.fonts.load('800 40px "Pretendard Variable"', txt)));
    return Promise.race([Promise.all(loads), new Promise(function (r) { setTimeout(r, 3500); })]);
  }
  var prepared = null;
  function prepare(onProgress) {
    if (prepared) return prepared;
    var srcs = [];
    D.items.forEach(function (it) {
      [it.cover && it.cover.logo, it.cover && it.cover.mark, it.org && it.org.img, it.org && it.org.mark].forEach(function (s) { if (s && srcs.indexOf(s) < 0) srcs.push(s); });
    });
    var done = 0, total = srcs.length + 1, prog = onProgress || function () {};
    var all = srcs.map(function (s) { return loadImg(s).then(function () { done++; prog(done / total); }); });
    all.push(fontsReady().then(function () { done++; prog(done / total); }));
    prepared = Promise.all(all).then(function () { return true; }, function () { return true; });
    return prepared;
  }

  window.PhGrid = {
    prepare: prepare,
    cover: function (it, w, h) { return drawCover(it, Math.round(w), Math.round(h || w)); },
    init: function (canvas, opts) {
      G.canvas = canvas; G.opts = opts || {};
      var gl = null;
      try {
        var a = { antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
        gl = canvas.getContext('webgl2', a) || canvas.getContext('webgl', a);
      } catch (e) { gl = null; }
      if (!gl) return Promise.resolve(false);
      G.gl = gl;
      try { setupGL(); } catch (e) { G.gl = null; return Promise.resolve(false); }
      canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault(); G.ok = false;
        if (G.opts.onLost) G.opts.onLost();
      }, false);
      canvas.addEventListener('webglcontextrestored', function () {
        try { G.tex = []; setupGL(); uploadAll(); G.ok = true; if (G.opts.onRestored) G.opts.onRestored(); }
        catch (e) { G.ok = false; }
      }, false);
      G.all = D.items.slice(); G.torus = G.torus || buildTorus(G.all);
      resize();
      window.addEventListener('resize', resize);
      bindInput();
      return prepare(G.opts.onProgress).then(function () {
        uploadAll();
        // 첫 화면 가운데에 가장 최근 이력이 오게
        var first = G.torus.slots.indexOf(Math.max(0, G.torus.list.indexOf(D.items[0])));
        if (first < 0) first = 0;
        var fx = first % G.torus.C, fy = Math.floor(first / G.torus.C);
        G.cam.x = (fx + 0.5) * G.cell; G.cam.y = (fy + 0.5) * G.cell;
        G.prev.x = G.cam.x; G.prev.y = G.cam.y;
        G.ok = true; G.raf = requestAnimationFrame(frame);
        return true;
      });
    },
    start: function () { G.intro = 1; G.t0 = performance.now(); },
    // 메뉴로 다른 페이지로 떠나는 동안은 그리기를 멈춘다(아래 막대가 들어가는 움직임이 끊기지 않게 — 11-30 사용자 "들어가는 게 끊겨")
    pause: function () { if (G.raf) cancelAnimationFrame(G.raf); G.raf = 0; G.paused = true; },
    resume: function () { if (!G.paused) return; G.paused = false; G.last = 0; if (G.ok && !G.raf) G.raf = requestAnimationFrame(frame); },
    setMode: function (m) { G.mode = m; if (m !== 'grid') { G.drag = null; G.hoverKey = ''; } },
    repaint: function () { if (G.gl && G.painted) { D.items.forEach(function (it) { it._cover = null; }); uploadAll(); } },
    filter: function (pred) {
      var list = D.items.filter(pred || function () { return true; });
      if (!list.length) list = D.items.slice();
      G.torus = buildTorus(list); G.hover = {};
    },
    nudge: function (dx, dy) { G.pend.x += dx; G.pend.y += dy; },
    get ok() { return G.ok; }
  };
})();
