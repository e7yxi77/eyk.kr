/* eyk.kr — 소리(배경음 + 효과음). 소리 파일 없이 Web Audio API 로 그 자리에서 합성한다.
   밖으로 내보내는 것은 window.PhSound 하나: isOn · setOn · toggle · ui · onChange · level · bands
   자동 재생 규칙 — AudioContext 는 사용자 제스처(pointerdown · keydown · touchend) 안에서만 만들거나 깨운다.
   기본은 꺼짐. 켜 둔 상태(localStorage 'eyk-sound' = '1')여도 첫 제스처 전에는 소리를 내지 않는다. */
(function (W, D) {
  'use strict';
  if (W.PhSound) return;

  var AC = W.AudioContext || W.webkitAudioContext;
  var NAV = W.navigator || {};
  var KEY = 'eyk-sound';
  var BPM = 84, STEP = 60 / BPM / 4;          // 16분음표 하나 = 0.179초
  var LOOK = 0.15, TICK_MS = 25;              // 25ms 마다 AudioContext 시간 0.15초 앞까지 예약
  var LOW = /Android|iPhone|iPad|iPod|Mobile/i.test(NAV.userAgent || '') || (NAV.hardwareConcurrency || 8) <= 4;
  var MAXN = LOW ? 110 : 170;                 // 음악 임시 노드 상한 — 넘으면 플럭·반짝임·틱부터 건너뛴다

  /* 크기(선형 배율) — 오프라인 렌더로 재어 맞춘 값 */
  var LV = { pad: 0.036, bass: 0.052, pluck: 0.13, spark: 0.085, tick: 0.037, air: 0.077, out: 0.5 };
  var UIV = { click: 0.26, hover: 0.05, whoosh: 0.7, riser: 0.185, swipe: 0.3, chime: 0.091, tap: 0.3, drop: 0.5 };
  /* level() 눈금(dB) · bands() 기준 스펙트럼(이 음악의 보통 크기 = BD_MID, 그보다 BD_RANGE dB 크면 +1) */
  var LV_LO = -34.5, LV_HI = -17.5;
  var MUFF_OPEN = 20000, MUFF_SHUT = 300;      // 문의 창: 저역 통과 주파수(열림 → 닫힘)
  var SP_DRY = 0.5, SP_WET = 1.8;              // 공간(스크롤 맨 아래): 건조 1 → 0.5 · 잔향으로 더 보냄 0 → 1.8
  var BD_A = -49, BD_K = 420, BD_S = 11, BD_MID = 0.35, BD_RANGE = 18;   // 420Hz 까지 평평, 그 위로 옥타브당 -11dB(오프라인 측정)

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function msNow() { return W.performance && W.performance.now ? W.performance.now() : Date.now(); }
  function noop() {}
  function num(a, b) { return a - b; }
  function avg(a) { for (var s = 0, i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
  function db(x) { return x > 0 ? 20 * Math.log(x) / Math.LN10 : -Infinity; }
  function rng(seed) {                         // 씨앗이 같으면 같은 곡(시험용), 실제로는 매번 다른 씨앗
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function loadOn() { try { return W.localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function saveOn(v) { try { W.localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* 저장 못 해도 소리는 바뀐다 */ } }

  /* ---------- 소리 재료: 파형 · 잡음 · 잔향 임펄스 ---------- */
  function wave(c, n, fn) {
    var re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (var k = 1; k <= n; k++) im[k] = fn(k);
    return c.createPeriodicWave(re, im);
  }
  function noise(c, sec, chs, pink, R) {
    var sr = c.sampleRate, len = Math.floor(sr * sec), X = Math.floor(sr * 0.05), b = c.createBuffer(chs, len + X, sr), k, i;
    for (k = 0; k < chs; k++) {
      var d = b.getChannelData(k), b0 = 0, b1 = 0, b2 = 0, w;
      for (i = 0; i < len + X; i++) {
        w = R() * 2 - 1;
        if (pink) { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
        else d[i] = w * 0.9;
      }
      for (i = 0; i < X; i++) { var x = i / X; d[i] = d[i] * x + d[len + i] * (1 - x); }   // 고리 이음매를 매끄럽게
    }
    b.le = len / sr;                            // 고리 끝 — 여기서 처음으로 돌아가면 이음매가 없다
    return b;
  }
  function impulse(c, sec, R) {                 // 지수 감쇠 스테레오 잡음(꼬리로 갈수록 어둡게)
    var sr = c.sampleRate, len = Math.floor(sr * sec), pre = Math.floor(sr * 0.012), fade = sr * 0.004;
    var b = c.createBuffer(2, len, sr), k = Math.exp(-6.9 / (sr * (sec - 0.012)));
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), env = 1, lp = 0, i, j;
      for (i = pre; i < len; i++) {
        j = i - pre;
        lp += (0.88 - 0.72 * j / (len - pre)) * ((R() * 2 - 1) - lp);
        d[i] = lp * env * (j < fade ? j / fade : 1);
        env *= k;
      }
    }
    return b;
  }

  /* ---------- 소리 길(그래프) ----------
     장면 엔진(앰비언트 · 그루브)마다 버스 셋(건조 · 잔향 보냄 · 딜레이 보냄) → 음악 페이드(m*) → 합 → 먹먹하게(문의 창) → 분석기
       → inp → vis(탭 숨김) → 압축기(리미터) → out
     건조 신호는 '공간'(스크롤 깊이)만큼 잔향 쪽으로 더 보낸다 · 음악 소스의 detune 에는 bend(테이프 속도, 센트)가 붙는다
     효과음 → inp (잔향이 필요한 것만 revIn 으로도 보냄) */
  function build(c, R, low) {
    var G = {}, i, P = !!c.createStereoPanner;
    function gain(v, to) { var g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    function filt(type, f, q, to) { var x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; if (to) x.connect(to); return x; }
    function pan(v, to) { var x; if (P) { x = c.createStereoPanner(); x.pan.value = v; } else x = c.createGain(); x.connect(to); return x; }

    G.out = gain(LV.out, c.destination);
    var cp = c.createDynamicsCompressor();
    cp.threshold.value = -10; cp.knee.value = 3; cp.ratio.value = 20; cp.attack.value = 0.002; cp.release.value = 0.25;
    cp.connect(G.out);
    G.vis = gain(1, cp);
    G.inp = gain(1, G.vis);
    G.ui = gain(1, G.inp);

    var an = c.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.72; an.connect(G.inp); G.an = an;
    G.muff = filt('lowpass', MUFF_OPEN, 0.7, an);      // 문의 창이 열리면 300Hz 까지 닫힌다(참고 사이트 결)
    G.sum = gain(1, G.muff);

    var cv = c.createConvolver(); cv.buffer = impulse(c, low ? 3.0 : 3.4, R);
    cv.connect(gain(0.85, G.sum)); G.conv = cv;
    G.revIn = filt('highpass', 230, 0.6, cv);

    G.dlyIn = gain(1); G.dlyIn.channelCount = 1; G.dlyIn.channelCountMode = 'explicit';
    var dl = c.createDelay(2), dr = c.createDelay(2), f1 = gain(0.42), f2 = gain(0.42), mg = c.createChannelMerger(2), dOut = gain(0.5, G.sum);
    dl.delayTime.value = STEP * 3; dr.delayTime.value = STEP * 3;           // 점8분 핑퐁
    G.dlyIn.connect(filt('highpass', 300, 0.7, filt('lowpass', 3600, 0.7, dl)));
    dl.connect(f1); f1.connect(filt('lowpass', 2600, 0.5, dr)); dr.connect(f2); f2.connect(dl);
    dl.connect(mg, 0, 0); dr.connect(mg, 0, 1); mg.connect(dOut);
    dOut.connect(gain(0.2, G.revIn));

    G.mDry = gain(0); G.mRev = gain(0, G.revIn); G.mDly = gain(0, G.dlyIn);
    G.spDry = gain(1, G.sum); G.spWet = gain(0, G.revIn);        // 공간: 건조 ↓ · 잔향 ↑
    G.mDry.connect(G.spDry); G.mDry.connect(G.spWet);

    G.bend = null;                               // 테이프 속도(센트) — 소스마다 detune 에 연결, 끝나면 끊는다
    if (c.createConstantSource) { try { G.bend = c.createConstantSource(); G.bend.offset.value = 0; G.bend.start(0); } catch (e) { G.bend = null; } }

    var A = G.A = { dry: gain(0, G.mDry), rev: gain(0, G.mRev), dly: gain(0, G.mDly) };   // 앰비언트(격자) 엔진 버스
    G.pump = gain(1, A.dry);                     // 박마다 살짝 숨쉬기(패드 · 베이스)
    G.padLP = filt('lowpass', 600, 0.7);
    G.padLP.connect(G.pump); G.padLP.connect(gain(0.55, A.rev));
    G.padBus = gain(1, filt('highpass', 110, 0.5, G.padLP));
    G.padPan = []; for (i = 0; i < 5; i++) G.padPan.push(pan(-0.7 + 0.35 * i, G.padBus));
    G.bassBus = gain(0, G.pump);
    var plk = gain(1, A.dry); plk.connect(gain(0.3, A.rev)); plk.connect(gain(0.45, A.dly));
    G.plkPan = [-0.55, -0.2, 0.2, 0.55].map(function (v) { return pan(v, plk); });
    var spk = gain(1); spk.connect(gain(0.45, A.dry)); spk.connect(gain(0.9, A.rev)); spk.connect(gain(0.5, A.dly));
    G.spkPan = [-0.5, 0, 0.5].map(function (v) { return pan(v, spk); });
    var tk = gain(1, A.dry); tk.connect(gain(0.1, A.rev));
    G.tickPan = [0.3, -0.25].map(function (v) { return pan(v, tk); });
    G.airG = gain(0, A.dry); G.airG.connect(gain(0.3, A.rev));
    G.airBP = filt('bandpass', 900, 0.8, G.airG);
    G.lay = { pad: G.padBus, bass: G.bassBus, pluck: plk, spark: spk, tick: tk, air: G.airG };   // 시험: 층 하나만 듣기

    G.wv = {
      saw: wave(c, 40, function (n) { return 1 / n / (1 + (n / 9) * (n / 9)); }),                          // 부드러운 톱니
      hol: wave(c, 24, function (n) { return (n % 2 ? 1 : 0.25) / Math.pow(n, 1.3) / (1 + (n / 7) * (n / 7)); }), // 속 빈 삼각
      plk: wave(c, 32, function (n) { return 1 / Math.pow(n, 1.1); }),
      sub: wave(c, 3, function (n) { return [0, 1, 0.3, 0.08][n]; })                                       // 사인 + 작은 배음(작은 스피커용)
    };
    G.white = noise(c, 2, 1, false, R);
    G.pink = noise(c, 4, 2, true, R);
    return G;
  }

  /* ---------- 노드 수명: 끝난 음은 stop + disconnect ---------- */
  function Reg(bend) { return { v: {}, id: 0, live: 0, max: 0, made: 0, freed: 0, voices: 0, bend: bend || null }; }
  function hold(RG, srcs, nodes, extra, bp) {    // srcs 의 마지막 소스가 가장 늦게 끝나야 한다 · bp = 테이프 속도를 받을 detune 들
    var v = extra || {}, i;
    v.id = ++RG.id; v.srcs = srcs; v.nodes = nodes;
    if (bp && RG.bend) {
      v.bp = [];
      for (i = 0; i < bp.length; i++) if (bp[i]) { try { RG.bend.connect(bp[i]); v.bp.push(bp[i]); } catch (e) { /* 못 붙이면 음정만 그대로 */ } }
    }
    RG.v[v.id] = v; RG.live += nodes.length; RG.made += nodes.length; RG.voices++;
    if (RG.live > RG.max) RG.max = RG.live;
    srcs[srcs.length - 1].onended = function () { drop(RG, v); };
    return v;
  }
  function drop(RG, v) {
    if (!RG.v[v.id]) return;
    delete RG.v[v.id];
    var i;
    if (v.bp) for (i = 0; i < v.bp.length; i++) { try { RG.bend.disconnect(v.bp[i]); } catch (e) { /* 이미 끊김 */ } }
    for (i = 0; i < v.nodes.length; i++) { try { v.nodes[i].disconnect(); } catch (e) { /* 이미 끊김 */ } }
    RG.live -= v.nodes.length; RG.freed += v.nodes.length; RG.voices--;
  }
  function killAll(RG, t) {
    for (var k in RG.v) {
      var v = RG.v[k];
      for (var i = 0; i < v.srcs.length; i++) { try { v.srcs[i].onended = null; v.srcs[i].stop(t); } catch (e) { /* 이미 멈춤 */ } }
      drop(RG, v);
    }
  }

  /* ---------- 페이드: 지금 값에서 이어서 직선으로(끊김 없이) ---------- */
  function Fader(params, v0) {
    var F = { a: v0, b: v0, t0: 0, t1: 0 }, i;
    for (i = 0; i < params.length; i++) params[i].value = v0;
    F.val = function (t) { if (t >= F.t1) return F.b; if (t <= F.t0) return F.a; return F.a + (F.b - F.a) * (t - F.t0) / (F.t1 - F.t0); };
    F.to = function (v, dur, t) {
      var x = F.val(t), j, p;
      for (j = 0; j < params.length; j++) { p = params[j]; p.cancelScheduledValues(t); p.setValueAtTime(x, t); p.linearRampToValueAtTime(v, t + dur); }
      F.a = x; F.b = v; F.t0 = t; F.t1 = t + dur;
    };
    return F;
  }

  /* ---------- 분석기 읽기: level() · bands() ---------- */
  function Meter(an, sr) {
    var td = new Float32Array(an.fftSize), tb = null, fd = new Float32Array(an.frequencyBinCount);
    var M = { lv: 0, tl: -1e9, tf: -1e9 };
    M.raw = function () {
      var s = 0, i, x;
      if (an.getFloatTimeDomainData) { an.getFloatTimeDomainData(td); for (i = 0; i < td.length; i++) { x = td[i]; s += x * x; } }
      else { tb = tb || new Uint8Array(an.fftSize); an.getByteTimeDomainData(tb); for (i = 0; i < tb.length; i++) { x = (tb[i] - 128) / 128; s += x * x; } }
      return Math.sqrt(s / td.length);
    };
    M.map = function (r) { return r > 1e-7 ? clamp((db(r) - LV_LO) / (LV_HI - LV_LO), 0, 1) : 0; };
    M.level = function (now) {                   // 같은 프레임 안 재호출은 계산 안 함
      if (now - M.tl < 6) return M.lv;
      var dt = clamp((now - M.tl) / 1000, 0.001, 0.25), x = M.map(M.raw());
      M.tl = now;
      M.lv += (x - M.lv) * (1 - Math.exp(-dt / (x > M.lv ? 0.05 : 0.22)));
      return M.lv;
    };
    M.bandsDb = function (n, now, abs) {         // 대역별 평균 파워(dB). abs 가 아니면 기준 스펙트럼과의 차이
      if (now - M.tf >= 6) { an.getFloatFrequencyData(fd); M.tf = now; }
      var N = fd.length, hz = sr / an.fftSize, lo = 45, hi = Math.min(14000, sr / 2), out = new Array(n), i, k;
      for (i = 0; i < n; i++) {
        var f0 = lo * Math.pow(hi / lo, i / n), f1 = lo * Math.pow(hi / lo, (i + 1) / n), fc = Math.sqrt(f0 * f1);
        var k0 = Math.max(1, Math.floor(f0 / hz)), k1 = Math.min(N, Math.max(k0 + 1, Math.ceil(f1 / hz))), p = 0;
        for (k = k0; k < k1; k++) p += Math.pow(10, fd[k] / 10);
        var x = p > 0 ? 10 * Math.log(p / (k1 - k0)) / Math.LN10 : -Infinity;
        out[i] = abs ? x : x - (BD_A - BD_S * Math.max(0, Math.log(fc / BD_K) / Math.LN2));
      }
      return out;
    };
    M.bands = function (n, now) {
      var r = M.bandsDb(n, now);
      for (var i = 0; i < n; i++) r[i] = clamp(BD_MID + r[i] / BD_RANGE, 0, 1) || 0;
      return r;
    };
    return M;
  }
  function centers(n, sr) {                     // bands(n) 각 막대의 가운데 주파수(시험 출력용)
    var lo = 45, hi = Math.min(14000, sr / 2), out = [];
    for (var i = 0; i < n; i++) out.push(Math.round(lo * Math.pow(hi / lo, (i + 0.5) / n)));
    return out;
  }

  /* ---------- 음악(생성형 앰비언트) ----------
     피치 클래스: C0 C#1 D2 D#3 E4 F5 F#6 G7 G#8 A9 A#10 B11
     r = 화음 뿌리, b = 베이스 MIDI, core = 화음음(뿌리 위 5도는 가끔 뺌), ten = 텐션, nx = 다음 화음 [번호, 무게] */
  var CH = {
    L: [ // D 리디안(G#)
      { n: 'Dmaj9(#11)', r: 2, b: 38, core: [6, 9, 1], ten: [4, 8], nx: [[1, 5], [3, 1], [2, 1]] },
      { n: 'E/D', r: 4, b: 38, core: [4, 8, 11], ten: [6, 1], nx: [[2, 3], [5, 2], [0, 1]] },
      { n: 'F#m7', r: 6, b: 42, core: [9, 1, 4], ten: [8, 11], nx: [[3, 4], [4, 1]] },
      { n: 'Bm11', r: 11, b: 35, core: [2, 6, 9], ten: [1, 4], nx: [[4, 3], [0, 2], [1, 1]] },
      { n: 'Amaj9', r: 9, b: 45, core: [1, 4, 8], ten: [11, 6], nx: [[0, 4], [3, 1], [1, 1]] },
      { n: 'C#m7', r: 1, b: 37, core: [4, 8, 11], ten: [6], nx: [[3, 3], [2, 1]] }
    ],
    M: [ // B 단조(G)
      { n: 'Bm9', r: 11, b: 35, core: [2, 6, 9], ten: [1, 4], nx: [[1, 4], [4, 1], [2, 1]] },
      { n: 'Gmaj7(#11)', r: 7, b: 43, core: [11, 2, 6], ten: [9, 1], nx: [[2, 4], [3, 1], [4, 1]] },
      { n: 'Dmaj9', r: 2, b: 38, core: [6, 9, 1], ten: [4, 11], nx: [[3, 4], [4, 1], [1, 1]] },
      { n: 'Aadd9', r: 9, b: 45, core: [1, 4, 11], ten: [6], nx: [[0, 4], [5, 1], [4, 1]] },
      { n: 'Em9', r: 4, b: 40, core: [7, 11, 2], ten: [6, 9], nx: [[5, 2], [1, 2], [2, 1]] },
      { n: 'F#m7', r: 6, b: 42, core: [9, 1, 4], ten: [11], nx: [[0, 3], [1, 2]] }
    ]
  };
  var ENTRY = { L: [0, 1], M: [0, 1] };
  /* 큰 흐름: 구간마다 목표값을 정하고 마디마다 천천히 다가간다. n = 화음 수, dur = 화음 길이(16분음표 수) */
  var SECT = {
    float:  { pad: 0.9,  arp: 0,    bright: 0.22, tick: 0,    pump: 0,    spark: 0.24, bass: 0.55, air: 1,    n: [2, 3], dur: [[48, 5], [64, 3]] },
    drift:  { pad: 1,    arp: 0.4,  bright: 0.42, tick: 0,    pump: 0,    spark: 0.14, bass: 0.85, air: 0.85, n: [3, 5], dur: [[48, 6], [32, 1], [64, 2]] },
    pulse:  { pad: 0.95, arp: 0.55, bright: 0.58, tick: 0.65, pump: 0.6,  spark: 0.08, bass: 1,    air: 0.6,  n: [4, 6], dur: [[48, 7], [32, 2], [64, 1]] },
    bloom:  { pad: 1.05, arp: 0.7,  bright: 0.85, tick: 0.9,  pump: 0.85, spark: 0.26, bass: 1,    air: 0.7,  n: [3, 5], dur: [[48, 6], [64, 2]] },
    breath: { pad: 0.82, arp: 0.12, bright: 0.28, tick: 0,    pump: 0,    spark: 0.3,  bass: 0.65, air: 1,    n: [2, 4], dur: [[64, 5], [48, 3]] }
  };
  var FLOW = {
    float: [['drift', 1]],
    drift: [['pulse', 3], ['bloom', 1], ['breath', 1]],
    pulse: [['bloom', 3], ['drift', 2], ['breath', 1]],
    bloom: [['breath', 2], ['drift', 2], ['pulse', 1]],
    breath: [['drift', 3], ['pulse', 1]]
  };
  var ACC = [1, 0.35, 0.6, 0.4, 0.85, 0.35, 0.6, 0.45, 0.95, 0.35, 0.6, 0.4, 0.85, 0.35, 0.6, 0.5];   // 16분 자리별 강세

  function vl(a, b) {                           // 성부 진행 거리(작을수록 매끄럽다)
    if (!b) return 0;
    var s = 0, i, j, d, m;
    for (i = 0; i < a.length; i++) { m = 99; for (j = 0; j < b.length; j++) { d = Math.abs(a[i] - b[j]); if (d < m) m = d; } s += m; }
    for (j = 0; j < b.length; j++) { m = 99; for (i = 0; i < a.length; i++) { d = Math.abs(a[i] - b[j]); if (d < m) m = d; } s += m * 0.5; }
    return s;
  }

  function Engine(c, G, seed, low, rt) {
    var R = rng(seed), RG = Reg(G.bend), S = null, cur = {}, tgt = {}, MAXN = low ? 110 : 170;
    rt = rt || function () { return 1; };       // 테이프 속도(박자도 같이 느려지고 빨라진다)
    function rf(a, b) { return a + (b - a) * R(); }
    function ri(a, b) { return a + Math.floor(R() * (b - a + 1)); }
    function pick(a) { return a[Math.floor(R() * a.length)]; }
    function wpick(l) {
      var s = 0, i, x;
      for (i = 0; i < l.length; i++) s += l[i][1];
      x = R() * s;
      for (i = 0; i < l.length; i++) { x -= l[i][1]; if (x < 0) return l[i][0]; }
      return l[l.length - 1][0];
    }
    function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

    function setSection(name) {
      var p = SECT[name], k;
      S.sect = name; S.left = ri(p.n[0], p.n[1]);
      for (k in p) if (typeof p[k] === 'number') tgt[k] = clamp(p[k] * rf(0.88, 1.1), 0, 1.15);
      tgt.reg = ri(61, 66); S.arpLo = ri(60, 66);
      if (!S.pat || R() < 0.5) S.pat = newPattern();
      S.pat.base = ri(0, 3);
      S.hist.push(name); if (S.hist.length > 32) S.hist.shift();
    }
    function nextSection() {
      setSection(wpick(FLOW[S.sect]));
      if (S.chords >= 3 && R() < 0.4) S.swap = true;            // 가끔 D 리디안 ↔ B 단조
    }
    function newPattern() {                     // 아르페지오 무늬: 3~8 음 고리 + 자리마다 문턱값(밀도가 오르면 차례로 켜짐)
      var L = pick([3, 4, 4, 5, 6, 6, 8]), sh = pick(['up', 'up', 'ud', 'walk', 'down', 'skip']), cell = [], gate = [], i, p = 0;
      for (i = 0; i < L; i++) {
        if (sh === 'up') cell.push(i);
        else if (sh === 'down') cell.push(L - 1 - i);
        else if (sh === 'ud') cell.push(i <= L / 2 ? i : L - i);
        else if (sh === 'skip') cell.push((i * 2) % (L + 1));
        else { cell.push(p); p = clamp(p + pick([-2, -1, 1, 1, 2]), 0, 6); }
      }
      for (i = 0; i < 16; i++) gate.push(R());
      return { L: L, cell: cell, gate: gate, base: 0 };
    }
    function voicePad(ch, prev, center) {       // 전위 · 텐션을 무작위로 여럿 만들고 앞 화음과 가장 매끄러운 것을 고른다
      var best = null, bs = 1e9, k, i, n;
      function rel(x, y) { return ((x - ch.r + 12) % 12) - ((y - ch.r + 12) % 12); }
      for (k = 0; k < 20; k++) {
        var pcs = ch.core.slice(), fi = pcs.indexOf((ch.r + 7) % 12);
        if (fi >= 0 && R() < 0.35) pcs.splice(fi, 1);
        var tn = shuffle(ch.ten.slice()), nt = R() < 0.2 ? 0 : (R() < 0.6 ? 1 : 2);
        for (i = 0; i < nt && i < tn.length; i++) pcs.push(tn[i]);
        pcs.sort(rel);
        var r0 = Math.floor(R() * pcs.length), ord = pcs.slice(r0).concat(pcs.slice(0, r0)), v = [], cu = center - 6 + Math.floor(R() * 5);
        for (i = 0; i < ord.length; i++) { n = cu + ((ord[i] - cu) % 12 + 12) % 12; v.push(n); cu = n + 1; }
        if (v.length >= 4 && R() < 0.5) { v[v.length - 2] -= 12; v.sort(num); }
        if (v[0] < 50 || v[v.length - 1] > 81) continue;
        var ok = true;
        for (i = 1; i < v.length; i++) if (v[i] === v[i - 1] || (v[i - 1] < 57 && v[i] - v[i - 1] < 3)) { ok = false; break; }
        if (!ok) continue;
        var sc = vl(v, prev) + Math.abs(avg(v) - center) * 0.6 + R() * 3;
        if (sc < bs) { bs = sc; best = v; }
      }
      if (!best) {
        best = []; var c0 = center - 5;
        for (i = 0; i < ch.core.length; i++) best.push(c0 + ((ch.core[i] - c0) % 12 + 12) % 12);
        best.sort(num);
      }
      return best;
    }
    function pool(ch, v) {                      // 아르페지오가 쓸 음: 화음음 + 고른 텐션 + 뿌리, 약 두 옥타브
      var has = {}, i, m, out = [];
      for (i = 0; i < ch.core.length; i++) has[ch.core[i]] = 1;
      for (i = 0; i < v.length; i++) has[v[i] % 12] = 1;
      has[ch.b % 12] = 1;
      for (m = S.arpLo; m <= S.arpLo + 21; m++) if (has[m % 12]) out.push(m);
      return out;
    }

    function start(t0) {
      S = { step: 0, t: t0, next: 0, left: 0, ci: -1, mode: R() < 0.5 ? 'L' : 'M', swap: false, voicing: null, pad: [], bass: null,
            pool: null, pat: null, hist: [], chords: 0, sparkAt: -1, closeAt: -1, closeF: 600, closeTau: 2, panRot: 0, name: '', sect: '', arpLo: 62,
            n: { pad: 0, pluck: 0, spark: 0, tick: 0 } };
      tgt = {}; setSection('float'); S.left = 1;                 // 처음 화음 하나(약 9초)는 떠 있다가 아르페지오가 들어온다
      cur = {}; for (var k in tgt) cur[k] = tgt[k];
      var f = G.padLP.frequency; f.cancelScheduledValues(t0); f.setValueAtTime(500, t0);
      var p = G.pump.gain; p.cancelScheduledValues(t0); p.setValueAtTime(1, t0);
      var b = G.bassBus.gain; b.cancelScheduledValues(t0); b.setValueAtTime(LV.bass * cur.bass, t0);
      var pb = G.padBus.gain; pb.cancelScheduledValues(t0); pb.setValueAtTime(cur.pad, t0);
      var a = G.airBP.frequency; a.cancelScheduledValues(t0); a.setValueAtTime(900, t0);
      airOn(t0);
    }
    function run(now) {
      if (!S) return;
      if (S.t < now - 1) { var j = Math.floor((now - S.t) / STEP); j -= j % 16; S.step += j; S.t += j * STEP; }   // 오래 멈췄으면 마디 단위로 한 번에 건너뛴다
      if (S.t < now - 0.05) { while (S.t < now) adv(true, now); }   // 조금 밀린 만큼은 소리 없이 건너뛴다
      var h = now + LOOK;
      while (S.t < h) adv(false, now);
    }
    function adv(silent, now) {
      var s = S.step, t = S.t < now ? now + 0.005 : S.t;
      try {
        if (s % 16 === 0) bar(s, t);
        if (s >= S.next) chord(s, t);
        if (s === S.closeAt) G.padLP.frequency.setTargetAtTime(S.closeF, t, S.closeTau);
        if (!silent) {
          if (s === S.sparkAt) sparkle(t);
          if (s % 4 === 0 && cur.pump > 0.04) pump(t);
          arp(s, t);
          tick(s, t);
        }
      } finally { S.step = s + 1; S.t += STEP / rt(S.t); }   // 악기에서 오류가 나도 박은 넘어간다(같은 박을 되풀이하지 않게)
    }
    function bar(s, t) {
      for (var k in tgt) cur[k] += (tgt[k] - cur[k]) * 0.2;
      G.bassBus.gain.setTargetAtTime(LV.bass * cur.bass, t, 1.2);
      G.padBus.gain.setTargetAtTime(cur.pad, t, 1.5);
      var P = S.pat;                            // 무늬를 조금씩 바꾼다
      P.gate[ri(0, 15)] = R();
      if (R() < 0.5) P.gate[ri(0, 15)] = R();
      if (R() < 0.2) P.cell[ri(0, P.L - 1)] = ri(0, 6);
      if (R() < 0.04) { var b0 = P.base; S.pat = newPattern(); S.pat.base = b0; }
      if (R() < cur.spark * 0.55) S.sparkAt = s + ri(0, 15);
    }
    function chord(s, t) {
      if (S.left <= 0) nextSection();
      S.left--;
      var idx;
      if (S.swap) { S.swap = false; S.mode = S.mode === 'L' ? 'M' : 'L'; idx = pick(ENTRY[S.mode]); }
      else if (S.ci < 0) idx = pick(ENTRY[S.mode]);
      else idx = wpick(CH[S.mode][S.ci].nx);
      S.ci = idx;
      var ch = CH[S.mode][idx], len = wpick(SECT[S.sect].dur), dur = len * STEP;
      S.next = s + len; S.chords++; S.name = ch.n;
      var v = voicePad(ch, S.voicing, Math.round(cur.reg));
      padChange(t, v); S.voicing = v; S.pool = pool(ch, v);
      bassChange(t, ch.b);
      var hi = 380 + 2700 * Math.pow(cur.bright, 1.3) * rf(0.8, 1.15), lo = hi * rf(0.55, 0.75);
      G.padLP.frequency.setTargetAtTime(hi, t, dur * 0.2);               // 화음마다 천천히 열리고
      S.closeAt = s + Math.round(len * 0.58); S.closeF = lo; S.closeTau = dur * 0.22;   // 뒤쪽에서 천천히 닫힌다
      G.airBP.frequency.setTargetAtTime(rf(350, 2600), t, dur * 0.35);
      G.airG.gain.setTargetAtTime(LV.air * cur.air * rf(0.55, 1.2), t, dur * 0.3);
    }
    function padChange(t, notes) {              // 같은 음은 이어 두고(가끔), 나머지는 풀고 새로 건다
      var old = S.pad, keep = [], used = [], i, j;
      S.panRot = (S.panRot + ri(1, 4)) % 5;
      for (i = 0; i < old.length; i++) {
        j = notes.indexOf(old[i].m);
        if (j >= 0 && !used[j] && old[i].age < 2 && R() < 0.75) { used[j] = 1; old[i].age++; keep.push(old[i]); }
        else padOff(old[i], t);
      }
      for (i = 0; i < notes.length; i++) if (!used[i]) keep.push(padOn(t, notes[i], (i + S.panRot) % 5));
      S.pad = keep;
    }
    function padOn(t, m, pi) {
      var f = mtof(m), a = c.createOscillator(), b = c.createOscillator(), g = c.createGain();
      var d = rf(4, 8), atk = rf(1.8, 3.2), lvl = LV.pad * (m > 74 ? 0.7 : m < 55 ? 0.85 : 1) * rf(0.85, 1.05);
      a.setPeriodicWave(G.wv.saw); b.setPeriodicWave(G.wv.hol);
      a.frequency.value = f; b.frequency.value = f;
      a.detune.setValueAtTime(-d, t); a.detune.linearRampToValueAtTime(-d + rf(-5, 5), t + 16);   // 아주 느린 음정 흔들림
      b.detune.setValueAtTime(d, t); b.detune.linearRampToValueAtTime(d + rf(-5, 5), t + 16);
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + atk);
      a.connect(g); b.connect(g); g.connect(G.padPan[pi]);
      a.start(t); b.start(t);
      S.n.pad++;
      return hold(RG, [a, b], [a, b, g], { m: m, g: g, age: 0, up: t + atk }, [a.detune, b.detune]);
    }
    function padOff(v, t) {
      var tt = Math.max(t, v.up);
      v.g.gain.setTargetAtTime(0, tt, 0.95);
      v.srcs[0].stop(tt + 5.6); v.srcs[1].stop(tt + 5.6);   // -51dB 에서 멈춤(딸깍 없음)
    }
    function bassChange(t, m) {
      var o = S.bass;
      if (o && o.m === m) return;               // 같은 베이스면 그대로 잇는다
      if (o) { o.g.gain.setTargetAtTime(0, t, 0.25); o.srcs[0].stop(t + 2); }
      var x = c.createOscillator(), g = c.createGain();
      x.setPeriodicWave(G.wv.sub); x.frequency.value = mtof(m);
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t + 0.02, 0.35);
      x.connect(g); g.connect(G.bassBus); x.start(t);
      S.bass = hold(RG, [x], [x, g], { m: m, g: g }, [x.detune]);
    }
    function arp(s, t) {
      var d = cur.arp * (low ? 0.85 : 1), k = s % 16, P = S.pat, pl = S.pool;
      if (d < 0.04 || !pl || !pl.length || P.gate[k] >= d * ACC[k] || RG.live > MAXN) return;
      var n = pl.length, i = P.base + P.cell[s % P.L];
      if (i >= n) i = Math.max(0, 2 * (n - 1) - i);
      var m = pl[clamp(i, 0, n - 1)];
      if (R() < 0.05 && m + 12 <= 93) m += 12;
      pluck(t + R() * 0.006, m, (0.5 + 0.45 * ACC[k]) * rf(0.72, 1));
    }
    function pluck(t, m, vel) {
      var f = mtof(m), o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      var dec = 0.17 + 0.2 * (1 - cur.arp) + rf(0, 0.06);
      o.setPeriodicWave(G.wv.plk); o.frequency.value = f; o.detune.value = rf(-4, 4);
      lp.type = 'lowpass'; lp.Q.value = 1.8;
      lp.frequency.setValueAtTime(Math.min(9000, f * (2.2 + 6 * vel * (0.35 + cur.bright))), t);
      lp.frequency.setTargetAtTime(Math.max(f * 1.15, 400), t + 0.004, 0.1);
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LV.pluck * vel * (m > 76 ? 0.85 : 1), t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, dec);
      o.connect(lp); lp.connect(g); g.connect(G.plkPan[ri(0, G.plkPan.length - 1)]);
      o.start(t); o.stop(t + 0.01 + dec * 7);
      S.n.pluck++;
      hold(RG, [o], [o, lp, g], null, [o.detune]);
    }
    function sparkle(t) {                       // 드물게 높은 반짝임 하나(긴 잔향 · 딜레이)
      if (RG.live > MAXN || !S.voicing) return;
      var pc = S.voicing[ri(0, S.voicing.length - 1)] % 12, m = 86 + ((pc - 86) % 12 + 12) % 12;
      if (R() < 0.3) m -= 12;
      var f = mtof(m), a = c.createOscillator(), b = c.createOscillator(), ga = c.createGain(), gb = c.createGain(), A = LV.spark * rf(0.6, 1);
      a.type = 'sine'; b.type = 'sine'; a.frequency.value = f; b.frequency.value = f * 2; b.detune.value = rf(-6, 6);
      ga.gain.value = 0; ga.gain.setValueAtTime(0, t); ga.gain.linearRampToValueAtTime(A, t + 0.012); ga.gain.setTargetAtTime(0, t + 0.012, 0.7);
      gb.gain.value = 0; gb.gain.setValueAtTime(0, t); gb.gain.linearRampToValueAtTime(A * 0.3, t + 0.006); gb.gain.setTargetAtTime(0, t + 0.006, 0.18);
      var p = G.spkPan[ri(0, G.spkPan.length - 1)];
      a.connect(ga); b.connect(gb); ga.connect(p); gb.connect(p);
      a.start(t); b.start(t); a.stop(t + 5); b.stop(t + 5);
      S.n.spark++;
      hold(RG, [a, b], [a, b, ga, gb], null, [a.detune, b.detune]);
    }
    function tick(s, t) {                       // 아주 미세한 틱(뒷박 8분 위주) — pulse · bloom 구간에서만
      var lv = cur.tick, k = s % 16;
      if (lv < 0.05) return;
      var off = k % 4 === 2, p = off ? 0.8 : (k % 2 === 1 ? 0.1 : 0);
      if (!(R() < p * lv) || RG.live > MAXN) return;
      var src = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
      src.buffer = G.white; hp.type = 'highpass'; hp.frequency.value = rf(6500, 9000); hp.Q.value = 0.7;
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LV.tick * lv * (off ? 1 : 0.5) * rf(0.7, 1), t + 0.0015);
      g.gain.setTargetAtTime(0, t + 0.0015, 0.012);
      src.connect(hp); hp.connect(g); g.connect(G.tickPan[off ? 0 : 1]);
      src.start(t, R() * 1.8, 0.09);
      S.n.tick++;
      hold(RG, [src], [src, hp, g], null, [src.detune]);
    }
    function pump(t) {
      var d = 0.2 * cur.pump, p = G.pump.gain;
      p.setTargetAtTime(1 - d, t, 0.012);
      p.setTargetAtTime(1, t + 0.06, 0.17);
    }
    function airOn(t) {
      var s = c.createBufferSource(), g = G.airG.gain;
      s.buffer = G.pink; s.loop = true; s.loopStart = 0; s.loopEnd = G.pink.le;
      s.connect(G.airBP); s.start(t, R() * 2);
      g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.setTargetAtTime(LV.air * cur.air, t, 1.2);
      hold(RG, [s], [s], null, [s.detune]);
    }
    function stop(t) {
      killAll(RG, t);
      S = null;
      var a = G.airG.gain, p = G.pump.gain;
      a.cancelScheduledValues(t); a.setValueAtTime(0, t);
      p.cancelScheduledValues(t); p.setValueAtTime(1, t);
    }
    function info() {
      var o = { kind: 'ambient', live: RG.live, liveMax: RG.max, made: RG.made, freed: RG.freed, voices: RG.voices };
      if (S) {
        o.section = S.sect; o.mode = S.mode === 'L' ? 'D 리디안' : 'B 단조'; o.chord = S.name; o.chords = S.chords;
        o.arp = +cur.arp.toFixed(2); o.bright = +cur.bright.toFixed(2); o.tick = +cur.tick.toFixed(2); o.pump = +cur.pump.toFixed(2);
        o.count = { pad: S.n.pad, pluck: S.n.pluck, spark: S.n.spark, tick: S.n.tick }; o.history = S.hist.slice();
      }
      return o;
    }
    return { start: start, run: run, stop: stop, info: info, reg: RG, bus: [G.A.dry.gain, G.A.rev.gain, G.A.dly.gain] };
  }

  /* ---------- 음악 2 · 3: 그루브(12-01 · 참고 사이트처럼 화면마다 다른 곡 — 소리 파일 없이 직접 합성) ----------
     house = 이력 상세(프로젝트): 116BPM · 포 온 더 플로어 킥 · 2 · 4 박 클랩 · 오프비트 햇 · 오프비트 베이스 · 코드 스탭 · 16분 아르페지오
     noir  = 소개(12-02 사용자 "다른 걸로 · phantom studio 음악과 비슷한 느낌" — 참고 곡을 받아 듣지 않고 분석한 결만 따름, 음 · 진행은 새로 씀):
             77BPM · 사단조 · 드럼 없이 8분 맥박(1 · 3 박 아주 약한 두근) · 마디마다 반음 이웃음을 거쳐 내려가는 깊은 저음 · D 지속음 위 16분 아르페지오 ·
             높은 두 음이 8분으로 번갈아 반짝임 · 느린 선율 · 어두운 화음(add9 · maj7#11 · m9 · 7b9 · m(maj9) · m7b5) · 4kHz 위를 깎아 먹먹하게
     wave  = 12-02 잠깐 쓴 신스웨이브(사용자 "다른 걸로" — 지금은 안 씀): 100BPM · 1 · 3 박 킥 · 2 · 4 박 게이트 리버브 스네어 ·
             8분 옥타브 베이스 · 두 겹 톱니 패드(킥마다 살짝 숨쉼) · 16분 아르페지오 · 미끄러지는 리드 · 구간 끝 탐 필인
     lofi  = 12-01 ~ 12-02 소개 곡(지금은 안 씀 · 되돌릴 때 makeEngine 에서 'wave' → 'lofi'): 80BPM 스윙 · FM 일렉트릭 피아노 · 붐뱁 · 바이닐 잡음
     화음 v = 근음 없는 보이싱(MIDI) · b = 베이스 · r8 = 마디 뒤 절반에 바뀌는 보이싱(서스4 → 3도) */
  var GV = {                                      // 층 크기(선형) — 오프라인 렌더로 재어 앰비언트와 비슷한 크기로 맞춘 값
    house: { kick: 0.265, clap: 0.094, hat: 0.023, ohat: 0.035, bass: 0.078, stab: 0.02, pad: 0.0094, arp: 0.039, rise: 0.039 },
    lofi:  { kick: 0.213, snare: 0.078, hat: 0.0185, bass: 0.078, ep: 0.03, mel: 0.021, hiss: 0.0085, crack: 0.0355 },
    wave:  { kick: 0.25, snare: 0.085, tom: 0.07, hat: 0.019, ohat: 0.028, bass: 0.07, pad: 0.0105, arp: 0.034, lead: 0.03, rise: 0.034 },
    noir:  { kick: 0.1, bass: 0.036, pad: 0.023, arp: 0.046, mel: 0.024, lead: 0.032 }   // 참고 곡과 대역 비율(저 · 중저 · 중)을 맞춘 값
  };
  var GROOVE = {
    house: {
      bpm: 116, swing: 0, first: 'groove',
      prog: [
        [{ n: 'F#m9', b: 42, v: [57, 61, 64, 68] }, { n: 'Dmaj9', b: 38, v: [57, 61, 64, 66] },
         { n: 'Amaj9', b: 45, v: [56, 59, 61, 64] }, { n: 'Esus4 → E', b: 40, v: [57, 59, 64, 66], r8: [56, 59, 64, 66] }],
        [{ n: 'Dmaj9', b: 38, v: [57, 61, 64, 66] }, { n: 'E6/9', b: 40, v: [56, 59, 61, 66] },
         { n: 'C#m7', b: 37, v: [56, 59, 61, 64] }, { n: 'F#m9', b: 42, v: [57, 61, 64, 68] }]
      ],
      sect: {
        groove: { kick: 1, clap: 1, hat: 1, bass: 1, stab: 1, pad: 0.6, arp: 0.3, prog: 0, bars: [8] },
        peak:   { kick: 1, clap: 1, hat: 1, bass: 1, stab: 1, pad: 0.9, arp: 0.8, prog: 1, bars: [8] },
        lift:   { kick: 0, clap: 0, hat: 0.5, bass: 0, stab: 1, pad: 1.7, arp: 0.9, prog: 0, bars: [4], rise: 1 }
      },
      flow: { groove: [['peak', 2], ['lift', 1], ['groove', 1]], peak: [['lift', 2], ['groove', 2]], lift: [['peak', 2], ['groove', 1]] }
    },
    lofi: {
      bpm: 80, swing: 0.22, first: 'main',
      prog: [
        [{ n: 'Dm9', b: 38, v: [53, 57, 60, 64] }, { n: 'G13', b: 43, v: [53, 59, 64, 69] },
         { n: 'Cmaj9', b: 36, v: [52, 59, 62, 67] }, { n: 'A7(b13)', b: 45, v: [55, 59, 61, 65] }],
        [{ n: 'Fmaj9', b: 41, v: [55, 57, 60, 64] }, { n: 'Em9', b: 40, v: [55, 59, 62, 66] },
         { n: 'Am9', b: 45, v: [55, 59, 60, 64] }, { n: 'G13', b: 43, v: [53, 59, 64, 69] }]
      ],
      sect: {
        main: { kick: 1, snare: 1, hat: 1, bass: 1, ep: 1, mel: 0.5, prog: 0, bars: [8] },
        turn: { kick: 1, snare: 1, hat: 1, bass: 1, ep: 1, mel: 0.7, prog: 1, bars: [8] },
        thin: { kick: 0, snare: 0, hat: 0.55, bass: 0.75, ep: 1, mel: 0.9, prog: 0, bars: [4] }
      },
      flow: { main: [['turn', 2], ['main', 1], ['thin', 1]], turn: [['main', 3], ['thin', 1]], thin: [['main', 2], ['turn', 1]] }
    },
    wave: {
      bpm: 100, swing: 0, first: 'cruise',
      prog: [
        [{ n: 'Am(add9)', b: 45, v: [57, 60, 64, 71] }, { n: 'Fmaj9', b: 41, v: [57, 60, 64, 67] },
         { n: 'Cmaj7', b: 36, v: [55, 59, 64, 67] }, { n: 'G(add9)', b: 43, v: [55, 59, 62, 69] }],
        [{ n: 'Fmaj9', b: 41, v: [57, 60, 64, 67] }, { n: 'G(add9)', b: 43, v: [55, 59, 62, 69] },
         { n: 'Am(add9)', b: 45, v: [57, 60, 64, 71] }, { n: 'Em7', b: 40, v: [55, 59, 62, 64] }]
      ],
      sect: {
        cruise: { kick: 1, snare: 1, hat: 0.7, bass: 1, pad: 1, arp: 0.85, lead: 0, prog: 0, bars: [8] },
        drive:  { kick: 1, snare: 1, hat: 1, bass: 1, pad: 1, arp: 1, lead: 0.85, prog: 1, bars: [8] },
        glide:  { kick: 0, snare: 0, hat: 0, bass: 0.6, pad: 1.35, arp: 0.8, lead: 0.5, prog: 0, bars: [4], rise: 1 }
      },
      flow: { cruise: [['drive', 3], ['glide', 1]], drive: [['cruise', 2], ['glide', 2]], glide: [['drive', 2], ['cruise', 1]] }
    },
    noir: {                                       // bl = 저음 [16분 자리, 음] · v = 바닥 화음 · os = 높은 두 음 · 아르페지오 지속음은 D4(62)
      bpm: 77, swing: 0, first: 'veil',
      prog: [
        [{ n: 'Gm(add9)', bl: [[0, 31], [10, 30], [13, 31]], v: [55, 58, 62, 69], os: [81, 82] },
         { n: 'Ebmaj9(#11)', bl: [[0, 39], [12, 38]], v: [55, 58, 62, 69], os: [82, 81] },
         { n: 'Cm9', bl: [[0, 36], [12, 34]], v: [58, 62, 63, 67], os: [79, 80] },
         { n: 'D7(b9)', bl: [[0, 38], [10, 37], [13, 38]], v: [54, 57, 60, 63], os: [78, 81] }],
        [{ n: 'Gm(maj9)', bl: [[0, 31], [12, 30]], v: [54, 58, 62, 69], os: [81, 82] },
         { n: 'Ebmaj9', bl: [[0, 39], [12, 41]], v: [55, 58, 62, 65], os: [82, 79] },
         { n: 'Am7(b5)', bl: [[0, 33], [8, 33]], v: [55, 60, 63, 67], os: [79, 80] },
         { n: 'D7(b9)', bl: [[0, 38], [12, 37]], v: [54, 57, 60, 63], os: [78, 81] }]
      ],
      sect: {
        veil:  { thump: 0, bass: 1, pad: 0.8, arp: 0.55, os: 0, mel: 0, prog: 0, bars: [4] },
        haze:  { thump: 1, bass: 1, pad: 1, arp: 1, os: 1, mel: 0.7, prog: 0, bars: [8] },
        deep:  { thump: 1, bass: 1, pad: 1, arp: 1, os: 0.8, mel: 0.9, prog: 1, bars: [8] },
        drift: { thump: 0, bass: 0.8, pad: 1.2, arp: 0.4, os: 0.6, mel: 0.5, prog: 0, bars: [4] }
      },
      flow: { veil: [['haze', 1]], haze: [['deep', 2], ['drift', 1], ['haze', 1]], deep: [['haze', 2], ['drift', 1]], drift: [['haze', 1], ['veil', 1]] }
    }
  };
  var ARPN = [0, 2, 0, 3, 1, 3, 0, 2, 0, 4, 0, 3, 1, 3, 2, 1];                             // 노와르 16분 아르페지오(0 = 지속음 D4)
  var MELR = [[[0, 12], [12, 4]], [[0, 16]], [[4, 8], [12, 4]], [[0, 6], [6, 10]]];          // 노와르 선율 리듬(한 마디 · [자리, 길이])
  var LEADR = [                                                                            // 신스웨이브 리드 리듬(두 마디 · [16분 자리, 길이])
    [[0, 4], [4, 4], [8, 6], [14, 2], [16, 8], [24, 6]],
    [[0, 6], [6, 2], [8, 4], [12, 4], [16, 6], [22, 2], [24, 8]],
    [[2, 2], [4, 4], [8, 8], [18, 2], [20, 4], [24, 8]]
  ];
  var STABS = [[0, 3, 6, 10, 12], [3, 6, 11, 14], [0, 6, 10, 14], [0, 3, 8, 11, 14]];   // 스탭 리듬(16분 자리)
  var PENTA = [69, 72, 74, 76, 79, 81, 84];                                               // 로파이 구절: C 장조 펜타토닉

  function Groove(c, G, kind, seed, low, rt) {
    var K = GROOVE[kind], V = GV[kind], R = rng(seed), RG = Reg(G.bend), MAXN = low ? 110 : 170, ST = 60 / K.bpm / 4, HOUSE = kind === 'house', WAVE = kind === 'wave', NOIR = kind === 'noir';
    var BRIGHT = HOUSE || WAVE;                   // 하우스 · 신스웨이브는 고음을 깎지 않는다
    var P = !!c.createStereoPanner, S = null;
    rt = rt || function () { return 1; };
    function rf(a, b) { return a + (b - a) * R(); }
    function ri(a, b) { return a + Math.floor(R() * (b - a + 1)); }
    function pick(a) { return a[Math.floor(R() * a.length)]; }
    function wpick(l) {
      var s = 0, i, x;
      for (i = 0; i < l.length; i++) s += l[i][1];
      x = R() * s;
      for (i = 0; i < l.length; i++) { x -= l[i][1]; if (x < 0) return l[i][0]; }
      return l[l.length - 1][0];
    }
    function gain(v, to) { var g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    function filt(type, f, q, to) { var x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; if (to) x.connect(to); return x; }
    function pan(v, to) { var x; if (P) { x = c.createStereoPanner(); x.pan.value = v; } else x = c.createGain(); x.connect(to); return x; }
    function env(g, t, a, pk, tau) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.setTargetAtTime(0, t + a, tau); }

    /* 버스: 층 → (건조 · 잔향 · 딜레이) → 음악 페이드 앞 */
    var X = { dry: gain(0, G.mDry), rev: gain(0, G.mRev), dly: gain(0, G.mDly) };
    var dryIn = BRIGHT ? X.dry : filt('lowpass', NOIR ? 3800 : 6500, 0.5, X.dry);   // 로파이: 고음을 조금 · 노와르: 4kHz 근처부터 깎는다(먹먹하게)
    var pump = gain(1, dryIn);                                                    // 하우스 · 신스웨이브: 킥마다 숨쉬기(베이스 · 스탭 · 패드)
    var drums = gain(1, dryIn); drums.connect(gain(HOUSE ? 0.06 : WAVE ? 0.12 : 0.1, X.rev));
    var hatPan = [pan(0.28, drums), pan(-0.22, drums)];
    var drSend = gain(HOUSE ? 0.3 : WAVE ? 0.5 : 0.22, X.rev);                   // 클랩 · 스네어 잔향(신스웨이브는 크게)
    var bassBus = filt('highpass', 32, 0.7, BRIGHT ? pump : dryIn);
    var padLP = filt('lowpass', WAVE ? 2300 : 1500, 0.6, pump); padLP.connect(gain(WAVE ? 0.5 : 0.6, X.rev));
    var pPan = WAVE ? [-0.5, -0.17, 0.17, 0.5].map(function (v) { return pan(v, padLP); }) : null;   // 신스웨이브 패드: 음마다 좌우로 펼침
    var tonal = gain(1, pump); tonal.connect(gain(0.28, X.rev)); tonal.connect(gain(HOUSE ? 0.22 : WAVE ? 0.3 : 0.16, X.dly));
    var tPan = [-0.45, -0.15, 0.15, 0.45].map(function (v) { return pan(v, tonal); });
    var lead = gain(1, dryIn); lead.connect(gain(0.4, X.rev)); lead.connect(gain(0.5, X.dly));
    var lPan = [-0.35, 0.35].map(function (v) { return pan(v, lead); });
    var epBus = null;
    if (!BRIGHT && !NOIR) { epBus = gain(0.88, tonal); }                          // 로파이: 일렉트릭 피아노(떨림은 start 에서)

    /* ---------- 악기 ---------- */
    function kick(t, vel) {
      var o = c.createOscillator(), g = c.createGain(), n = c.createBufferSource(), hp = c.createBiquadFilter(), gc = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(HOUSE ? 150 : WAVE ? 140 : NOIR ? 92 : 118, t); o.frequency.exponentialRampToValueAtTime(HOUSE ? 46 : WAVE ? 48 : NOIR ? 41 : 44, t + (HOUSE ? 0.09 : WAVE ? 0.08 : NOIR ? 0.13 : 0.11));
      env(g, t, NOIR ? 0.006 : 0.002, V.kick * vel, HOUSE ? 0.13 : WAVE ? 0.16 : NOIR ? 0.2 : 0.17);
      o.connect(g); g.connect(drums);
      if (NOIR) {                                 // 노와르: 딸깍 잡음 없이 낮은 두근만
        o.start(t); o.stop(t + 1);
        hold(RG, [o], [o, g], null, [o.detune]);
      } else {
        n.buffer = G.white; hp.type = 'highpass'; hp.frequency.value = 1800; hp.Q.value = 0.7;
        env(gc, t, 0.0008, V.kick * 0.22 * vel, 0.004);
        n.connect(hp); hp.connect(gc); gc.connect(drums);
        n.start(t, R() * 1.5, 0.03); o.start(t); o.stop(t + 1);
        hold(RG, [n, o], [o, g, n, hp, gc], null, [o.detune, n.detune]);
      }
      if (BRIGHT) { var p = pump.gain; p.setTargetAtTime(HOUSE ? 0.42 : 0.62, t, 0.008); p.setTargetAtTime(1, t + 0.07, HOUSE ? 0.11 : 0.16); }
      S.n.kick++;
    }
    function gsnare(t, vel) {                     // 신스웨이브 스네어: 잡음이 짧게 머물다 뚝 끊긴다(80년대 게이트 리버브 결) + 몸통
      var n = c.createBufferSource(), hp = c.createBiquadFilter(), bp = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), go = c.createGain(), A = V.snare * vel;
      n.buffer = G.white; hp.type = 'highpass'; hp.frequency.value = 350; hp.Q.value = 0.6; bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.45;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + 0.0015);
      g.gain.setTargetAtTime(A * 0.42, t + 0.002, 0.035);                         // 머묾
      g.gain.setTargetAtTime(0, t + 0.2, 0.012);                                  // 문이 닫힘
      o.type = 'triangle'; o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(168, t + 0.07);
      env(go, t, 0.001, A * 0.6, 0.05);
      n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(drums); g.connect(drSend); o.connect(go); go.connect(drums); go.connect(drSend);
      o.start(t); o.stop(t + 0.35); n.start(t, R() * 1.5, 0.4);
      hold(RG, [o, n], [n, hp, bp, g, o, go], null, [n.detune, o.detune]);
      S.n.snare++;
    }
    function tom(t, f, vel) {                     // 신스웨이브 구간 끝 필인: 내려가는 사인 + 약한 잡음
      if (RG.live > MAXN) return;
      var o = c.createOscillator(), g = c.createGain(), A = V.tom * vel;
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.35);
      env(g, t, 0.002, A, 0.16);
      o.connect(g); g.connect(drums); g.connect(drSend);
      o.start(t); o.stop(t + 1);
      hold(RG, [o], [o, g], null, [o.detune]);
      S.n.tom++;
    }
    function clap(t, vel) {                       // 잡음 세 번 톡톡 + 꼬리
      var n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), A = V.clap * vel, k, tk;
      n.buffer = G.white; bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 0.9;
      g.gain.setValueAtTime(0, t);
      for (k = 0; k < 3; k++) { tk = t + k * 0.011; g.gain.setValueAtTime(A * 0.75, tk); g.gain.setTargetAtTime(0, tk + 0.001, 0.004); }
      g.gain.setValueAtTime(A, t + 0.033); g.gain.setTargetAtTime(0, t + 0.034, 0.07);
      n.connect(bp); bp.connect(g); g.connect(drums); g.connect(drSend);
      n.start(t, R() * 1.5, 0.5);
      hold(RG, [n], [n, bp, g], null, [n.detune]);
      S.n.clap++;
    }
    function snare(t, vel) {                      // 로파이 스네어: 잡음 + 낮은 몸통
      var n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), go = c.createGain(), A = V.snare * vel;
      n.buffer = G.white; bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
      env(g, t, 0.001, A, 0.085);
      o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(158, t + 0.06);
      env(go, t, 0.001, A * 0.55, 0.045);
      n.connect(bp); bp.connect(g); g.connect(drums); g.connect(drSend); o.connect(go); go.connect(drums);
      o.start(t); o.stop(t + 0.3); n.start(t, R() * 1.5, 0.5);
      hold(RG, [o, n], [n, bp, g, o, go], null, [n.detune, o.detune]);
      S.n.snare++;
    }
    function hat(t, vel, open) {
      if (RG.live > MAXN) return;
      var n = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = G.white; hp.type = 'highpass'; hp.frequency.value = HOUSE ? (open ? 7000 : 8600) : WAVE ? (open ? 6400 : 7800) : 5200; hp.Q.value = 0.8;
      env(g, t, 0.001, (open ? V.ohat : V.hat) * vel, open ? 0.055 : 0.016);
      n.connect(hp); hp.connect(g); g.connect(hatPan[open ? 0 : 1]);
      n.start(t, R() * 1.8, open ? 0.4 : 0.12);
      hold(RG, [n], [n, hp, g], null, [n.detune]);
      S.n.hat++;
    }
    function bass(t, m, vel, len) {
      var f = mtof(m), o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g2 = c.createGain(), g = c.createGain(), A = V.bass * vel;
      o.setPeriodicWave(G.wv.sub); o.frequency.value = f;
      if (HOUSE) { o2.setPeriodicWave(G.wv.saw); lp.Q.value = 3; lp.frequency.setValueAtTime(950, t); lp.frequency.setTargetAtTime(300, t + 0.003, 0.06); g2.gain.value = 0.35; }
      else if (WAVE) { o2.setPeriodicWave(G.wv.saw); lp.Q.value = 2.2; lp.frequency.setValueAtTime(1500, t); lp.frequency.setTargetAtTime(420, t + 0.003, 0.07); g2.gain.value = 0.5; }
      else { o2.type = 'triangle'; lp.Q.value = 0.6; lp.frequency.value = 700; g2.gain.value = 0.3; }
      o2.frequency.value = f; lp.type = 'lowpass';
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + (HOUSE ? 0.006 : WAVE ? 0.005 : NOIR ? 0.05 : 0.012));
      g.gain.setTargetAtTime(A * (HOUSE ? 0.55 : WAVE ? 0.6 : NOIR ? 0.82 : 0.7), t + 0.012, HOUSE ? 0.08 : WAVE ? 0.12 : NOIR ? 0.6 : 0.4);
      g.gain.setTargetAtTime(0, t + len, BRIGHT ? 0.03 : NOIR ? 0.09 : 0.08);
      o.connect(g); o2.connect(lp); lp.connect(g2); g2.connect(g); g.connect(bassBus);
      var e = t + len + (NOIR ? 0.8 : 0.5); o.start(t); o2.start(t); o.stop(e); o2.stop(e);
      hold(RG, [o, o2], [o, o2, lp, g2, g], null, [o.detune, o2.detune]);
      S.n.bass++;
    }
    function stab(t, notes, vel, len) {           // 하우스 코드 스탭: 톱니 두 겹 · 빠르게 닫히는 필터
      if (RG.live > MAXN) return;
      for (var i = 0; i < notes.length; i++) {
        var f = mtof(notes[i]), o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), A = V.stab * vel;
        o.setPeriodicWave(G.wv.saw); o2.setPeriodicWave(G.wv.saw); o.frequency.value = f; o2.frequency.value = f; o.detune.value = -7; o2.detune.value = 7;
        lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(Math.min(9000, f * (4 + 6 * vel)), t); lp.frequency.setTargetAtTime(f * 1.6, t + 0.005, 0.1);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + 0.004); g.gain.setTargetAtTime(A * 0.28, t + 0.004, 0.08); g.gain.setTargetAtTime(0, t + len, 0.06);
        o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(tPan[i % tPan.length]);
        var e = t + len + 0.5; o.start(t); o2.start(t); o.stop(e); o2.stop(e);
        hold(RG, [o, o2], [o, o2, lp, g], null, [o.detune, o2.detune]);
      }
      S.n.stab++;
    }
    function pad(t, notes, lvl, len) {            // 하우스 바닥 화음(작게, 한 마디) · 노와르는 폰에서도 · 천천히 차오르고 길게 남는다
      if ((low && !NOIR) || lvl < 0.05) return;
      for (var i = 0; i < notes.length; i++) {
        var o = c.createOscillator(), g = c.createGain(), A = V.pad * lvl;
        o.setPeriodicWave(G.wv.hol); o.frequency.value = mtof(notes[i]); o.detune.value = (i % 2 ? 6 : -6);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + (NOIR ? 0.9 : 0.35)); g.gain.setTargetAtTime(0, t + len, NOIR ? 0.45 : 0.25);
        o.connect(g); g.connect(padLP); o.start(t); o.stop(t + len + (NOIR ? 2.8 : 1.6));
        hold(RG, [o], [o, g], null, [o.detune]);
      }
    }
    function wpad(t, notes, lvl, len) {           // 신스웨이브 바닥 화음: 음마다 톱니 둘(±10센트 · 폰은 하나) · 천천히 들어온다
      if (lvl < 0.05) return;
      for (var i = 0; i < notes.length; i++) {
        var f = mtof(notes[i]), g = c.createGain(), A = V.pad * lvl * (low ? 1.6 : 1), oo = [], k;
        for (k = 0; k < (low ? 1 : 2); k++) {
          var o = c.createOscillator(); o.setPeriodicWave(G.wv.saw); o.frequency.value = f; o.detune.value = low ? 0 : (k ? 10 : -10) + rf(-2, 2);
          o.connect(g); oo.push(o);
        }
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + 0.28); g.gain.setTargetAtTime(A * 0.8, t + 0.28, 0.6); g.gain.setTargetAtTime(0, t + len, 0.22);
        g.connect(pPan[i % pPan.length]);
        for (k = 0; k < oo.length; k++) { oo[k].start(t); oo[k].stop(t + len + 1.4); }
        hold(RG, oo, oo.concat([g]), null, oo.map(function (x) { return x.detune; }));
      }
      S.n.pad++;
    }
    function leadNote(t, m, sec, vel) {           // 신스웨이브 리드(이름 주의: lead 는 위의 버스 이름): 톱니 + 속 빈 삼각 · 앞 음에서 미끄러져 들어오고 늦게 떨림
      var f = mtof(m), f0 = S.lm && Math.abs(S.lm - m) <= 7 ? mtof(S.lm) : f, o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      var lfo = c.createOscillator(), lg = c.createGain(), A = V.lead * vel, e = t + sec + (NOIR ? 1.8 : 0.9);
      o1.setPeriodicWave(NOIR ? G.wv.hol : G.wv.saw); o2.setPeriodicWave(G.wv.hol); o1.detune.value = NOIR ? -5 : -7; o2.detune.value = NOIR ? 5 : 7;
      [o1, o2].forEach(function (o) { o.frequency.setValueAtTime(f0, t); if (f0 !== f) o.frequency.exponentialRampToValueAtTime(f, t + (NOIR ? 0.12 : 0.06)); });
      lp.type = 'lowpass'; lp.Q.value = NOIR ? 0.8 : 1.2;
      lp.frequency.setValueAtTime(Math.min(8000, f * (NOIR ? 2.2 : 5)), t); lp.frequency.setTargetAtTime(Math.min(6000, f * (NOIR ? 1.6 : 3)), t + 0.01, 0.3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + (NOIR ? 0.14 : 0.018));
      g.gain.setTargetAtTime(A * (NOIR ? 0.85 : 0.75), t + (NOIR ? 0.15 : 0.02), 0.25); g.gain.setTargetAtTime(0, t + sec, NOIR ? 0.35 : 0.1);
      lfo.frequency.value = NOIR ? 4.6 : 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + (NOIR ? 0.5 : 0.22)); lg.gain.linearRampToValueAtTime(NOIR ? 9 : 13, t + (NOIR ? 1.1 : 0.6));   // 떨림 ±13센트(노와르 ±9 · 늦게)
      lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(lPan[R() < 0.5 ? 0 : 1]);
      lfo.start(t); o1.start(t); o2.start(t); lfo.stop(e); o1.stop(e); o2.stop(e);
      hold(RG, [lfo, o1, o2], [lfo, lg, o1, o2, lp, g], null, [o1.detune, o2.detune]);
      S.lm = m; S.n.lead++;
    }
    function pluck(t, m, vel) {                   // 하우스 · 신스웨이브 16분 아르페지오 · 노와르는 둥글고 먹먹한 뜯음(속 빈 삼각 · 낮은 필터)
      if (RG.live > MAXN) return;
      var f = mtof(m), o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), dec = WAVE ? rf(0.11, 0.17) : NOIR ? rf(0.18, 0.26) : rf(0.09, 0.15);
      o.setPeriodicWave(NOIR ? G.wv.hol : G.wv.plk); o.frequency.value = f; o.detune.value = rf(-4, 4);
      lp.type = 'lowpass'; lp.Q.value = NOIR ? 0.9 : 1.6;
      if (NOIR) { lp.frequency.setValueAtTime(Math.min(3200, f * (2 + 2 * vel)), t); lp.frequency.setTargetAtTime(Math.max(f * 1.05, 380), t + 0.006, 0.12); }
      else { lp.frequency.setValueAtTime(Math.min(9000, f * (3 + 4 * vel)), t); lp.frequency.setTargetAtTime(Math.max(f * 1.2, 500), t + 0.004, 0.08); }
      env(g, t, NOIR ? 0.006 : 0.003, V.arp * vel, dec);
      o.connect(lp); lp.connect(g); g.connect(NOIR ? tPan[ri(1, 2)] : lPan[R() < 0.5 ? 0 : 1]);
      o.start(t); o.stop(t + 0.02 + dec * 7);
      hold(RG, [o], [o, lp, g], null, [o.detune]);
      S.n.arp++;
    }
    function ep(t, m, vel) {                      // 로파이 일렉트릭 피아노: FM(비율 1) · 치는 순간 밝고 빨리 둥글어진다
      var f = mtof(m), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      var A = V.ep * vel * (m > 70 ? 0.8 : 1), dec = m < 58 ? 1.9 : 1.4;
      car.type = 'sine'; mod.type = 'sine'; car.frequency.value = f; mod.frequency.value = f;
      mg.gain.setValueAtTime(f * (1.1 + 1.2 * vel), t); mg.gain.setTargetAtTime(f * 0.16, t + 0.002, 0.28);
      env(g, t, 0.004, A, dec);
      mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(epBus);
      var e = t + dec * 6; car.start(t); mod.start(t); car.stop(e); mod.stop(e);
      S.n.ep++;
      return hold(RG, [mod, car], [car, mod, mg, g], { g: g, t: t }, [car.detune, mod.detune]);
    }
    function epChord(t, notes, vel) {             // 앞 화음은 놓고, 아래에서 위로 살짝 흩어 친다
      var old = S.ep, i;
      for (i = 0; i < old.length; i++) {
        var v = old[i]; if (!RG.v[v.id]) continue;
        var tt = Math.max(t, v.t + 0.01);
        v.g.gain.setTargetAtTime(0, tt, 0.09);
        try { v.srcs[0].stop(tt + 0.7); v.srcs[1].stop(tt + 0.7); } catch (e) { /* 옛 사파리: 두 번째 stop 오류 — 소리는 위에서 이미 줄였다 */ }
      }
      S.ep = [];
      for (i = 0; i < notes.length; i++) S.ep.push(ep(t + i * rf(0.008, 0.016), notes[i], vel * rf(0.8, 1) * (i === notes.length - 1 ? 1.1 : 1)));
    }
    function bell(t, m, vel) {                    // 로파이 구절: 부드러운 종(FM 비율 2) · 노와르: 높은 두 음 반짝임(더 여리고 짧게)
      if (NOIR && RG.live > MAXN) return;
      var f = mtof(m), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      car.type = 'sine'; mod.type = 'sine'; car.frequency.value = f; mod.frequency.value = f * 2;
      mg.gain.setValueAtTime(f * (NOIR ? 0.45 : 0.9), t); mg.gain.setTargetAtTime(f * (NOIR ? 0.05 : 0.1), t + 0.002, NOIR ? 0.08 : 0.15);
      env(g, t, NOIR ? 0.012 : 0.005, V.mel * vel, NOIR ? 0.32 : 0.55);
      mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(lPan[R() < 0.5 ? 0 : 1]);
      var e = t + (NOIR ? 2.2 : 3.6); car.start(t); mod.start(t); car.stop(e); mod.stop(e);
      hold(RG, [mod, car], [car, mod, mg, g], null, [car.detune, mod.detune]);
      S.n.mel++;
    }
    function rise(t, len) {                       // 하우스: 다음 구간 직전 한 마디 동안 잡음이 차오른다
      var n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = G.white; n.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(7000, t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(V.rise, t + len * 0.95); g.gain.linearRampToValueAtTime(0, t + len + 0.03);
      n.connect(bp); bp.connect(g); g.connect(tonal);
      n.start(t, R() * 1.5); n.stop(t + len + 0.06);
      hold(RG, [n], [n, bp, g], null, [n.detune]);
    }
    function longOn(t) {                          // 로파이: 바이닐(쉬 · 톡톡) · 피아노 떨림 · 테이프 흔들림
      if (BRIGHT || NOIR) return;
      var h = c.createBufferSource(), hl = c.createBiquadFilter(), hg = c.createGain();
      h.buffer = G.pink; h.loop = true; h.loopStart = 0; h.loopEnd = G.pink.le;
      hl.type = 'lowpass'; hl.frequency.value = 5000; hl.Q.value = 0.5;
      hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(V.hiss, t + 1.5);
      h.connect(hl); hl.connect(hg); hg.connect(X.dry); h.start(t, R() * 2);
      hold(RG, [h], [h, hl, hg], null, [h.detune]);
      if (!G.crackle) G.crackle = crackle(c, 4, R);
      var k = c.createBufferSource(), kh = c.createBiquadFilter(), kg = c.createGain();
      k.buffer = G.crackle; k.loop = true; kh.type = 'highpass'; kh.frequency.value = 900; kh.Q.value = 0.5; kg.gain.value = V.crack;
      k.connect(kh); kh.connect(kg); kg.connect(X.dry); k.start(t, R() * 3);
      hold(RG, [k], [k, kh, kg], null, [k.detune]);
      var lfo = c.createOscillator(), lg = c.createGain();        // 피아노 떨림 4.3Hz
      lfo.frequency.value = 4.3; lg.gain.value = 0.12; lfo.connect(lg); lg.connect(epBus.gain); lfo.start(t);
      hold(RG, [lfo], [lfo, lg]);
      if (G.bend) {                                                // 테이프 흔들림 ±7센트(전체 음정)
        var w = c.createOscillator(), wg = c.createGain();
        w.frequency.value = 0.42; wg.gain.value = 7; w.connect(wg); wg.connect(G.bend.offset); w.start(t);
        hold(RG, [w], [w, wg]);
      }
    }

    /* ---------- 박 예약 ---------- */
    function setSect(name) {
      var p = K.sect[name];
      S.sect = name; S.p = p; S.left = pick(p.bars); S.sp = ri(0, STABS.length - 1);
      S.hist.push(name); if (S.hist.length > 32) S.hist.shift();
    }
    function start(t0) {
      S = { step: 0, t: t0, bar: -1, left: 0, sect: '', p: null, ch: null, name: '', sp: 0, ap: 0, ep: [], ph: [], re: 10, kv: false, last: false, lm: 0, fill: false,
            hist: [], n: { kick: 0, clap: 0, snare: 0, tom: 0, hat: 0, bass: 0, stab: 0, pad: 0, arp: 0, ep: 0, mel: 0, lead: 0 } };
      setSect(K.first);
      longOn(t0);
    }
    function run(now) {
      if (!S) return;
      if (S.t < now - 1) { var j = Math.floor((now - S.t) / ST); j -= j % 16; S.step += j; S.t += j * ST; S.bar += j / 16; }
      if (S.t < now - 0.05) { while (S.t < now) adv(true, now); }
      var h = now + LOOK;
      while (S.t < h) adv(false, now);
    }
    function adv(silent, now) {
      var s = S.step, k = s % 16, t = S.t < now ? now + 0.005 : S.t;
      try {
        if (k === 0) bar();
        if (!silent) {
          var sw = k % 2 ? K.swing * ST / rt(t) : 0;
          if (HOUSE) house(k, t + sw); else if (WAVE) synth(k, t + sw); else if (NOIR) noir(k, t + sw); else lofi(k, t + sw);
        }
      } finally { S.step = s + 1; S.t += ST / rt(S.t); }     // 악기에서 오류가 나도 박은 넘어간다
    }
    function bar() {
      S.bar++;
      if (S.left <= 0) setSect(wpick(K.flow[S.sect]));
      S.left--; S.last = S.left === 0;
      var pr = K.prog[S.p.prog], bi = ((S.bar % 4) + 4) % 4;
      S.ch = pr[bi]; S.nx = (S.last ? K.prog[0] : pr)[(bi + 1) % 4]; S.name = S.ch.n;
      if (R() < 0.25) S.sp = ri(0, STABS.length - 1);
      S.re = pick([6, 7, 10, 11]); S.kv = R() < 0.4;
      if (!BRIGHT && !NOIR && S.p.mel && S.bar % 2 === 0 && R() < S.p.mel) phrase();
      if (NOIR && S.p.mel && bi === 0 && !S.ph.length && R() < S.p.mel) noirPhrase(pr);
      if (WAVE) {
        if (S.p.lead && S.bar % 2 === 0 && !S.ph.length && R() < S.p.lead) leadPhrase();
        S.fill = S.last && S.p.snare && R() < 0.75;                              // 구간 마지막 마디: 탐 필인
      }
    }
    function noirPhrase(pr) {                     // 네 마디 느린 선율: 마디마다 그 화음 음(D4~F5)에서 앞 음과 가까운 음으로 · 넷째 마디는 가끔 쉰다
      var s0 = S.step, out = [], last = S.lm || 67;
      for (var j = 0; j < 4; j++) {
        var v = pr[j].v, cand = [], rh = pick(MELR), q;
        for (q = 0; q < v.length; q++) [v[q], v[q] + 12].forEach(function (x) { if (x >= 62 && x <= 77 && cand.indexOf(x) < 0) cand.push(x); });
        if (j === 3 && R() < 0.5) continue;
        for (q = 0; q < rh.length; q++) {
          cand.sort(function (a, b) { return Math.abs(a - last) - Math.abs(b - last); });
          var m = cand[Math.min(cand.length - 1, R() < 0.55 ? 1 : R() < 0.5 ? 0 : 2)];
          out.push({ s: s0 + j * 16 + rh[q][0], m: m, len: rh[q][1] }); last = m;
        }
      }
      S.ph = out;
    }
    function leadPhrase() {                       // 두 마디: 리듬 틀 하나 + 펜타토닉에서 한두 칸씩 걷기 · 끝 음은 길게
      var rh = pick(LEADR), i = ri(1, 4), s0 = S.step, out = [];
      for (var q = 0; q < rh.length; q++) {
        out.push({ s: s0 + rh[q][0], m: PENTA[i], len: rh[q][1] });
        i = clamp(i + pick([-2, -1, -1, 0, 1, 1, 2]), 0, PENTA.length - 2);
      }
      S.ph = out;
    }
    function phrase() {                           // 두 마디 안에 3~6 음, 펜타토닉에서 한두 칸씩 걷는다
      var pos = [2, 3, 6, 8, 10, 11, 14, 16, 19, 22, 24, 26], n = ri(3, 6), i = ri(1, 4), out = [], at = ri(0, 2), s0 = S.step;
      for (var q = 0; q < n && at < pos.length; q++) {
        out.push({ s: s0 + pos[at], m: PENTA[i] });
        at += ri(1, 2); i = clamp(i + pick([-2, -1, -1, 1, 1, 2]), 0, PENTA.length - 1);
      }
      S.ph = out;
    }
    function house(k, t) {
      var p = S.p, ch = S.ch, v = k >= 8 && ch.r8 ? ch.r8 : ch.v;
      if (p.kick && k % 4 === 0) kick(t, k === 0 ? 1 : 0.92);
      if (p.clap && (k === 4 || k === 12)) clap(t, rf(0.9, 1));
      if (p.hat) {
        if (k % 4 === 2) hat(t, p.hat * rf(0.85, 1), true);
        else if (R() < 0.85) hat(t, p.hat * (k % 2 ? 0.55 : 0.3) * rf(0.7, 1), false);
      }
      if (p.bass && k % 4 === 2) bass(t, ch.b + (k === 14 && R() < 0.3 ? 12 : 0), rf(0.85, 1), ST * 1.6);
      if (p.stab && STABS[S.sp].indexOf(k) >= 0) stab(t, v, p.stab * (k === 0 ? 1 : 0.82) * rf(0.85, 1), ST * 1.2);
      if (k === 0) pad(t, ch.v, p.pad, 16 * ST);
      if (p.arp > 0.04 && R() < p.arp * (0.45 + 0.55 * ACC[k])) {
        var pool = [v[0] + 12, v[1] + 12, v[2] + 12, v[3] + 12, v[1] + 24, v[2] + 24];
        pluck(t, pool[S.ap % pool.length], 0.6 + 0.4 * ACC[k]); S.ap += R() < 0.8 ? 1 : 2;
      }
      if (p.rise && S.last && k === 0) rise(t, 16 * ST);
    }
    function lofi(k, t) {
      var p = S.p, ch = S.ch;
      if (p.kick && (k === 0 || k === 10 || (k === 7 && S.kv) || (k === 15 && R() < 0.12))) kick(t, k === 0 ? 1 : 0.78);
      if (p.snare && (k === 4 || k === 12)) snare(t, rf(0.85, 1));
      if (p.snare && k === 15 && R() < 0.12) snare(t, 0.25);
      if (p.hat && (k % 2 === 0 || R() < 0.16)) hat(t, p.hat * (k % 4 === 0 ? 0.8 : k % 2 === 0 ? 0.55 : 0.3) * rf(0.7, 1), false);
      if (p.bass) {
        if (k === 0) bass(t, ch.b, p.bass, 9 * ST);
        else if (k === 10 && R() < 0.5) bass(t, ch.b + (R() < 0.5 ? 7 : 12), 0.7 * p.bass, 4 * ST);
        else if (k === 14 && R() < 0.35 && S.nx) bass(t, S.nx.b + (R() < 0.5 ? -1 : 1), 0.55 * p.bass, 2 * ST);
      }
      if (p.ep && (k === 0 || (k === S.re && R() < 0.7))) epChord(t, ch.v, k === 0 ? 1 : 0.6);
      while (S.ph.length && S.ph[0].s <= S.step) { var q = S.ph.shift(); if (q.s === S.step) bell(t, q.m, rf(0.7, 1)); }
    }
    function synth(k, t) {                        // 신스웨이브 한 칸(16분)
      var p = S.p, ch = S.ch, v = ch.v, fill = S.fill && k >= 12;
      if (p.kick && (k === 0 || k === 8 || (k === 10 && S.kv))) kick(t, k === 0 ? 1 : 0.9);
      if (p.snare && (k === 4 || (k === 12 && !fill))) gsnare(t, rf(0.92, 1));
      if (fill) tom(t, [196, 165, 131, 110][k - 12], k === 15 ? 1 : 0.85);
      if (p.hat) {
        if (k === 14 && !fill && R() < 0.5) hat(t, p.hat * 0.8, true);
        else if (k % 2 === 0) hat(t, p.hat * (k % 4 === 2 ? 0.75 : 0.5) * rf(0.8, 1), false);
        else if (p.hat >= 1 && R() < 0.7) hat(t, 0.32 * rf(0.7, 1), false);
      }
      if (p.bass && k % 2 === 0) bass(t, ch.b + (k % 4 === 2 ? 12 : 0), p.bass * (k % 4 === 0 ? 1 : 0.82) * rf(0.92, 1), ST * 1.7);
      if (k === 0) wpad(t, v, p.pad, 16 * ST / rt(t));
      if (p.arp > 0.04 && R() < p.arp * (0.72 + 0.28 * ACC[k])) {
        var pool = [v[0] + 12, v[1] + 12, v[2] + 12, v[3] + 12, v[2] + 24, v[1] + 24];
        pluck(t, pool[S.ap % pool.length], 0.55 + 0.45 * ACC[k]);
      }
      S.ap++;
      while (S.ph.length && S.ph[0].s <= S.step) { var q = S.ph.shift(); if (q.s === S.step) leadNote(t, q.m, q.len * ST / rt(t), rf(0.85, 1)); }
      if (p.rise && S.last && k === 0) rise(t, 16 * ST / rt(t));
    }
    function noir(k, t) {                         // 노와르 한 칸(16분)
      var p = S.p, ch = S.ch, v = ch.v, i;
      if (p.thump && (k === 0 || k === 8)) kick(t, k === 0 ? 1 : 0.75);
      if (p.bass) for (i = 0; i < ch.bl.length; i++) if (ch.bl[i][0] === k) {
        var nx = i + 1 < ch.bl.length ? ch.bl[i + 1][0] : 16;
        bass(t, ch.bl[i][1], p.bass * (i ? 0.85 : 1), Math.max(0.1, (nx - k) * ST / rt(t) - 0.03));
      }
      if (k === 0) pad(t, v, p.pad, 16 * ST / rt(t));
      if (p.arp > 0.04 && R() < (k % 2 === 0 ? 0.35 + 0.65 * p.arp : 0.45 * p.arp)) {
        var pool = [62, v[0], v[1], v[2], v[3] > 66 ? v[3] - 12 : v[3]];
        pluck(t, pool[ARPN[k]], 0.5 + 0.5 * ACC[k]);
      }
      if (p.os && k % 2 === 0) bell(t, ch.os[(k >> 1) % 2], p.os * (k % 8 === 0 ? 1 : 0.72) * rf(0.85, 1));
      while (S.ph.length && S.ph[0].s <= S.step) { var q = S.ph.shift(); if (q.s === S.step) leadNote(t, q.m, q.len * ST / rt(t), rf(0.85, 1)); }
    }
    function stop(t) { killAll(RG, t); S = null; }
    function info() {
      var o = { kind: kind, live: RG.live, liveMax: RG.max, made: RG.made, freed: RG.freed, voices: RG.voices };
      if (S) { o.section = S.sect; o.chord = S.name; o.bar = S.bar; o.count = S.n; o.history = S.hist.slice(); }
      return o;
    }
    return { start: start, run: run, stop: stop, info: info, reg: RG, bus: [X.dry.gain, X.rev.gain, X.dly.gain] };
  }
  function crackle(c, sec, R) {                   // 바이닐 톡톡: 드문드문 짧은 딸깍(크기 · 간격 제각각)
    var sr = c.sampleRate, len = Math.floor(sr * sec), b = c.createBuffer(1, len, sr), d = b.getChannelData(0), i, k, a, n = Math.floor(sec * 9);
    for (k = 0; k < n; k++) {
      i = Math.floor(R() * (len - 64)); a = (R() < 0.15 ? 1 : 0.35) * (R() < 0.5 ? -1 : 1) * (0.4 + 0.6 * R());
      for (var j = 0; j < 24; j++) d[i + j] += a * Math.exp(-j / 4) * (j % 2 ? -0.6 : 1);
    }
    return b;
  }

  /* ---------- 효과음 ---------- */
  function swell(p, pk, t, dur) {               // 점점 커지다가 끝에서 빨리 사라짐
    var N = 32, a = new Float32Array(N), i;
    for (i = 0; i < N; i++) a[i] = pk * Math.pow(i / (N - 1), 1.7);
    p.setValueCurveAtTime(a, t, dur * 0.88);
    p.linearRampToValueAtTime(0, t + dur);
  }
  function playUI(c, G, RG, name, o, t) {
    if (RG.live > 90) return;
    var R = Math.random, P = !!c.createStereoPanner, srcs = [], nodes = [], i;
    function osc(type, f) { var x = c.createOscillator(); x.type = type; x.frequency.value = f; nodes.push(x); srcs.push(x); return x; }
    function amp(v) { var x = c.createGain(); x.gain.value = v || 0; nodes.push(x); return x; }
    function bq(type, f, q) { var x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; nodes.push(x); return x; }
    function nz() { var x = c.createBufferSource(); x.buffer = G.white; nodes.push(x); srcs.push(x); return x; }
    function pan(v) { var x; if (P) { x = c.createStereoPanner(); x.pan.value = v; } else x = c.createGain(); nodes.push(x); return x; }
    function hit(g, a, pk, tau, t0) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(pk, t0 + a); g.gain.setTargetAtTime(0, t0 + a, tau); }

    if (name === 'click') {                     // 잡음 한 톨 + 높은 사인 블립, 약 40ms
      var n1 = nz(), h1 = bq('highpass', 3200, 0.7), g1 = amp(), o1 = osc('sine', 2300), g2 = amp();
      hit(g1, 0.0007, UIV.click * 0.55, 0.004, t);
      o1.frequency.setValueAtTime(2300, t); o1.frequency.exponentialRampToValueAtTime(1450, t + 0.035);
      hit(g2, 0.0015, UIV.click * 0.5, 0.011, t);
      n1.connect(h1); h1.connect(g1); g1.connect(G.ui); o1.connect(g2); g2.connect(G.ui);
      n1.start(t, R() * 1.5, 0.03); o1.start(t); o1.stop(t + 0.075);
    } else if (name === 'hover') {              // 거의 안 들리는 틱
      var o2 = osc('sine', 3000 + R() * 400), g3 = amp();
      hit(g3, 0.0008, UIV.hover, 0.005, t);
      o2.connect(g3); g3.connect(G.ui); o2.start(t); o2.stop(t + 0.04);
    } else if (name === 'whoosh') {             // 밴드패스 잡음이 위로 쓸림, 크기는 v 에 비례
      var v = o.v == null ? 0.6 : clamp(+o.v || 0, 0, 1);
      if (v < 0.02) return;
      var d = 0.3 + 0.1 * v, n2 = nz(), bp = bq('bandpass', 400, 1.1), g4 = amp(), p1 = pan(-0.3);
      bp.frequency.setValueAtTime(320 + 200 * v, t); bp.frequency.exponentialRampToValueAtTime(1900 + 2600 * v, t + d);
      g4.gain.setValueAtTime(0, t); g4.gain.linearRampToValueAtTime(UIV.whoosh * v, t + d * 0.4); g4.gain.exponentialRampToValueAtTime(0.0003, t + d);
      if (P) { p1.pan.setValueAtTime(-0.3, t); p1.pan.linearRampToValueAtTime(0.3, t + d); }
      n2.connect(bp); bp.connect(g4); g4.connect(p1); p1.connect(G.ui);
      n2.start(t, R() * 1.5, d + 0.02);
    } else if (name === 'riser') {              // 1.6초 상승: 잡음 쓸림 + 한 옥타브 오르는 D·A 두 음
      var dr = 1.6, n3 = nz(), bp2 = bq('bandpass', 300, 1.4), g5 = amp(), lp = bq('lowpass', 600, 0.9), g6 = amp(), sd = amp(0.4);
      var oa = osc('triangle', mtof(50)), ob = osc('triangle', mtof(57));
      n3.loop = true;
      bp2.frequency.setValueAtTime(260, t); bp2.frequency.exponentialRampToValueAtTime(6500, t + dr);
      oa.frequency.setValueAtTime(mtof(50), t); oa.frequency.exponentialRampToValueAtTime(mtof(62), t + dr);
      ob.frequency.setValueAtTime(mtof(57), t); ob.frequency.exponentialRampToValueAtTime(mtof(69), t + dr); ob.detune.value = 5;
      lp.frequency.setValueAtTime(600, t); lp.frequency.exponentialRampToValueAtTime(5200, t + dr);
      swell(g5.gain, UIV.riser * 0.8, t, dr); swell(g6.gain, UIV.riser * 0.45, t, dr);
      n3.connect(bp2); bp2.connect(g5); oa.connect(lp); ob.connect(lp); lp.connect(g6);
      g5.connect(G.ui); g6.connect(G.ui); g5.connect(sd); g6.connect(sd); sd.connect(G.revIn);
      n3.start(t, R() * 0.3); n3.stop(t + dr + 0.05); oa.start(t); ob.start(t); oa.stop(t + dr + 0.05); ob.stop(t + dr + 0.05);
    } else if (name === 'swipe') {              // 0.25초 아래로 쓸림
      var ds = 0.25, n4 = nz(), bp3 = bq('bandpass', 3600, 1.3), g7 = amp(), o3 = osc('sine', 1250), g8 = amp(), p2 = pan(0.28);
      bp3.frequency.setValueAtTime(3600, t); bp3.frequency.exponentialRampToValueAtTime(480, t + ds);
      g7.gain.setValueAtTime(0, t); g7.gain.linearRampToValueAtTime(UIV.swipe, t + 0.03); g7.gain.exponentialRampToValueAtTime(0.0003, t + ds);
      o3.frequency.setValueAtTime(1250, t); o3.frequency.exponentialRampToValueAtTime(420, t + ds);
      g8.gain.setValueAtTime(0, t); g8.gain.linearRampToValueAtTime(UIV.swipe * 0.22, t + 0.02); g8.gain.exponentialRampToValueAtTime(0.0003, t + ds);
      if (P) { p2.pan.setValueAtTime(0.28, t); p2.pan.linearRampToValueAtTime(-0.28, t + ds); }
      n4.connect(bp3); bp3.connect(g7); g7.connect(p2); o3.connect(g8); g8.connect(p2); p2.connect(G.ui);
      n4.start(t, R() * 1.6, ds + 0.02); o3.start(t); o3.stop(t + ds + 0.02);
    } else if (name === 'tap') {
      /* 아래 메뉴 누름(11-30 · 참고 사이트 메뉴 소리의 결을 따라 직접 합성 — 파일 없음):
         높은 잡음 틱 넷(40ms 간격 · 점점 커짐) 뒤 0.18초에 또렷한 딸깍(밴드패스 잡음 + 내려가는 높은 세모파) */
      var bus2 = amp(1), sd3 = amp(0.18);
      bus2.connect(G.ui); bus2.connect(sd3); sd3.connect(G.revIn);
      for (i = 0; i < 4; i++) {
        var nt = nz(), hpt = bq('highpass', 5200, 0.8), gt = amp(), tt0 = t + i * 0.04;
        hit(gt, 0.0006, UIV.tap * (0.16 + 0.08 * i), 0.0035, tt0);
        nt.connect(hpt); hpt.connect(gt); gt.connect(bus2); nt.start(tt0, R() * 1.5, 0.03);
      }
      var tm = t + 0.18, n5 = nz(), bp4 = bq('bandpass', 5200, 1.2), g9 = amp(), o4 = osc('triangle', 4300), g10 = amp();
      hit(g9, 0.0008, UIV.tap, 0.03, tm);
      o4.frequency.setValueAtTime(4300, tm); o4.frequency.exponentialRampToValueAtTime(2900, tm + 0.09);
      hit(g10, 0.001, UIV.tap * 0.35, 0.025, tm);
      n5.connect(bp4); bp4.connect(g9); g9.connect(bus2); o4.connect(g10); g10.connect(bus2);
      n5.start(tm, R() * 1.5, 0.25); o4.start(tm); o4.stop(tm + 0.3);           // 마지막 소스(o4)가 가장 늦게 끝난다
    } else if (name === 'drop') {
      /* 메뉴로 화면을 옮길 때 낮게 내려가며 퍼지는 휙(약 1.6초 · 참고 사이트 swipe 소리의 결): 내려가는 낮은 사인 + 밴드패스 잡음 */
      var dd = 1.6, o5 = osc('sine', 190), g12 = amp(), n6 = nz(), bp5 = bq('bandpass', 520, 0.9), lp2 = bq('lowpass', 1400, 0.9), g11 = amp(), sd4 = amp(0.35), p3 = pan(0.25);
      n6.loop = true;
      bp5.frequency.setValueAtTime(520, t); bp5.frequency.exponentialRampToValueAtTime(110, t + dd);
      lp2.frequency.setValueAtTime(1400, t); lp2.frequency.exponentialRampToValueAtTime(220, t + dd);
      g11.gain.setValueAtTime(0, t); g11.gain.linearRampToValueAtTime(UIV.drop * 0.7, t + 0.35); g11.gain.setTargetAtTime(0, t + 0.45, 0.35);
      o5.frequency.setValueAtTime(190, t); o5.frequency.exponentialRampToValueAtTime(48, t + 1.1);
      g12.gain.setValueAtTime(0, t); g12.gain.linearRampToValueAtTime(UIV.drop * 0.55, t + 0.12); g12.gain.setTargetAtTime(0, t + 0.3, 0.3);
      if (P) { p3.pan.setValueAtTime(0.25, t); p3.pan.linearRampToValueAtTime(-0.25, t + dd); }
      o5.connect(g12); g12.connect(p3); n6.connect(bp5); bp5.connect(lp2); lp2.connect(g11); g11.connect(p3);
      p3.connect(G.ui); p3.connect(sd4); sd4.connect(G.revIn);
      o5.start(t); o5.stop(t + dd + 0.2); n6.start(t, R() * 0.5); n6.stop(t + dd + 0.4);   // 마지막 소스(n6)가 가장 늦게 끝난다
    } else if (name === 'open' || name === 'close') {   // 두 음 차임: 열기 A5→D6, 닫기 D6→A5
      var ns = name === 'open' ? [81, 86] : [86, 81], bus = amp(1), sd2 = amp(0.35);
      bus.connect(G.ui); bus.connect(sd2); sd2.connect(G.revIn);
      for (i = 0; i < 2; i++) {
        var tt = t + i * 0.08, f = mtof(ns[i]), a = osc('sine', f), b = osc('sine', f * 2), ga = amp(), gb = amp(), pk = UIV.chime * (i ? 0.8 : 1);
        b.detune.value = 3;
        hit(ga, 0.005, pk, 0.2, tt); hit(gb, 0.003, pk * 0.25, 0.06, tt);
        a.connect(ga); b.connect(gb); ga.connect(bus); gb.connect(bus);
        a.start(tt); b.start(tt); a.stop(tt + 1.3); b.stop(tt + 1.3);
      }
    } else return;
    if (srcs.length) hold(RG, srcs, nodes);
  }

  /* ---------- 켜기 · 끄기(실제 재생) ---------- */
  /* ---------- 테이프 속도(12-01 · 참고 사이트의 playbackRate 결) ----------
     r = 1 보통 · 0.5 반 속도(한 옥타브 아래 · 박자도 반). 음정은 bend(센트)로, 박자는 스케줄러가 rt(t) 로 나눠 맞춘다. */
  function cents(r) { return 1200 * Math.log(r) / Math.LN2; }
  function RateBox(G) {
    var B = { a: 1, b: 1, t0: 0, tau: 0.1 };
    B.at = function (t) { return t <= B.t0 ? B.a : B.b + (B.a - B.b) * Math.exp(-(t - B.t0) / B.tau); };
    B.set = function (r, tau, t) {
      var x = B.at(t);
      B.a = x; B.b = r; B.t0 = t; B.tau = tau;
      if (G.bend) { var p = G.bend.offset; p.cancelScheduledValues(t); p.setValueAtTime(cents(x), t); p.setTargetAtTime(cents(r), t, tau); }
    };
    return B;
  }
  function makeEngine(c, G, name, seed, low, rt) {
    return name === 'grid' ? Engine(c, G, seed, low, rt) : Groove(c, G, name === 'project' ? 'house' : 'noir', seed, low, rt);   // 소개 = 노와르(12-02 · 그 전 'wave' · 'lofi')
  }

  var on = loadOn(), ctx = null, G = null, UR = Reg(), meter = null, fM = null, fV = null, RB = null, seedBase = 0;
  var playing = false, timer = 0, tStop = 0, tSusp = 0, tVis = 0, lastGest = -1e9, lastWake = -1e9, subs = [], gapAt = {}, warned = false;
  var SCENES = { grid: 1, project: 1, other: 1 }, scene = 'grid', EN = {}, FE = {}, want = { rate: 1, space: 0, muff: false };

  function activeNow() {                        // 지금 사용자 제스처 안인가
    var ua = NAV.userActivation;
    if (ua && typeof ua.isActive === 'boolean') return ua.isActive;
    return msNow() - lastGest < 1000;
  }
  function create() {
    if (!AC) return false;
    var c;
    try { c = new AC({ latencyHint: 'balanced' }); } catch (e) { try { c = new AC(); } catch (e2) { return false; } }
    try {
      seedBase = (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
      G = build(c, rng(seedBase ^ 0x51ed27), LOW);
      RB = RateBox(G);
      fM = Fader([G.mDry.gain, G.mRev.gain, G.mDly.gain], 0);
      fV = Fader([G.vis.gain], 1);
      meter = Meter(G.an, c.sampleRate);
      G.muff.frequency.value = want.muff ? MUFF_SHUT : MUFF_OPEN;
      G.spDry.gain.value = 1 - SP_DRY * want.space; G.spWet.gain.value = SP_WET * want.space;
      var b = c.createBuffer(1, 1, c.sampleRate), s = c.createBufferSource();   // 옛 iOS 잠금 풀기(무음 1샘플)
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) {
      try { c.close(); } catch (x) { /* 무시 */ }
      G = meter = fM = fV = RB = null;
      return false;
    }
    ctx = c; EN = {}; FE = {};
    return true;
  }
  function eng(name) {                          // 장면 엔진은 처음 필요할 때 만든다(소개 쪽에선 격자 곡을 만들지 않는다)
    if (EN[name]) return EN[name];
    var e = makeEngine(ctx, G, name, (seedBase + (name === 'grid' ? 0 : name === 'project' ? 0x9e3779 : 0x7f4a7c)) >>> 0, LOW, RB.at);
    e.live = false; e.tOff = 0;
    EN[name] = e; FE[name] = Fader(e.bus, 0);
    return e;
  }
  function startScene(name, t, fade) {
    var e;
    try { e = eng(name); } catch (x) { return; }
    clearTimeout(e.tOff);
    if (!e.live) { e.live = true; e.start(t + 0.05); }
    FE[name].to(1, fade, t);
  }
  function stopScene(name, t, fade) {
    var e = EN[name]; if (!e || !e.live) return;
    FE[name].to(0, fade, t);
    clearTimeout(e.tOff);
    e.tOff = setTimeout(function () { if (scene !== name && e.live && ctx) { e.live = false; e.stop(ctx.currentTime); } }, fade * 1000 + 200);
  }
  function setScene(name) {                     // 격자 ↔ 프로젝트(상세) — 앞 곡은 0.7초에 빠지고 새 곡은 1.1초에 들어온다
    if (!SCENES[name] || name === scene) return scene;
    var old = scene; scene = name;
    if (playing && ctx) { var t = ctx.currentTime; stopScene(old, t, 0.7); startScene(name, t, 1.1); }
    return scene;
  }
  function loop() {
    if (!playing || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    for (var k in EN) {
      if (!EN[k].live) continue;
      try { EN[k].run(now); } catch (e) { if (!warned) { warned = true; try { console.warn('[PhSound]', e); } catch (x) { /* 무시 */ } } }
    }
  }
  function wake() {                             // 켜짐 상태에서만: 만들기(제스처 안) · 깨우기 · 음악 시작
    if (!on || D.hidden) return;
    if (!ctx && !(activeNow() && create())) return;
    lastWake = msNow();
    clearTimeout(tStop); clearTimeout(tSusp); clearTimeout(tVis);
    if (ctx.state !== 'running') { try { var p = ctx.resume(); if (p && p.then) p.then(noop, noop); } catch (e) { /* 다음 제스처에 다시 */ } }
    var t = ctx.currentTime;
    if (fV.b < 1) fV.to(1, 0.6, t);
    if (playing) { if (fM.b < 1) fM.to(1, 1.5, t); if (!EN[scene] || !EN[scene].live) startScene(scene, t, 1.1); return; }
    playing = true;
    RB.set(1, 0.01, t);
    startScene(scene, t, 0.05);
    fM.to(1, 1.5, t);
    clearInterval(timer); timer = setInterval(loop, TICK_MS); loop();
  }
  function halt() {
    clearInterval(timer); timer = 0;
    if (!playing) return;
    playing = false;
    var t = ctx.currentTime;
    for (var k in EN) { var e = EN[k]; clearTimeout(e.tOff); if (e.live) { e.live = false; e.stop(t); } FE[k].to(0, 0.01, t); }
  }
  function setRate(r, tau) {                    // 테이프 속도: 끌면 느려지고(격자) 휠을 굴리면 빨라진다(상세 · 소개)
    r = clamp(+r || 1, 0.25, 2); want.rate = r;
    if (!ctx || !RB || !playing) return;
    RB.set(r, tau > 0 ? tau : 0.1, ctx.currentTime);
  }
  function setSpace(x) {                        // 스크롤 깊이: 아래로 갈수록 잔향이 많아진다(0 ~ 1)
    x = clamp(+x || 0, 0, 1);
    if (Math.abs(x - want.space) < 0.004) return;
    want.space = x;
    if (!ctx || !G) return;
    var t = ctx.currentTime;
    G.spDry.gain.setTargetAtTime(1 - SP_DRY * x, t, 0.12); G.spWet.gain.setTargetAtTime(SP_WET * x, t, 0.12);
  }
  function setMuffle(v) {                       // 문의 창: 0.5초에 300Hz 로 먹먹하게 · 닫으면 2초에 걸쳐 다시 열림
    v = !!v;
    if (v === want.muff) return;
    want.muff = v;
    if (!ctx || !G) return;
    muffTo(G.muff.frequency, v, ctx.currentTime);
  }
  function muffTo(p, v, t) {                    // 시작값을 읽지 않는다(파이어폭스는 p.value 가 자동화 중 값이 아닐 수 있다)
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t);
    p.setTargetAtTime(v ? MUFF_SHUT : MUFF_OPEN, t, v ? 0.15 : 0.6);   // 닫힘 ≈ 0.5초 · 열림 ≈ 2초
  }
  function sleep() {                            // 1초 페이드아웃 → 스케줄러 멈춤 → 잔향 꼬리 뒤 suspend
    if (!ctx) return;
    clearTimeout(tStop); clearTimeout(tSusp);
    if (playing) fM.to(0, 1.0, ctx.currentTime);
    tStop = setTimeout(function () {
      if (on) return;
      halt();
      tSusp = setTimeout(function () { if (!on && ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { /* 무시 */ } } }, 4000);
    }, 1120);
  }
  function gesture(e) {
    if (e && e.isTrusted === false) return;
    lastGest = msNow();
    if (on && (!playing || !ctx || ctx.state !== 'running')) wake();
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(function (ev) {
    try { W.addEventListener(ev, gesture, { capture: true, passive: true }); } catch (e) { W.addEventListener(ev, gesture, true); }
  });
  D.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    clearTimeout(tVis);
    if (D.hidden) {                             // 0.4초 페이드아웃 뒤 suspend
      fV.to(0, 0.4, ctx.currentTime);
      tVis = setTimeout(function () { if (D.hidden && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { /* 무시 */ } } }, 420);
    } else if (on) wake();                      // resume + 페이드인
  });

  function emit() { var l = subs.slice(); for (var i = 0; i < l.length; i++) { try { l[i](on); } catch (e) { /* 남의 콜백 오류는 삼킨다 */ } } }
  function setOn(v) {
    v = !!v;
    if (v !== on) { on = v; saveOn(v); if (v) wake(); else sleep(); emit(); }
    else if (v) wake();
    return on;
  }
  function uiReady() {
    if (!on || !ctx || !G || D.hidden) return false;
    return ctx.state === 'running' || (ctx.state === 'suspended' && msNow() - lastWake < 800);
  }
  function ui(name, o) {
    if (!uiReady()) return;
    var gap = name === 'hover' ? 70 : name === 'whoosh' ? 250 : 0, now = msNow();
    if (gap) { if (now - (gapAt[name] || -1e9) < gap) return; gapAt[name] = now; }
    try {
      var t0 = ctx.currentTime + 0.003;
      if (name === 'nav') { playUI(ctx, G, UR, 'tap', {}, t0); playUI(ctx, G, UR, 'drop', {}, t0 + 0.023); }   // 메뉴: 딸깍 + 0.02초 뒤 휙
      else playUI(ctx, G, UR, String(name), o || {}, t0);
    } catch (e) { /* 효과음은 없어도 된다 */ }
  }
  function audible() { return on && playing && !!meter && ctx.state === 'running' && !D.hidden; }
  function level() {
    if (!audible()) { if (meter) meter.lv = 0; return 0; }
    return meter.level(msNow());
  }
  function bands(n) {
    n = Math.floor(+n); if (!(n >= 0)) n = 8; n = Math.min(n, 128);
    if (!audible()) { var z = new Array(n); for (var i = 0; i < n; i++) z[i] = 0; return z; }
    return meter.bands(n, msNow());
  }

  /* ---------- 시험용: 오프라인 렌더(소리를 듣지 않고 숫자로 확인) ---------- */
  function render(sec, opt) {
    opt = opt || {};
    var O = W.OfflineAudioContext || W.webkitOfflineAudioContext;
    if (!O) return Promise.reject(new Error('OfflineAudioContext 없음'));
    var sr = opt.sr || 44100, c = new O(2, Math.ceil(sec * sr), sr), seed = (opt.seed == null ? 7 : opt.seed) >>> 0, low = opt.low == null ? LOW : !!opt.low;
    var g = build(c, rng(seed ^ 0x51ed27), low), rb = RateBox(g), e = makeEngine(c, g, SCENES[opt.style] ? opt.style : 'grid', seed, low, rb.at), ur = Reg(), mt = Meter(g.an, sr);
    var fm = Fader([g.mDry.gain, g.mRev.gain, g.mDly.gain], 0), evs = (opt.ev || []).slice().sort(function (a, b) { return a[0] - b[0]; });
    Fader(e.bus, 1);
    function fire(now) {                        // 시험 사건: [초, 'rate' | 'space' | 'muff', 값]
      while (evs.length && evs[0][0] <= now) {
        var v = evs.shift(), x = v[2];
        if (v[1] === 'rate') rb.set(x, 0.1, now);
        else if (v[1] === 'space') { g.spDry.gain.setTargetAtTime(1 - SP_DRY * x, now, 0.12); g.spWet.gain.setTargetAtTime(SP_WET * x, now, 0.12); }
        else if (v[1] === 'muff') muffTo(g.muff.frequency, !!x, now);
      }
    }
    var music = opt.music !== false, offAt = opt.offAt || 0, bn = opt.bands || 6, dt = 0.1, k;
    var st = { playing: music, fading: false, err: null, lv: [], lvDb: [], bf: [], bAbs: [], liveMax: 0, info: null, steps: 0, t0: msNow() };
    if (opt.solo) for (k in g.lay) if (k !== opt.solo) g.lay[k].disconnect();
    if (opt.norev) g.conv.disconnect();
    if (music) { e.start(0.05); fm.to(1, 1.5, 0.05); e.run(0); }
    (opt.ui || []).forEach(function (u) { playUI(c, g, ur, u[1], u[2] || {}, u[0]); });
    function step() {                           // 실제와 같은 룩어헤드 예약을 0.1초마다 흉내 낸다
      var now = c.currentTime;
      try {
        fire(now);
        if (st.playing) {
          if (offAt && now >= offAt && !st.fading) { st.fading = true; fm.to(0, 1.0, now); }
          if (st.fading && now >= offAt + 1.12) { st.info = e.info(); st.playing = false; e.stop(now); }
          else if (!(opt.stall && now >= opt.stall[0] && now < opt.stall[1])) { e.run(now); st.info = e.info(); }   // stall: 메인 스레드 멈춤 흉내
        }
        if (now >= 2 && (!offAt || now < offAt)) {
          var rw = mt.raw(); st.lv.push(mt.map(rw)); st.lvDb.push(db(rw));
          st.bf.push(mt.bands(bn, 1e6 + now * 1000)); st.bAbs.push(mt.bandsDb(bn, 1e6 + now * 1000, true));
        }
        var L = e.reg.live + ur.live; if (L > st.liveMax) st.liveMax = L;
        st.steps++;
      } catch (x) { st.err = st.err || x; }
    }
    if (typeof c.suspend === 'function' && !opt.nosusp) {
      for (k = 1; k * dt < sec - 0.05; k++) (function (tt) {
        c.suspend(tt).then(function () { step(); return c.resume(); }).catch(function (x) { st.err = st.err || x; });
      })(Math.round(k * dt * 1000) / 1000);
    } else if (music) { for (var tt = 0; tt < sec; tt += dt) e.run(tt); st.info = e.info(); }   // 미리 한꺼번에 예약(CPU 측정용)
    return c.startRendering().then(function (buf) { return stats(buf, sec, sr, opt, st, e, ur, bn); });
  }
  function pct(a, p) { return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; }
  function stats(buf, sec, sr, opt, st, e, ur, bn) {
    var a = buf.getChannelData(0), b = buf.getChannelData(1), n = buf.length, i, j, x, y, m;
    var pk = 0, clip = 0, nan = 0, ss = 0, cnt = 0, from = Math.floor((opt.from != null ? opt.from : 2) * sr), to = Math.floor((opt.to || sec) * sr);
    var W5 = Math.floor(5 * sr), win = [], ws = 0, wc = 0, tail = 0, tc = 0, tailFrom = n - sr;
    for (i = 0; i < n; i++) {
      x = a[i]; y = b[i];
      if (x !== x || y !== y) { nan++; continue; }
      m = Math.max(Math.abs(x), Math.abs(y)); if (m > pk) pk = m; if (m >= 1) clip++;
      if (i >= from && i < to) { ss += x * x + y * y; cnt += 2; }
      ws += x * x + y * y; wc += 2;
      if ((i + 1) % W5 === 0) { win.push(+db(Math.sqrt(ws / wc)).toFixed(1)); ws = 0; wc = 0; }
      if (i >= tailFrom) { tail += x * x + y * y; tc += 2; }
    }
    var rms = Math.sqrt(ss / Math.max(1, cnt)), lv = st.lv.slice().sort(num), lvDb = st.lvDb.filter(isFinite).sort(num), bands = null;
    if (st.bf.length) {
      bands = { hz: centers(bn, sr), mean: [], p10: [], p90: [], absP10: [], absP50: [], absP90: [] };
      for (j = 0; j < bn; j++) {
        var col = st.bf.map(function (r) { return r[j]; }).sort(num), ab = st.bAbs.map(function (r) { return r[j]; }).filter(isFinite).sort(num);
        bands.mean.push(+avg(col).toFixed(3)); bands.p10.push(+pct(col, 0.1).toFixed(3)); bands.p90.push(+pct(col, 0.9).toFixed(3));
        bands.absP10.push(+pct(ab, 0.1).toFixed(1)); bands.absP50.push(+pct(ab, 0.5).toFixed(1)); bands.absP90.push(+pct(ab, 0.9).toFixed(1));
      }
    }
    return {
      sec: sec, renderMs: Math.round(msNow() - st.t0), rms: +rms.toFixed(5), rmsDb: +db(rms).toFixed(1), peak: +pk.toFixed(4), peakDb: +db(pk).toFixed(1),
      clip: clip, nan: nan, win5sDb: win, lastSecDb: +db(Math.sqrt(tail / Math.max(1, tc))).toFixed(1),
      nodes: { made: e.reg.made + ur.made, freed: e.reg.freed + ur.freed, liveMax: st.liveMax, liveEnd: e.reg.live + ur.live, voicesEnd: e.reg.voices + ur.voices },
      level: lv.length ? { mean: +avg(lv).toFixed(3), p10: +pct(lv, 0.1).toFixed(3), p90: +pct(lv, 0.9).toFixed(3), min: +lv[0].toFixed(3), max: +lv[lv.length - 1].toFixed(3),
        dbP10: +pct(lvDb, 0.1).toFixed(1), dbP50: +pct(lvDb, 0.5).toFixed(1), dbP90: +pct(lvDb, 0.9).toFixed(1) } : null,
      bands: bands, music: st.info, steps: st.steps, error: st.err ? String(st.err && st.err.stack || st.err) : null
    };
  }

  W.PhSound = {
    isOn: function () { return on; },
    setOn: setOn,
    toggle: function () { return setOn(!on); },
    ui: ui,
    scene: function (name) { return name == null ? scene : setScene(String(name)); },   // 'grid' | 'project' | 'other'
    rate: setRate,
    space: setSpace,
    muffle: setMuffle,
    onChange: function (cb) {
      if (typeof cb !== 'function') return noop;
      subs.push(cb);
      return function () { var i = subs.indexOf(cb); if (i >= 0) subs.splice(i, 1); };
    },
    level: level,
    bands: bands,
    _dev: {                                     // 시험 페이지용(화면 코드는 쓰지 않는다)
      render: render,
      info: function () {
        var i = EN[scene] ? EN[scene].info() : {}, k;
        i.scene = scene; i.engines = {};
        for (k in EN) i.engines[k] = { live: EN[k].live, gain: +FE[k].val(ctx ? ctx.currentTime : 0).toFixed(3), nodes: EN[k].reg.live };
        i.rate = RB && ctx ? +RB.at(ctx.currentTime).toFixed(3) : 1; i.space = want.space; i.muffled = want.muff;
        i.bend = !!(G && G.bend);
        i.on = on; i.playing = playing; i.ctx = ctx ? ctx.state : 'none'; i.sampleRate = ctx ? ctx.sampleRate : 0;
        i.time = ctx ? +ctx.currentTime.toFixed(2) : 0; i.uiLive = UR.live; i.lowPower = LOW; i.maxNodes = MAXN; i.hidden = D.hidden;
        return i;
      }
    }
  };
})(window, document);
