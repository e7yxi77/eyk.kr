/* eyk.kr — 화면 동작(모든 페이지 공용). 이력 데이터는 ph-data.js, 격자는 ph-grid.js, 소리는 ph-sound.js. */
(function () {
  'use strict';
  var D = window.EYK_DATA, items = D.items;
  var html = document.documentElement, body = document.body, page = body.getAttribute('data-page') || 'work';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function lang() { return html.getAttribute('data-lang') === 'en' ? 'en' : 'ko'; }
  function T(v) { if (v == null) return ''; if (typeof v === 'string') return v; return v[lang()] || v.ko || v.en || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* 두 언어를 다 넣고 CSS 가 한쪽만 보인다 — 언어를 바꿔도 다시 그릴 필요가 없다. rich 는 데이터에 든 <b> 를 살린다. */
  function both(v, rich) {
    if (v == null) return '';
    if (typeof v === 'string') return rich ? v : esc(v);
    var ko = rich ? v.ko : esc(v.ko), en = rich ? v.en : esc(v.en);
    return ko === en ? ko : '<span class="i18n-ko">' + ko + '</span><span class="i18n-en">' + en + '</span>';
  }
  function snd(name, o) { if (window.PhSound) try { window.PhSound.ui(name, o); } catch (e) { /* 소리는 없어도 된다 */ } }
  function inkOf(hex) { var h = (hex || '#888').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16); return (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255 > 0.55 ? '#000' : '#fff'; }
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TITLES = {
    work: { ko: '김은율 (EYK) | AI 비즈니스 창업가 · 이와이렙스 대표', en: 'Eunyul Kim (EYK) | AI Business Founder · CEO of EY Labs' },
    about: { ko: '소개 — 김은율 (EYK) | 18살 학생 · AI 비즈니스 창업가', en: 'About — Eunyul Kim (EYK) | 18-year-old student · AI business founder' }
  };

  /* 상태(쓰기 전에 모두 선언) */
  var coverCache = {}, openIdx = -1, pushed = false, prevIdx = -1, filt = null, lastFocus = null, detailOpener = null;
  var sb = $('.ph-sound'), bars = sb ? $$('.ph-sound__bars i', sb) : [];
  var nav = $('.ph-nav'), hl = nav && $('.ph-nav__hl', nav);
  var modal = $('#contact'), det = $('#detail'), detIn = $('#detailIn');
  var prev = $('.ph-preview'), prevC = prev && $('canvas', prev);

  /* ---------- 언어 ---------- */
  function pageTitle() {
    if (openIdx >= 0) return T(items[openIdx].title) + ' — ' + (lang() === 'en' ? 'Eunyul Kim (EYK)' : '김은율 (EYK)');
    return T(TITLES[page] || TITLES.work);
  }
  function setLang(l, quiet) {
    html.setAttribute('data-lang', l); html.setAttribute('lang', l);
    try { localStorage.setItem('eyk-lang', l); } catch (e) { /* 저장 못 해도 화면은 바뀐다 */ }
    $$('[data-l]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-l') === l)); });
    paintSound();
    document.title = pageTitle();
    if (quiet) return;
    if (window.PhGrid && window.PhGrid.repaint) window.PhGrid.repaint();
    coverCache = {}; prevIdx = -1;
    if (openIdx >= 0) { paintHero(); orgHead(items[openIdx]); }
    $$('canvas[data-cover]').forEach(fillCover);
    filterLabel();
    moveHl(currentNav());
    syncExt(true);                                                  // 글자 폭이 바뀌니 옆 칸을 다시 잰다
  }
  $$('[data-l]').forEach(function (b) { b.addEventListener('click', function () { snd('click'); setLang(b.getAttribute('data-l')); }); });

  /* ---------- 서울 시계 ---------- */
  var fmt = null;
  try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { fmt = null; }
  function tick() {
    var t = fmt ? fmt.format(new Date()) : new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16);
    $$('[data-clock]').forEach(function (e) { e.textContent = t + ' GMT+9'; });
  }
  tick(); setInterval(tick, 10000);

  /* ---------- 소리 ---------- */
  function paintSound() {
    if (!sb) return;
    var on = !!(window.PhSound && window.PhSound.isOn());
    sb.classList.toggle('is-on', on); sb.setAttribute('aria-pressed', String(on));
    var lab = $('.ph-sound__label', sb);
    if (lab) lab.textContent = lang() === 'en' ? 'Sound [' + (on ? 'ON' : 'OFF') + ']' : '소리 [' + (on ? '켜짐' : '꺼짐') + ']';
  }
  if (sb) {
    sb.addEventListener('click', function () {
      if (!window.PhSound) return;
      window.PhSound.toggle(); paintSound();
      if (window.PhSound.isOn()) snd('click');
    });
    if (window.PhSound && window.PhSound.onChange) window.PhSound.onChange(paintSound);
    (function barLoop() {
      requestAnimationFrame(barLoop);
      var on = window.PhSound && window.PhSound.isOn(), b = on && window.PhSound.bands ? window.PhSound.bands(bars.length) : null;
      bars.forEach(function (el, i) {
        var h = b ? 2 + Math.round(Math.min(1, (b[i] || 0) * 1.6) * 10) : 2;
        if (el._h !== h) { el._h = h; el.style.height = h + 'px'; }
      });
    })();
  }

  /* ---------- 아래 메뉴 강조 알약 ---------- */
  function moveHl(a) {
    if (!hl || !a) return;
    var ul = a.closest('ul'), r = a.getBoundingClientRect(), u = ul.getBoundingClientRect();
    hl.style.width = r.width + 'px'; hl.style.transform = 'translateX(' + (r.left - u.left) + 'px)';
  }
  function currentNav() { return nav && ($('a[aria-current="page"]', nav) || $('a', nav)); }
  /* 알약은 마우스를 올려도 따라가지 않고 누를 때만 옮긴다(참고 사이트와 같게 — 올려 둔 채 누르면 움직임이 안 보이므로) */
  var leaving = false;
  if (nav) {
    window.addEventListener('resize', function () { if (!leaving) moveHl(currentNav()); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!leaving) moveHl(currentNav()); });
  }

  /* ---------- 메뉴 옆이 늘어나기(11-30 사용자 — 이력: 격자 · 목록 · 분류 / 소개: 프로필 · 목표) ----------
     옆 칸 폭이 0 → 내용 폭으로 늘어나고(한 번 출렁임), 막대 전체는 CSS 가 늘 가운데에 둔다.
     화면을 옮길 때마다 옆 칸이 들어갔다 다시 나온다(사용자 "아까 들어갔다 다시 나오는 게 더 좋았다"): 들어가는 쪽은 브라우저
     화면 전환(새 페이지는 옆 칸 0 에서 시작 → 막대가 메뉴 폭으로 줄어든다), 나오는 쪽은 전환이 끝난 뒤 여기서 편다. */
  var dock = $('.ph-dock'), ext = dock && $('.ph-ext', dock), extIn = ext && $('.ph-ext__in', ext), extReady = false, booted = false;
  /* 화면 전환으로 왔는지는 머리(head)의 짧은 스크립트가 pagereveal 에서 먼저 받아 둔다(window.__rev) — 이 파일은 맨 아래라
     첫 그림보다 늦게 돌 수 있어 그 신호를 놓친다. 전환 없이 처음 들어오면 html.rv-enter(막대가 아래에서 올라옴). */
  var vtResolve, vtP = new Promise(function (r) { vtResolve = r; });
  function onRevealed(v) { if (v && v.finished) v.finished.then(vtResolve, vtResolve); else vtResolve(); }
  if ('PageRevealEvent' in window) {
    if (window.__rev) onRevealed(window.__rev.v);
    else window.addEventListener('pagereveal', function (e) { onRevealed(e.viewTransition); }, { once: true });
    setTimeout(vtResolve, 1500);
  } else vtResolve();
  /* 옆 칸 묶음: 'main'(이력: 격자 · 목록 · 분류 / 소개: 프로필 · 목표) · 'detail'(이력 상세: 닫기 — 11-30 사용자 "닫기도 묶어줘") */
  var extMode = '', swapT = 0;
  function extTarget() { return page === 'work' && body.classList.contains('is-detail') ? 'detail' : 'main'; }
  function setExt(mode, quiet) {
    if (!ext) return;
    var changed = mode !== extMode, sets = $$('.ph-ext__set', ext);
    var instant = !booted;                                          // 첫 그림 전(상세 주소로 바로 들어옴 등)은 움직이지 않고 바로
    sets.forEach(function (s) { s.hidden = s.getAttribute('data-set') !== mode; });
    if (changed && !quiet && !reduce && !instant) {
      dock.classList.remove('is-goo'); void dock.offsetWidth; dock.classList.add('is-goo');
      if (extMode) { ext.classList.add('is-swap'); clearTimeout(swapT); swapT = setTimeout(function () { ext.classList.remove('is-swap'); }, 600); }
    }
    extMode = mode;
    if (instant) ext.style.transition = 'none';
    ext.style.width = Math.ceil(extIn.getBoundingClientRect().width) + 'px';
    dock.classList.add('is-ext');
    if (instant) { void ext.offsetWidth; ext.style.transition = ''; }
    setInert(ext, false);
  }
  function syncExt(quiet) {
    if (!extReady && extTarget() === 'detail') extReady = true;     // 상세로 바로 들어오면 [닫기]는 기다리지 않고 바로
    if (extReady) setExt(extTarget(), quiet);
  }
  if (dock) {
    html.classList.add('dock-ok');
    dock.addEventListener('animationend', function (e) { if (e.target === dock && e.animationName === 'phGoo') dock.classList.remove('is-goo'); });
  }

  /* ---------- 아래 메뉴 누르기(11-30 사용자 "phantom.land 메뉴 누를 때 애니메이션 그대로 · 소리도") ----------
     누르면 딸깍 + 낮은 휙(ph-sound.js 'nav'), 흰 알약은 0.7초 cubic-bezier(.93,-.24,.4,1.17) — 살짝 뒤로 물러났다 튀어 나가
     조금 지나쳤다 돌아온다. 그동안 화면은 어두워지고 옆 칸은 들어간다. 알약이 닿으면 그 페이지로 넘어간다. */
  var navCur = [];
  function leave(a) {
    if (leaving) return;
    leaving = true;
    snd('nav');
    toggleFilters(false);
    if (hl) { hl.classList.add('is-jump'); moveHl(a); }
    navCur = $$('a', nav).map(function (x) { return x.getAttribute('aria-current'); });
    $$('a', nav).forEach(function (x) { x.setAttribute('aria-current', x === a ? 'page' : 'false'); });
    if (window.PhGrid && window.PhGrid.pause) window.PhGrid.pause();   // 격자 그리기를 멈춰 막대 움직임에 여유를 준다(화면은 어차피 어두워진다)
    if (ext && !reduce) { ext.style.transition = 'width .6s cubic-bezier(.5, 0, .2, 1)'; ext.style.width = '0px'; dock.classList.remove('is-ext'); extMode = ''; }
    // 화면을 어둡게 하는 일(큰 덩어리의 스타일 계산)은 두 틀 뒤 — 막대가 움직이기 시작하는 순간 끊기지 않게
    requestAnimationFrame(function () { requestAnimationFrame(function () { body.classList.add('is-leaving'); }); });
    setTimeout(function () { location.href = a.href; }, reduce ? 0 : 720);
  }
  if (nav) $$('a', nav).forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (a.hasAttribute('data-contact')) { snd('tap'); return; }                 // 문의: 딸깍만(창은 openContact 가 연다)
      e.preventDefault();
      if (a.getAttribute('aria-current') === 'page') {                           // 지금 페이지: 넘어가지 않고 맨 위로(상세는 닫기)
        snd('tap');
        if (body.classList.contains('is-detail')) closeFromUser(); else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        return;
      }
      leave(a);
    });
  });
  // 뒤로 가기로 이 페이지가 그대로 돌아오면(bfcache) 떠나던 모습을 되돌린다
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !leaving) return;
    leaving = false; body.classList.remove('is-leaving');
    if (window.PhGrid && window.PhGrid.resume) window.PhGrid.resume();
    $$('a', nav).forEach(function (x, k) { if (navCur[k] == null) x.removeAttribute('aria-current'); else x.setAttribute('aria-current', navCur[k]); });
    if (hl) { hl.classList.remove('is-jump'); hl.style.transition = 'none'; moveHl(currentNav()); void hl.offsetWidth; hl.style.transition = ''; }
    if (ext) ext.style.transition = '';
    syncExt(true);
  });

  /* ---------- 글자가 밑에서 올라오기(11-30 사용자 "페이지 처음 열면 글자가 부드럽게 밑에서" · 참고 사이트처럼) ----------
     [data-rise] 글을 단어 · 글자로 나누고(글자마다 아래만 가린 칸) 왼쪽 글자부터 차례로 올린다. 화면 읽기에는 원래 글(.sr)만 읽힌다.
     첫 화면 제목은 글꼴이 들어온 뒤 바로, 나머지는 화면에 들어올 때. 움직임을 줄이는 설정이면 나누지 않는다. */
  function splitRise(el) {
    if (!el || el.hasAttribute('data-split')) return;
    var n = 0;
    function words(txt) {
      var frag = document.createDocumentFragment(), sr = document.createElement('span'), vis = document.createElement('span');
      sr.className = 'sr'; sr.textContent = txt; vis.setAttribute('aria-hidden', 'true');
      txt.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (/^\s+$/.test(w)) { vis.appendChild(document.createTextNode(' ')); return; }
        var ws = document.createElement('span'); ws.className = 'rw';
        Array.from(w).forEach(function (ch) {
          var m = document.createElement('span'), i = document.createElement('span');
          m.className = 'rc'; i.className = 'rc__i'; i.textContent = ch; i.style.setProperty('--i', n++);
          m.appendChild(i); ws.appendChild(m);
        });
        vis.appendChild(ws);
      });
      frag.appendChild(sr); frag.appendChild(vis);
      return frag;
    }
    (function walk(node) {
      var hi = -1;
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) { if (c.nodeValue.trim()) node.replaceChild(words(c.nodeValue), c); return; }
        if (c.nodeType !== 1 || c.tagName === 'BR' || c.classList.contains('ph-lab') || c.classList.contains('sr')) return;
        if (c.classList.contains('i18n-ko') || c.classList.contains('i18n-en')) { var base = n; walk(c); hi = Math.max(hi, n); n = base; return; }   // 두 언어는 같은 번호에서 시작
        walk(c);
      });
      if (hi >= 0) n = Math.max(n, hi);
    })(el);
    el.setAttribute('data-split', '1');
  }
  function rise(el, again) {
    if (!el) return;
    if (reduce) { el.setAttribute('data-split', '0'); el.classList.add('is-risen'); return; }
    splitRise(el);
    if (again) { el.classList.remove('is-risen'); void el.offsetWidth; }
    var go = function () { el.classList.add('is-risen'); };
    requestAnimationFrame(function () { requestAnimationFrame(go); });
    setTimeout(go, 160);                                              // 화면 틀이 늦게 와도 제목이 가려진 채 남지 않게
  }
  var riseIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { riseIO.unobserve(en.target); rise(en.target); } });
  }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }) : null;
  var fontsGate = new Promise(function (r) { if (document.fonts && document.fonts.ready) document.fonts.ready.then(r, r); setTimeout(r, 600); });
  function riseAll(root) {
    $$('[data-rise]', root).forEach(function (el) {
      if (reduce) { el.setAttribute('data-split', '0'); el.classList.add('is-risen'); return; }
      splitRise(el);                                                  // 먼저 나눠 둔다(나누기 전 모양이 잠깐 보이지 않게)
      if (el.hasAttribute('data-rise-now') || !riseIO) fontsGate.then(function () { rise(el); }); else riseIO.observe(el);
    });
  }

  /* ---------- 복사 버튼 ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    var v = b.getAttribute('data-copy');
    function done() { b.classList.add('is-done'); clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('is-done'); }, 1600); snd('click'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, function () { fallbackCopy(v); done(); });
    else { fallbackCopy(v); done(); }
  });
  function fallbackCopy(v) { var t = document.createElement('textarea'); t.value = v; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) { /* 무시 */ } body.removeChild(t); }

  /* ---------- 대화상자 뒤쪽 잠그기(inert) — 열린 창 밖으로 Tab 이 새지 않게 ---------- */
  function setInert(el, on) { if (!el) return; if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
  function applyInert() {
    var c = body.classList.contains('is-contact'), d = body.classList.contains('is-detail'), l = body.classList.contains('is-list');
    setInert($('main'), c || d);
    setInert($('.ph-head'), c);
    setInert(nav, c);
    setInert($('.ph-sub'), c);
    setInert($('.ph-view'), c || d);
    setInert($('.ph-filter'), c || d);
    setInert($('#list'), !l || c || d);
    setInert(det, c || !d);
    setInert(modal, !c);
    if (det) det.setAttribute('aria-hidden', String(!d));
    if (modal) modal.setAttribute('aria-hidden', String(!c));
    syncExt();
  }

  /* ---------- 문의 창(12-01 · phantom.land/contact 와 같은 순서) ----------
     제목은 화면 한가운데에서 시작해 0.65초 머문 뒤 0.65초 동안 제자리(왼쪽 위)로 미끄러진다(천천히-빠르게-천천히).
     카드 · 이름표가 나타나는 것은 CSS(phCIn). 닫으면 흐리게 사라지고 제목 자리는 원래대로. */
  var cTitle = modal && $('.ph-ctitle', modal), cTimer = 0, cReset = 0;
  function titleFromCenter() {
    if (!cTitle) return;
    clearTimeout(cTimer); clearTimeout(cReset);
    modal.scrollTop = 0;
    cTitle.style.transition = 'none'; cTitle.style.transform = '';
    if (reduce) return;
    var r = cTitle.getBoundingClientRect();
    var dx = window.innerWidth / 2 - (r.left + r.width / 2), dy = window.innerHeight / 2 - (r.top + r.height / 2);
    cTitle.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    void cTitle.offsetWidth;
    cTimer = setTimeout(function () {
      cTitle.style.transition = 'transform .65s cubic-bezier(.65, 0, .35, 1)';
      cTitle.style.transform = '';
    }, 650);
  }
  function openContact(e) {
    if (e) e.preventDefault();
    if (!modal || body.classList.contains('is-contact')) return;
    lastFocus = document.activeElement;
    toggleFilters(false);
    titleFromCenter();
    body.classList.add('is-contact'); applyInert();
    snd('open');
    setTimeout(function () { try { modal.focus({ preventScroll: true }); } catch (er) { modal.focus(); } }, 50);
  }
  function closeContact() {
    if (!body.classList.contains('is-contact')) return;
    body.classList.remove('is-contact'); applyInert();
    snd('close');
    clearTimeout(cTimer);
    cReset = setTimeout(function () { if (cTitle && !body.classList.contains('is-contact')) { cTitle.style.transition = 'none'; cTitle.style.transform = ''; } }, 480);
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  $$('[data-contact]').forEach(function (a) { a.addEventListener('click', openContact); });
  if (modal) {
    $$('[data-close]', modal).forEach(function (b) { b.addEventListener('click', closeContact); });
    // 빈 곳(카드 · 제목 밖)을 누르면 닫힌다
    modal.addEventListener('click', function (e) { if (e.target === modal || e.target.classList.contains('ph-cwrap')) closeContact(); });
  }

  /* ---------- 표지 그림(목록 미리보기 · 상세 · 관련 · 소개 띠) ---------- */
  function coverFor(it, w, h) {
    var k = it.id + ':' + w + 'x' + h + ':' + lang();
    if (!coverCache[k] && window.PhGrid) coverCache[k] = window.PhGrid.cover(it, w, h);
    return coverCache[k];
  }
  function fillCover(c) {
    var it = items[+c.getAttribute('data-cover')]; if (!it || !window.PhGrid) return;
    var r = c.getBoundingClientRect(), w = Math.max(40, Math.round((r.width || +c.getAttribute('width') || 300) * dpr)), h = Math.max(40, Math.round((r.height || +c.getAttribute('height') || 300) * dpr));
    var src = coverFor(it, w, h);
    c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0);
  }

  /* ---------- 글 조각: 꼬리표 · 로고 · 기관 ---------- */
  function pills(it, cls) {
    var out = '<span>' + both(it.cat) + '</span>';
    if (it.status) out += '<span class="pill' + (it.status === D.LIVE ? ' pill--dot' : '') + '">' + both(it.status) + '</span>';
    (it.tags || []).forEach(function (t) { out += '<span class="pill">' + esc(t) + '</span>'; });
    return '<span class="' + cls + ' mono">' + out + '</span>';
  }
  /* 이력 로고(없으면 그 이력 색의 머리글자 배지) */
  function iconHTML(it, extra) {
    var cls = 'ph-ico' + (extra ? ' ' + extra : '');
    if (it.logo) return '<span class="' + cls + (it.logoRound ? ' is-round' : '') + '" aria-hidden="true"><img src="' + it.logo + '" alt="" loading="lazy" decoding="async"></span>';
    var b = it.badge || T(it.title).charAt(0);
    return '<span class="' + cls + ' ph-ico--badge" aria-hidden="true" style="--b:' + esc(it.accent || '#888') + ';--bi:' + inkOf(it.accent) + '">' + both(b) + '</span>';
  }
  /* 기관(글자 로고 또는 마크 + 이름) */
  function orgHTML(it) {
    var o = it.org || {};
    if (o.img) return '<span class="ph-org"><img class="ph-org__word' + (o.h >= 18 ? '' : ' is-sm') + '" src="' + o.img + '" alt="' + esc(T(o.text)) + '" loading="lazy" decoding="async"></span>';
    return '<span class="ph-org">' + (o.mark ? '<img class="ph-org__mark" src="' + o.mark + '" alt="" loading="lazy" decoding="async">' : '') + '<span>' + both(o.text) + '</span></span>';
  }
  function itemHref(it) { return '#/work/' + it.id; }

  /* ---------- 거르기 ---------- */
  var cats = [];
  items.forEach(function (it) { var k = it.cat.en; var c = cats.filter(function (x) { return x.key === k; })[0]; if (!c) { c = { key: k, label: it.cat, n: 0 }; cats.push(c); } c.n++; });
  cats.sort(function (a, b) { return b.n - a.n; });
  function predFor(f) {
    if (!f) return null;
    var p = f.cat ? function (it) { return it.cat.en.toLowerCase() === String(f.cat).toLowerCase(); }
      : f.tag ? function (it) { return (it.tags || []).indexOf(String(f.tag).toLowerCase()) >= 0; } : null;
    return p && items.some(p) ? p : null;                          // 맞는 이력이 하나도 없으면 거르지 않는다
  }
  function filterLabel() {
    var b = $('.ph-filter'); if (!b) return;
    var name = '';
    if (filt && filt.cat) name = T((cats.filter(function (c) { return c.key.toLowerCase() === String(filt.cat).toLowerCase(); })[0] || {}).label);
    else if (filt && filt.tag) name = '#' + filt.tag;
    b.innerHTML = (lang() === 'en' ? 'Filter' : '분류') + (name ? '<b>' + esc(name) + '</b>' : '');
    b.classList.toggle('has-f', !!name);
    syncExt(true);
  }
  function applyFilter(f, quiet) {
    if (f && !predFor(f)) f = null;
    filt = f; var p = predFor(f);
    if (window.PhGrid && window.PhGrid.filter) window.PhGrid.filter(p);
    renderList(p);
    $$('.ph-filters button').forEach(function (b) {
      var c = b.getAttribute('data-cat');
      var on = (!f && !c) || (f && f.cat && c && c.toLowerCase() === String(f.cat).toLowerCase());
      b.setAttribute('aria-checked', String(!!on));
    });
    filterLabel();
    if (!quiet) {
      snd('swipe');
      // 주소에도 남긴다(새로고침해도 같은 분류) · 전체면 지운다
      var q = new URLSearchParams(location.search); q.delete('cat'); q.delete('tag');
      if (f && f.cat) q.set('cat', f.cat); else if (f && f.tag) q.set('tag', f.tag);
      var qs = q.toString();
      try { history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (e) { /* 무시 */ }
    }
  }
  function buildFilters() {
    var box = $('#filters'); if (!box) return;
    var h = '<button type="button" role="menuitemradio" aria-checked="true"><span>' + both({ ko: '전체', en: 'All' }) + '</span><span>' + items.length + '</span></button>';
    cats.forEach(function (c) { h += '<button type="button" role="menuitemradio" data-cat="' + esc(c.key) + '" aria-checked="false"><span>' + both(c.label) + '</span><span>' + c.n + '</span></button>'; });
    box.innerHTML = h;
    $$('button', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = b.getAttribute('data-cat');
        applyFilter(c ? { cat: c } : null);
        toggleFilters(false);
      });
    });
  }
  /* 분류 목록은 [분류] 버튼 바로 위로 — 화면 밖으로 나가지 않게 좌우를 맞춘다 */
  function placeFilters() {
    var box = $('#filters'), b = $('.ph-filter'); if (!box || !b) return;
    var r = b.getBoundingClientRect(), w = box.offsetWidth, vw = html.clientWidth;
    box.style.left = Math.round(Math.max(12, Math.min(r.right - w, vw - 12 - w))) + 'px';
    box.style.bottom = Math.round(window.innerHeight - r.top + 10) + 'px';
  }
  function toggleFilters(open) {
    var box = $('#filters'), b = $('.ph-filter'); if (!box || !b) return;
    if (open == null) open = !box.classList.contains('is-open');
    if (open === box.classList.contains('is-open')) return;
    if (open) placeFilters();
    box.classList.toggle('is-open', open); b.setAttribute('aria-expanded', String(open));
    if (open) { snd('click'); var f = $('button[aria-checked="true"]', box) || $('button', box); if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 30); }
  }

  /* ---------- 목록 ---------- */
  function renderList(pred) {
    var box = $('#listIn'); if (!box) return;
    var list = items.filter(pred || function () { return true; }), years = [];
    list.forEach(function (it) { var y = years.filter(function (g) { return g.y === it.year; })[0]; if (!y) { y = { y: it.year, rows: [] }; years.push(y); } y.rows.push(it); });
    var h = '<div class="ph-list__head"><h2>' + both({ ko: '전체 이력', en: 'All projects' }) + '</h2><p>' + both({ ko: list.length + '개', en: list.length + ' projects' }) + '</p></div>';
    years.forEach(function (g) {
      h += '<section class="ph-year"><h3>' + g.y + '</h3><ul>';
      g.rows.forEach(function (it) {
        var i = items.indexOf(it);
        h += '<li class="ph-row"><a class="ph-row__a" href="' + itemHref(it) + '" data-open="' + i + '">' +
          '<span class="ph-row__t">' + iconHTML(it) + '<span class="ph-row__name">' + both(it.title) + (it.sub ? ' <small>' + both(it.sub) + '</small>' : '') + '</span></span>' +
          pills(it, 'ph-row__f') + '<span class="ph-row__c">' + orgHTML(it) + '</span></a></li>';
      });
      h += '</ul></section>';
    });
    box.innerHTML = h;
  }
  /* 목록에서 줄 위에 올리면 표지 그림이 마우스를 따라온다(화면 밖으로 안 나가게) */
  if (prev) {
    document.addEventListener('mousemove', function (e) {
      var a = e.target.closest && e.target.closest('.ph-row__a');
      if (!a || !body.classList.contains('is-list') || body.classList.contains('is-detail')) { prev.classList.remove('is-on'); prevIdx = -1; return; }
      var i = +a.getAttribute('data-open');
      if (i !== prevIdx) {
        prevIdx = i; var src = coverFor(items[i], Math.round(240 * dpr), Math.round(240 * dpr));
        prevC.width = src.width; prevC.height = src.height; prevC.getContext('2d').drawImage(src, 0, 0);
        snd('hover');
      }
      prev.classList.add('is-on');
      var x = Math.min(e.clientX + 30, window.innerWidth - 254), y = Math.max(8, Math.min(e.clientY - 120, window.innerHeight - 250));
      prev.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(1)';
    }, { passive: true });
  }

  /* ---------- 보기 전환(격자 · 목록) ---------- */
  function setView(v, quiet) {
    if (body.classList.contains('is-detail')) closeFromUser(true);
    body.classList.toggle('is-list', v === 'list');
    $$('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
    if (window.PhGrid && window.PhGrid.setMode) window.PhGrid.setMode(v === 'list' ? 'list' : 'grid');
    var l = $('#list'); if (l) l.scrollTop = 0;
    applyInert();
    if (!quiet) snd('swipe');
  }
  $$('[data-view]').forEach(function (b) { b.addEventListener('click', function () { setView(b.getAttribute('data-view')); }); });
  // '이력 목록으로 건너뛰기'(키보드 · 화면 읽기) — 격자 화면이면 목록 보기로 바꾸고 그리로 간다
  var skip = $('.skip[href="#list"]');
  if (skip) skip.addEventListener('click', function (e) {
    e.preventDefault(); setView('list', true);
    var l = $('#list'); if (l) setTimeout(function () { try { l.focus({ preventScroll: true }); } catch (er) { l.focus(); } }, 30);
  });

  /* ---------- 상세 ---------- */
  function credHTML(it) {
    var h = '';
    (it.credits || []).forEach(function (row) {
      h += '<div><dt class="mono">' + both(row.k) + '</dt><dd' + (row.list ? ' class="is-list"' : '') + '>';
      row.v.forEach(function (v) {
        var img = v.img ? '<img' + (v.cls ? ' class="' + v.cls + '"' : '') + ' src="' + v.img + '" alt="' + esc(v.alt || '') + '" width="' + v.w + '" height="' + v.h + '" loading="lazy">' : '';
        var inner = img + (v.linkText ? esc(v.linkText) : '') + (!row.list && v.text ? both(v.text) : '');
        var link = v.href ? '<a href="' + v.href + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>' : '<span class="c">' + inner + '</span>';
        h += row.list ? '<div class="item">' + link + (v.text ? '<span>' + both(v.text) + '</span>' : '') + '</div>' : link;
      });
      h += '</dd></div>';
    });
    return h ? '<dl class="ph-credits">' + h + '</dl>' : '';
  }
  function related(it) {
    var same = items.filter(function (x) { return x !== it && x.cat.en === it.cat.en; });
    var i = items.indexOf(it), near = [items[i + 1], items[i - 1], items[i + 2], items[i - 2], items[i + 3]].filter(function (x) { return x && x !== it; });
    var out = [];
    same.concat(near).concat(items).forEach(function (x) { if (x !== it && out.indexOf(x) < 0 && out.length < 3) out.push(x); });
    return out;
  }
  function orgHead(it) {
    var org = $('.ph-logo__org'), x = $('.ph-logo__x');
    if (!org) return;
    if (!it) { org.hidden = true; if (x) x.setAttribute('hidden', ''); org.innerHTML = ''; return; }
    var o = it.org || {};
    org.innerHTML = o.img ? '<img src="' + o.img + '" alt="' + esc(T(o.text)) + '">' : (o.mark ? '<img class="is-mark" src="' + o.mark + '" alt="">' : '') + '<span>' + both(o.text) + '</span>';
    org.hidden = false; if (x) x.removeAttribute('hidden');      // svg 는 .hidden 속성이 없어 attribute 로
  }
  /* 표지가 이미 이름을 보여 주나(12-01 사용자 "제목이 두 번 나와 — 위에 것 빼고 배경 있는 아래 것만"):
     로고 + 이름 표지(brand) · 제목과 같은 큰 글자 표지(눈길)면 위쪽 큰 제목을 화면에서 감춘다(화면 읽기용으로는 남김).
     ESCAPE · SUID · CERT 처럼 줄임말만 쓴 표지는 제목이 사라지면 안 되므로 그대로 둔다. */
  function coverHasTitle(it) {
    var c = it.cover || {};
    if (c.kind === 'brand') return true;
    if (c.kind !== 'type' || !c.word) return false;
    function n(x, l) { return String(x && typeof x === 'object' ? x[l] : x).replace(/\s+/g, '').toLowerCase(); }
    return n(c.word, 'ko') === n(it.title, 'ko') || n(c.word, 'en') === n(it.title, 'en');
  }
  function renderDetail(i) {
    var it = items[i], ext = it.href && !it.internal;
    det.style.setProperty('--dbg', (it.cover && it.cover.bg && it.cover.bg[0]) || '#111');
    det.style.setProperty('--acc', it.accent || '#fff'); det.style.setProperty('--acc-ink', inkOf(it.accent || '#fff'));
    var live = it.href ? '<a class="ph-live mono" href="' + it.href + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + both({ ko: '사이트 보기', en: 'See it live' }) + '<i aria-hidden="true">↗</i></a>' : '';
    var about = '';
    if (it.award) about += '<p class="ph-award">★ ' + both(it.award) + '</p>';
    if (it.note) about += '<p>' + both(it.note) + '</p>';
    if (it.sup) about += '<ul class="ph-sup">' + it.sup.map(function (s) {
      var t = '<img src="' + s.img + '" alt="" width="' + s.w + '" height="' + s.h + '" loading="lazy">' + (s.href ? '<a href="' + s.href + '" target="_blank" rel="noopener noreferrer">' + both(s.text) + '</a>' : '<span>' + both(s.text) + '</span>');
      return '<li>' + t + '</li>';
    }).join('') + '</ul>';
    if (it.partners) about += '<img class="ph-partners" src="' + it.partners.img + '" alt="' + esc(it.partners.alt) + '" width="' + it.partners.w + '" height="' + it.partners.h + '" loading="lazy">';
    var links = [];
    if (it.href) links.push('<a class="ph-arrowlink mono" href="' + it.href + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + (it.internal ? both({ ko: '툴킷 페이지', en: 'Toolkit page' }) : esc(it.href.replace(/^https?:\/\//, '').replace(/\/$/, '').split('/')[0])) + ' <i aria-hidden="true">↗</i></a>');
    (it.links || []).forEach(function (l) { links.push('<a class="ph-arrowlink mono" href="' + l.href + '" target="_blank" rel="noopener noreferrer">' + esc(l.text) + ' <i aria-hidden="true">↗</i></a>'); });
    var cols = '';
    cols += '<p class="lab mono">' + both({ ko: '● 기간', en: '● Date' }) + '</p><div class="val"><p>' + both(it.date) + (it.status ? ' · ' + both(it.status) : '') + '</p></div>';
    if (about) cols += '<p class="lab mono">' + both({ ko: '● 소개', en: '● About' }) + '</p><div class="val">' + about + '</div>';
    var cr = credHTML(it);
    if (cr) cols += '<p class="lab mono">' + both({ ko: '● 함께한 곳', en: '● Credits' }) + '</p><div class="val">' + cr + '</div>';
    if (links.length) cols += '<p class="lab mono">' + both({ ko: '● 링크', en: '● Links' }) + '</p><div class="val">' + links.map(function (x) { return '<p>' + x + '</p>'; }).join('') + '</div>';
    cols += '<p class="lab mono">' + both({ ko: '● 분야', en: '● Features' }) + '</p><div class="val"><p class="ph-detail__tags mono"><span class="pill">' + both(it.cat) + '</span>' + (it.tags || []).map(function (t) { return '<span class="pill">' + esc(t) + '</span>'; }).join('') + '</p></div>';
    var rel = related(it).map(function (x) {
      var k = items.indexOf(x);
      return '<a class="ph-card" href="' + itemHref(x) + '" data-open="' + k + '"><span class="ph-card__img"><canvas data-cover="' + k + '" width="480" height="300" aria-hidden="true"></canvas></span>' +
        '<span class="ph-card__meta"><span class="ph-card__t">' + iconHTML(x, 'is-sm') + '<strong>' + both(x.title) + '</strong></span><span class="mono">' + both({ ko: '자세히 보기', en: 'View project' }) + '</span></span></a>';
    }).join('');
    detIn.innerHTML =
      '<div class="ph-detail__head' + (coverHasTitle(it) ? ' is-sr' : '') + '">' + iconHTML(it, 'is-lg') + '<h1 class="ph-detail__title" id="dTitle">' + both(it.title) + '</h1>' +
      (it.sub ? '<p class="ph-detail__sub mono">' + both(it.sub) + '</p>' : '') + '</div>' +
      '<div class="ph-detail__meta">' + pills(it, 'ph-detail__tags') + live + '</div>' +
      '<div class="ph-detail__hero"><canvas id="dHero" aria-hidden="true"></canvas></div>' +
      '<p class="ph-detail__lead">' + both(it.desc, true) + '</p>' +
      '<div class="ph-detail__cols">' + cols + '</div>' +
      '<section class="ph-related"><h2>' + both({ ko: '관련 이력', en: 'Related work' }) + '</h2><div class="ph-related__grid">' + rel + '</div></section>';
    orgHead(it);
    requestAnimationFrame(function () { paintHero(); $$('canvas[data-cover]', detIn).forEach(fillCover); });
  }
  function paintHero() {
    var c = $('#dHero'); if (!c || openIdx < 0) return;
    var r = c.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w < 10 || h < 10) return;
    var src = coverFor(items[openIdx], w, h); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0);
  }
  window.addEventListener('resize', function () { if (openIdx >= 0) paintHero(); });
  function openDetail(i, fromHash) {
    if (!det || !items[i]) return;
    if (body.classList.contains('is-contact')) closeContact();
    var already = body.classList.contains('is-detail');
    if (!already) detailOpener = document.activeElement;
    openIdx = i; renderDetail(i);
    body.classList.add('is-detail'); applyInert();
    det.scrollTop = 0;
    if (window.PhGrid && window.PhGrid.setMode) window.PhGrid.setMode('detail');
    snd('open');
    var url = location.pathname + location.search + '#/work/' + items[i].id;
    if (!fromHash) {
      // 상세에서 관련 이력으로 옮길 때는 기록을 쌓지 않는다 → [닫기] 한 번에 격자로
      if (already) history.replaceState(history.state, '', url);
      else { history.pushState({ ph: 1 }, '', url); pushed = true; }
    }
    document.title = pageTitle();
    setTimeout(function () { try { det.focus({ preventScroll: true }); } catch (e) { det.focus(); } }, 60);
  }
  function closeDetail(quiet) {
    if (!det || !body.classList.contains('is-detail')) return;
    body.classList.remove('is-detail');
    openIdx = -1; orgHead(null); applyInert();
    if (window.PhGrid && window.PhGrid.setMode) window.PhGrid.setMode(body.classList.contains('is-list') ? 'list' : 'grid');
    if (!quiet) snd('close');
    document.title = pageTitle();
    var o = detailOpener; detailOpener = null;
    if (o && o.focus && document.contains(o) && o.offsetParent !== null) o.focus({ preventScroll: true });
  }
  function closeFromUser(quiet) {
    if (pushed && history.state && history.state.ph) { pushed = false; closeDetail(quiet); history.back(); return; }
    history.replaceState(null, '', location.pathname + location.search);
    pushed = false; closeDetail(quiet);
  }
  function syncHash() {
    var m = /^#\/work\/([\w-]+)/.exec(location.hash);
    if (m) {
      var i = -1; items.forEach(function (it, k) { if (it.id === m[1]) i = k; });
      if (i >= 0) { if (i !== openIdx) openDetail(i, true); return; }
    }
    pushed = false; closeDetail();
  }
  if (det) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-open]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault(); snd('click'); openDetail(+a.getAttribute('data-open'));
    });
    var cb = $('#detailClose'); if (cb) cb.addEventListener('click', function () { closeFromUser(); });
    window.addEventListener('popstate', syncHash);
    window.addEventListener('hashchange', syncHash);
  }

  /* ---------- 키보드 ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (body.classList.contains('is-contact')) { closeContact(); return; }
    var box = $('#filters'); if (box && box.classList.contains('is-open')) { toggleFilters(false); var fb = $('.ph-filter'); if (fb) fb.focus(); return; }
    if (body.classList.contains('is-detail')) { closeFromUser(); return; }
    if (body.classList.contains('is-list')) setView('grid');
  });

  /* ---------- 소개 페이지: 표지 띠 · 위 토글 ---------- */
  function strip() {
    var tr = $('.ph-strip__track'); if (!tr) return;
    var h = '';
    for (var k = 0; k < 2; k++) items.forEach(function (it, i) {
      var wide = i % 3 === 0;
      h += '<a class="ph-strip__item" href="index.html#/work/' + it.id + '" aria-label="' + esc(T(it.title)) + '"' + (k ? ' tabindex="-1" aria-hidden="true"' : '') + '><canvas data-cover="' + i + '" width="' + (wide ? 470 : 282) + '" height="282"></canvas></a>';
    });
    tr.innerHTML = h;
  }
  /* 소개의 두 판(프로필 · 목표) — 아래 막대 옆 칸에서 고른다(11-30 사용자 "프로필이랑 목표 페이지 다시 깔끔하게").
     바꿀 때는 화면 전환과 같은 페이드(같은 문서 View Transitions · 못 하면 바로). 주소 #goals 로 바로 열 수 있고,
     옛 주소 #stack · #business · #zones 등은 그 구역이 든 판을 열고 그리로 내려간다. */
  function panes() {
    var t = $('.ph-sub'), list = $$('[data-pane]'); if (!t || !list.length) return;
    var links = $$('a', t);
    function paneOf(hash) {
      var el = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
      var p = el && (el.matches('[data-pane]') ? el : el.closest('[data-pane]'));
      return p ? p.getAttribute('data-pane') : 'profile';
    }
    function current() { var on = list.filter(function (p) { return p.classList.contains('is-on'); })[0]; return on ? on.getAttribute('data-pane') : ''; }
    function apply(name) {
      list.forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-pane') === name); });
      links.forEach(function (a) { a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'); });
      $$('canvas[data-cover]').forEach(fillCover);
    }
    function show(name) {
      if (name === current()) { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
      var swap = function () { apply(name); window.scrollTo(0, 0); rise($('[data-pane="' + name + '"] .ph-h1'), true); };   // 새 판 제목도 밑에서 올라온다
      if (document.startViewTransition && !reduce) { var vt = document.startViewTransition(swap); if (vt && vt.ready) vt.ready.catch(function () {}); } else swap();
      snd('swipe');
      try { history.replaceState(history.state, '', location.pathname + location.search + (name === 'profile' ? '' : '#' + name)); } catch (e) { /* 무시 */ }
    }
    links.forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); show(a.getAttribute('href').slice(1)); }); });
    apply(paneOf(location.hash));
    var target = location.hash && location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && !target.matches('[data-pane]')) setTimeout(function () { target.scrollIntoView(); }, 60);
    window.addEventListener('hashchange', function () {
      var n = paneOf(location.hash); if (n !== current()) apply(n);
      var el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el && el.matches('[data-pane]')) window.scrollTo(0, 0);
      else if (el) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });   // 바닥 '둘러보기'에서 다른 판의 구역을 누른 경우(12-02)
    });
  }

  /* ---------- 첫 진입 인트로(12-01 사용자 "phantom 처음 들어가면 나오는 로딩 · 3D 애니메이션 — 문구가 쫙 펼쳐지면서 — 비슷하게") ----------
     머리(head)의 짧은 스크립트가 '이 창에서 처음 · 사이트 밖에서 들어옴 · 상세 · 문의 주소가 아님'이면 html.intro 를 붙인다.
     ① 글 둘이 펼쳐지며 나타나고 아래 막대는 '실제' 로딩만큼 찬다(로고 그림 · 글꼴 = PhGrid.prepare 진행 + 격자 준비 끝 — 지어낸 진행 없음)
     ② 다 받으면(글이 읽히도록 최소 1.1초) 글이 먼저 비켜나고, 그 뒤 가운데에 애니메이션(3판: chrome 액체 금속 공 · orbit 점 구 → 고리 → 빛줄 · ey 입자 → EY 마크).
        그 앞에서 글은 흐려졌다가 0.35초 뒤 밀려난다 ③ 끝나면 0.6초에 걷히고, 격자 등장 · 아래 막대 · 글자 올라오기가 그때 시작한다.
     Esc 로 건너뛴다 · 움직임 줄이기 설정이면 글 + 막대만 · 아주 느린 망은 7초에서 그냥 넘어간다. */
  var introProg = function () {}, introGrid = function () {};
  /* 12-01 3판(사용자 "더 고급스럽게 · EY 말고 다른 것도"): 세 가지 — chrome(기본) · orbit · ey. 주소 ?intro=chrome|orbit|ey 로 골라 볼 수 있다(그때는 늘 뜸). */
  function introVariant() { var m = /[?&]intro=(chrome|orbit|ey)\b/.exec(location.search); return m ? m[1] : 'orbit'; }   // 12-02 사용자 "orbit 으로"
  function introFx(cv, onSplit, onEnd, onLine) {
    var v = introVariant(), stop;
    if (v === 'chrome') { stop = fxChrome(cv, onEnd); if (stop) return stop; v = 'orbit'; }   // WebGL 이 안 되면 orbit
    if (v === 'orbit') return fxOrbit(cv, onEnd, onLine);
    return fxEY(cv, onSplit, onEnd);
  }
  function eo4(t) { return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 4); }
  function eio3(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function backOut(t) { var k = 1.4; t = Math.max(0, Math.min(1, t)) - 1; return t * t * ((k + 1) * t + k) + 1; }
  function backIn(t) { var k = 1.6; t = Math.max(0, Math.min(1, t)); return t * t * ((k + 1) * t - k); }

  /* ① chrome: 거울처럼 닦인 액체 금속 공(WebGL 레이마칭) — 스튜디오 조명(위 소프트박스 · 오른쪽 스트립 · 왼쪽 파란 테두리 빛).
        솟아오르고(0 ~ 1초) · 천천히 돌며 일렁이고(~ 2.25초) · 숨을 한 번 들이쉬듯 커졌다가 점으로 사라진다(~ 2.8초). */
  function fxChrome(cv, onEnd) {
    var W = window.innerWidth, H = window.innerHeight, S = Math.round(W < 760 ? Math.min(W * 0.8, 400) : Math.min(W * 0.4, H * 0.72, 600));
    var dpr = Math.min(1.5, window.devicePixelRatio || 1), el = document.createElement('canvas'), gl = null;
    el.className = 'ph-boot__gl'; el.width = Math.round(S * dpr); el.height = Math.round(S * dpr); el.style.width = el.style.height = S + 'px';
    try { gl = el.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }) || el.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) return null;
    var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    var FS = [
      'precision highp float;',
      'uniform vec2 uR;uniform float uT,uS,uA,uW;',
      'mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}',
      'float map(vec3 p){',
      '  p.xz*=rot(uT*.55);p.xy*=rot(uT*.31);',
      '  float r=.62*uS,d=length(p)-r;',
      '  float w=uW*uS*sin(3.1*p.x+uT*1.6)*sin(2.7*p.y+uT*1.25)*sin(3.3*p.z+uT*1.05);',
      '  w+=uW*.4*uS*sin(6.2*p.y+uT*2.2)*sin(5.1*p.x-uT*1.8);',
      '  return d+w;',
      '}',
      'vec3 nrm(vec3 p){vec2 e=vec2(.0015,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}',
      'vec3 env(vec3 d){',                                                                     // 크롬 공 스튜디오: 어두운 바닥 · 밝은 수평선 · 밝은 하늘 · 세로 스트립 둘
      '  float y=d.y;',
      '  vec3 c=mix(vec3(.012),vec3(.2),smoothstep(-.7,.02,y));',
      '  c+=vec3(.9)*smoothstep(.035,0.,abs(y-.03))*.75;',
      '  c=mix(c,vec3(.93),smoothstep(.38,.92,y));',
      '  c+=vec3(1.)*smoothstep(.06,0.,abs(d.x-.58))*smoothstep(-.25,.7,y)*.9;',
      '  c+=vec3(.85)*smoothstep(.045,0.,abs(d.x+.52))*smoothstep(-.25,.7,y)*.55;',
      '  c*=1.-.35*smoothstep(.2,1.,d.z);',
      '  return c;',
      '}',
      'void main(){',
      '  vec2 uv=(gl_FragCoord.xy-.5*uR)/min(uR.x,uR.y);',
      '  vec3 ro=vec3(0.,0.,4.),rd=normalize(vec3(uv,-1.6));',
      '  float t=0.,md=1e3,tm=0.;bool hit=false;',
      '  for(int i=0;i<80;i++){vec3 p=ro+rd*t;float d=map(p);if(d<md){md=d;tm=t;}if(d<.0015){hit=true;break;}t+=d*.85;if(t>7.)break;}',
      '  float px=2.5/min(uR.x,uR.y);',
      '  float a=hit?1.:1.-smoothstep(0.,px*1.6,md);',
      '  if(a<=0.001){gl_FragColor=vec4(0.);return;}',
      '  vec3 p=ro+rd*(hit?t:tm),n=nrm(p),r=reflect(rd,n);',
      '  float fr=pow(1.-max(dot(n,-rd),0.),3.);',
      '  vec3 col=env(r)*(.8+.2*fr);',
      '  col+=vec3(1.)*pow(max(dot(r,normalize(vec3(.45,.75,.5))),0.),90.)*1.4;',
      '  col+=vec3(.1,.35,1.)*pow(fr,2.2)*.55;',                                                  // 파랑은 가장자리 가는 테두리에만
      '  col=col/(1.+col*.3);',
      '  gl_FragColor=vec4(col*a*uA,a*uA);',
      '}'
    ].join('\n');
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var pr;
    try {
      pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
    } catch (e) { try { console.warn('[intro] chrome', e); } catch (x) { /* 무시 */ } return null; }
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    var la = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
    var uR = gl.getUniformLocation(pr, 'uR'), uT = gl.getUniformLocation(pr, 'uT'), uS = gl.getUniformLocation(pr, 'uS'), uA = gl.getUniformLocation(pr, 'uA'), uW = gl.getUniformLocation(pr, 'uW');
    gl.viewport(0, 0, el.width, el.height); gl.uniform2f(uR, el.width, el.height);
    cv.parentNode.insertBefore(el, cv.nextSibling);
    var t0 = 0, raf = 0, dead = false, TE = 2.8;
    function frame(now) {
      if (dead) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      var s = t < 1 ? backOut(t / 1) : t < 2.25 ? 1 : 1 - backIn((t - 2.25) / 0.55);
      var w = 0.05 + 0.07 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.5) / 1.7)));
      var a = Math.min(1, t / 0.25) * (t > 2.6 ? Math.max(0, 1 - (t - 2.6) / 0.2) : 1);
      gl.uniform1f(uT, t + 0.6); gl.uniform1f(uS, Math.max(0, s)); gl.uniform1f(uW, w); gl.uniform1f(uA, a);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (t >= TE) { dead = true; onEnd(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return function () { dead = true; cancelAnimationFrame(raf); };
  }

  /* ② orbit: 점 1,600개로 된 구(피보나치 배치)가 돌며(앞은 밝고 크게 · 뒤는 흐리게) 고리로 바뀌고,
        고리가 옆으로 누우며 한 줄의 빛이 된 뒤 그 줄이 좌우로 번지며 사라진다(약 2.9초). */
  function fxOrbit(cv, onEnd, onLine) {                               // onLine(fl, xs): 글도 같은 빛줄로(12-02 사용자 "선이 될 때 문구도 같이 스무스하게 선으로")
    var c = cv.getContext && cv.getContext('2d');
    if (!c) { setTimeout(onEnd, 600); return function () {}; }
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var Rr = W < 760 ? W * 0.3 : Math.min(W * 0.14, H * 0.25), N = W < 760 ? 1000 : 1600, P = [], GA = Math.PI * (3 - Math.sqrt(5)), i;
    function Rn(k) { var x = Math.sin(k * 91.3 + 17.1) * 43758.5453; return x - Math.floor(x); }
    for (i = 0; i < N; i++) {
      var y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), th = GA * i, v = (i * 0.618034 % 1) * Math.PI * 2, R0 = 1.05, r0 = 0.3;
      P.push({ sx: Math.cos(th) * r, sy: y, sz: Math.sin(th) * r,
               tx: (R0 + r0 * Math.cos(v)) * Math.cos(th), ty: r0 * Math.sin(v), tz: (R0 + r0 * Math.cos(v)) * Math.sin(th),
               b: Rn(i) < 0.07 });
    }
    var t0 = 0, raf = 0, dead = false, TE = 2.9, F = 3.2;
    function frame(now) {
      if (dead) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.translate(W / 2, H / 2);
      var e = eo4(t / 0.9), m = eio3((t - 0.85) / 0.85), fl = eio3((t - 1.8) / 0.5), xs = eio3((t - 2.3) / 0.6);
      var spin = t * 0.85, tilt = 0.5 * (1 - fl), cs = Math.cos(spin), sn = Math.sin(spin), ct = Math.cos(tilt), st = Math.sin(tilt);
      var ga = Math.min(1, t / 0.2) * (1 - xs);
      c.globalCompositeOperation = 'lighter';
      for (i = 0; i < P.length; i++) {
        var p = P[i], x = p.sx + (p.tx - p.sx) * m, y = p.sy + (p.ty - p.sy) * m, z = p.sz + (p.tz - p.sz) * m;
        var X = x * cs + z * sn, Z = -x * sn + z * cs, Y = y * ct - Z * st; Z = y * st + Z * ct;
        Y *= 1 - 0.985 * fl; X *= 1 + 2.4 * xs;
        var k = F / (F - Z * 0.9), dep = (Z + 1.4) / 2.8, sz = (0.7 + 1.5 * dep) * k * (W < 760 ? 1 : 1.15);
        var al = ga * (0.18 + 0.82 * dep) * (0.55 + 0.45 * e);
        c.fillStyle = p.b ? 'rgba(80,140,255,' + al.toFixed(3) + ')' : 'rgba(255,255,255,' + (al * 0.9).toFixed(3) + ')';
        c.fillRect(X * Rr * e * k - sz / 2, Y * Rr * e * k - sz / 2, sz, sz);
      }
      if (fl > 0) {                                                    // 누운 고리 → 한 줄의 빛
        var lw = Rr * (2.6 + 4.5 * xs), g = c.createLinearGradient(-lw, 0, lw, 0), la = fl * (1 - xs) * 0.55;
        g.addColorStop(0, 'rgba(26,90,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + la.toFixed(3) + ')'); g.addColorStop(1, 'rgba(26,90,255,0)');
        c.fillStyle = g; c.fillRect(-lw, -1, lw * 2, 2);
      }
      c.globalCompositeOperation = 'source-over';
      if (fl > 0 && onLine) { try { onLine(fl, xs); } catch (er) { onLine = null; } }
      if (t >= TE) { dead = true; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); onEnd(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return function () { dead = true; cancelAnimationFrame(raf); };
  }

  function fxEY(cv, onSplit, onEnd) {
    /* 12-01 2판(사용자 "좀 더 고급스럽게 · 무지개 빼고"): 흑백 + 로고 파랑만.
       ① 고운 입자 수천 개가 깊이(3D)에서 천천히 돌며 모여 EY 마크가 된다(0 ~ 1.25초)
       ② 마크가 또렷해지고 가는 빛줄기가 비스듬히 한 번 지나간다(1.25 ~ 1.95초)
       ③ 마크가 아주 조금 커지며 사라진다(2.05 ~ 2.75초) */
    var c = cv.getContext && cv.getContext('2d'), img = new Image(), raf = 0, dead = false, t0 = 0;
    function bail() { if (dead) return; dead = true; onSplit(); setTimeout(onEnd, 900); }
    if (!c) { bail(); return function () {}; }
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var mw = Math.round(Math.min(W < 760 ? W * 0.6 : W * 0.3, 480)), mh = 0, cx = W / 2, cy = H / 2, mask = null, glint = null, pts = [];
    var TA = 1.25, TS0 = 1.3, TS1 = 1.95, TX0 = 2.05, TE = 2.75;
    function R(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function eo(t) { return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 4); }                 // 빠르게 다가와 천천히 멈춘다
    function eio(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function prep() {
      mh = Math.round(mw * img.naturalHeight / img.naturalWidth);
      mask = document.createElement('canvas'); mask.width = mw; mask.height = mh;
      var m = mask.getContext('2d'); m.drawImage(img, 0, 0, mw, mh);
      var data = m.getImageData(0, 0, mw, mh).data;
      glint = document.createElement('canvas'); glint.width = mw; glint.height = mh;
      var N = W < 760 ? 1500 : 2800, tries = 0;
      while (pts.length < N && tries < N * 40) {
        tries++;
        var px = Math.floor(R(tries * 1.3) * mw), py = Math.floor(R(tries * 2.7 + 5) * mh), q = (py * mw + px) * 4;
        if (data[q + 3] < 150) continue;
        var a = R(tries * 3.3) * Math.PI * 2, el = (R(tries * 4.4) - 0.5) * Math.PI * 0.9, rad = mw * (0.55 + 0.75 * R(tries * 5.5));
        pts.push({ x: px - mw / 2, y: py - mh / 2,                                       // 도착점(마크 위)
                   sx: Math.cos(a) * Math.cos(el) * rad, sy: Math.sin(el) * rad * 0.7, sz: Math.sin(a) * Math.cos(el) * rad - 260,   // 출발점(둘레 공간 · 조금 뒤)
                   d: R(tries * 6.6) * 0.42, r: data[q], g: data[q + 1], b: data[q + 2], s: 0.8 + 0.9 * R(tries * 7.7) });
      }
    }
    function assemble(t) {                                             // 입자가 Y 축으로 천천히 돌며(28° → 0°) 제자리로
      var phi = 0.5 * (1 - eio(Math.min(1, t / TA))), cs = Math.cos(phi), sn = Math.sin(phi), f = 1100;
      var fade = t < 0.95 ? 1 : Math.max(0, 1 - (t - 0.95) / 0.45);  // 마크가 또렷해지는 동안 입자는 걷힌다
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i], u = eo((t - p.d) / 0.85);
        if (u <= 0) continue;
        var x = p.sx + (p.x - p.sx) * u, y = p.sy + (p.y - p.sy) * u, z = p.sz * (1 - u);
        var X = x * cs + z * sn, Z = -x * sn + z * cs, s = f / Math.max(120, f - Z), sz = p.s * s;
        c.fillStyle = 'rgba(' + p.r + ',' + p.g + ',' + p.b + ',' + (Math.min(1, u * 1.6) * 0.92 * fade).toFixed(3) + ')';
        c.fillRect(X * s - sz / 2, y * s - sz / 2, sz, sz);
      }
    }
    function sweep(k) {                                                // 가는 빛줄기(마크 모양 안에서만 · 더하기 합성)
      var g = glint.getContext('2d'), x = -mw * 0.35 + (mw * 1.7) * k;
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, mw, mh);
      var gr = g.createLinearGradient(x - mw * 0.16, 0, x + mw * 0.16, mh * 0.35);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, mw, mh);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0);
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.sin(Math.PI * k) * 0.9; c.drawImage(glint, -mw / 2, -mh / 2); c.restore();
    }
    function frame(now) {
      if (dead) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      c.translate(cx, cy);
      if (t < TA + 0.25) assemble(t);
      var solid = eio((t - 0.85) / 0.5);                               // 또렷한 마크
      if (solid > 0) {
        var x = t < TX0 ? 0 : eio((t - TX0) / (TE - TX0)), sc = 1 + 0.07 * x;
        c.save(); c.scale(sc, sc); c.globalAlpha = solid * (1 - x);
        c.shadowColor = 'rgba(26,90,255,.35)'; c.shadowBlur = 28 * (1 - x);           // 아주 옅은 파란 빛무리
        c.drawImage(mask, -mw / 2, -mh / 2); c.shadowBlur = 0;
        if (t > TS0 && t < TS1) { c.globalAlpha = 1 - x; sweep((t - TS0) / (TS1 - TS0)); }
        c.restore();
      }
      if (t >= 0.35 && onSplit) { var s0 = onSplit; onSplit = null; s0(); }
      if (t >= TE) { dead = true; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); onEnd(); return; }
      raf = requestAnimationFrame(frame);
    }
    var gone = setTimeout(bail, 1200);                                 // 마크 그림이 늦으면 애니메이션 없이 넘어간다
    img.onload = function () {
      if (dead) return; clearTimeout(gone);
      try { prep(); } catch (e) { bail(); return; }
      raf = requestAnimationFrame(frame);
    };
    img.onerror = function () { clearTimeout(gone); bail(); };
    img.src = 'icons/ey-mark.png';
    return function () { dead = true; cancelAnimationFrame(raf); clearTimeout(gone); };
  }
  function introRun() {
    var el = $('.ph-boot'), bar = el && $('.ph-boot__bar', el), cv = el && $('.ph-boot__fx', el);
    window.__introRun = 1;
    if (!el || !html.classList.contains('intro')) { html.classList.remove('intro'); if (el && el.parentNode) el.parentNode.removeChild(el); return Promise.resolve(); }
    var t0 = performance.now(), p = 0, ready = false, started = false, fin = false, stopFx = function () {};
    return new Promise(function (resolve) {
      function paint() { if (bar) bar.style.transform = 'scaleX(' + Math.min(1, p * 0.9 + (ready ? 0.1 : 0)).toFixed(3) + ')'; }
      introProg = function (x) { if (x > p) { p = x; paint(); } };
      introGrid = function () { ready = true; p = 1; paint(); go(); };
      var cap = setTimeout(introGrid, 7000);
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-in'); }); });
      function go() {
        if (started) return; started = true; clearTimeout(cap);
        setTimeout(play, Math.max(0, 1100 - (performance.now() - t0)) + 650);   // 글이 읽힐 만큼 + 막대가 끝까지 차는 시간(0.6초)
      }
      function play() {                                              // 12-01 사용자 "글이 먼저 펼쳐지고 애니메이션은 뒤에 — 두 겹을 섞지 말 것"
        if (fin) return;
        snd('riser');
        el.classList.add('is-out');                                  // ① 글이 먼저 펼쳐져 비켜난다(PC 좌우 ±20vw · 폰 위아래 30vh · 참고 사이트처럼 글은 남는다)
        if (reduce || !cv) { setTimeout(end, 900); return; }
        setTimeout(function () {                                     // ② 다 비켜난 뒤에야 가운데에 마크 애니메이션(겹치지 않는다)
          if (fin) return;
          el.classList.add('is-dim');
          stopFx = introFx(cv, function () {}, end, lineText);
        }, 950);
      }
      /* orbit 끝: 고리가 누워 빛줄이 될 때 글 둘도 그 줄로 — 세로로 납작해지며(폰은 위 · 아래에서 가운데로 모이며) 줄에 얹히고,
         줄이 좌우로 번질 때 같이 늘어나며 사라진다. 애니메이션이 끝난 자리에서 그대로 이어받아 튀지 않는다. */
      var lineBase = null;
      function lineText(fl, xs) {
        var ps = [$('.ph-boot__a', el), $('.ph-boot__b', el)];
        if (!lineBase) {
          var W = window.innerWidth, H = window.innerHeight, mob = W < 1024;
          lineBase = ps.map(function (p, i) {                      // 먼저 지금 자리를 재고(애니메이션 끝 자리) 그다음 애니메이션을 끈다
            if (!p) return null;
            var sg = i ? 1 : -1, r = p.getBoundingClientRect();
            return { sg: sg, mob: mob, W: W, H: H, dy: r.top + r.height / 2 - (mob ? sg * 0.3 * H : 0) - H / 2 };
          });
          el.classList.add('is-line');
        }
        ps.forEach(function (p, i) {
          var b = lineBase[i]; if (!p || !b) return;
          var tx = b.mob ? 0 : b.sg * (0.2 + 0.22 * xs) * b.W;
          var ty = (b.mob ? b.sg * 0.3 * b.H * (1 - fl) : 0) - b.dy * fl;
          var sx = 1 + (b.mob ? 1.6 : 0.6) * xs, sy = Math.max(0.06, 1 - 0.94 * fl);   // 끝까지 가는 빛줄기로 남는다(사라지지 않고 줄이 된다)
          p.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
          p.style.opacity = (1 - xs).toFixed(3);
          p.style.color = 'rgba(255,255,255,' + (0.62 + 0.38 * fl).toFixed(3) + ')';
        });
      }
      function end() {
        if (fin) return; fin = true; stopFx(); clearTimeout(cap);
        el.classList.add('is-fading'); html.classList.remove('intro');
        document.removeEventListener('keydown', esc);
        resolve();
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 700);
      }
      function esc(e) { if (e.key === 'Escape') end(); }
      document.addEventListener('keydown', esc);
    });
  }

  /* ---------- 시작 ---------- */
  var introP = introRun();
  // 예전 한 장짜리 사이트의 구역 주소(#about · #stack · #goals · #business)로 들어와도 새 자리로
  var oldHash = { '#about': 'about.html', '#stack': 'about.html#stack', '#goals': 'about.html#goals', '#business': 'about.html#business' };
  if (page === 'work' && oldHash[location.hash]) { location.replace(oldHash[location.hash]); return; }
  setLang(lang(), true);
  paintSound();
  if (hl) { hl.style.transition = 'none'; moveHl(currentNav()); void hl.offsetWidth; hl.style.transition = ''; }   // 첫 자리는 미끄러지지 않고 바로
  applyInert();
  requestAnimationFrame(function () { booted = true; });
  /* 옆 칸은 글꼴 · 무거운 준비(격자 · 표지 그림) · 화면 전환이 끝난 뒤 두 틀 쉬고 편다 — 그래야 끊기지 않는다 */
  var heavyDone = function () {};
  if (dock) {
    var openExt = function () { if (extReady) return; extReady = true; syncExt(); };
    var fontsP = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var heavyP = new Promise(function (res) { heavyDone = res; setTimeout(res, 1600); });
    fontsP.then(function () { syncExt(true); });                     // 펴 둔 칸은 글꼴이 들어온 뒤 폭을 다시 맞춘다
    Promise.all([fontsP, heavyP, vtP, introP]).then(function () { requestAnimationFrame(function () { requestAnimationFrame(openExt); }); });
    introP.then(function () { setTimeout(openExt, 3000); });         // 인트로가 걷힌 뒤에 편다(가려진 채 펴지면 움직임이 안 보인다)
    window.addEventListener('resize', function () { syncExt(true); var fx = $('#filters'); if (fx && fx.classList.contains('is-open')) placeFilters(); });
  }
  /* 화면 전환 페이드 — 브라우저가 화면 전환(View Transitions)을 하면 CSS 가 맡고, 못 하는 브라우저만 여기서 흐리게 나갔다 들어온다 */
  if (!('PageRevealEvent' in window)) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || a.target === '_blank' || a.hasAttribute('download')) return;
      var u; try { u = new URL(a.href, location.href); } catch (er) { return; }
      if (u.origin !== location.origin || !/\.html$|\/$/.test(u.pathname) || (u.pathname === location.pathname && u.search === location.search)) return;
      e.preventDefault(); html.classList.add('pg-out');
      setTimeout(function () { location.href = u.href; }, reduce ? 0 : 230);
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) html.classList.remove('pg-out'); });
  }
  if (location.hash === '#contact') setTimeout(function () { openContact(); }, 250);
  var refreshCovers = function () { coverCache = {}; if (openIdx >= 0) paintHero(); $$('canvas[data-cover]').forEach(fillCover); };
  if (page === 'work') {
    buildFilters();
    var q = new URLSearchParams(location.search), f0 = q.get('cat') ? { cat: q.get('cat') } : q.get('tag') ? { tag: q.get('tag') } : null;
    renderList(null);
    if (f0) applyFilter(f0, true); else filterLabel();
    var fb = $('.ph-filter'); if (fb) fb.addEventListener('click', function () { toggleFilters(); });
    document.addEventListener('click', function (e) { var box = $('#filters'); if (box && box.classList.contains('is-open') && !e.target.closest('#filters') && !e.target.closest('.ph-filter')) toggleFilters(false); });
    syncHash();                                                     // 상세 주소로 바로 들어오면 곧장 연다(격자를 기다리지 않음)
    var canvas = $('#grid');
    var toList = function () { setView('list', true); var v = $('.ph-view'); if (v) v.hidden = true; syncExt(true); heavyDone(); introGrid(); };
    if (canvas && window.PhGrid) {
      window.PhGrid.prepare(function (x) { introProg(x); }).then(refreshCovers);   // 그림 · 글꼴을 받는 만큼 인트로 막대가 찬다
      window.PhGrid.init(canvas, { onOpen: function (i) { openDetail(i); }, onLost: toList }).then(function (ok) {
        if (ok) {                                                   // 격자 등장은 인트로가 걷힐 때(그동안은 그리기도 쉰다 — 마크 애니메이션이 끊기지 않게)
          if (html.classList.contains('intro')) window.PhGrid.pause();
          introGrid();
          introP.then(function () { window.PhGrid.resume(); window.PhGrid.start(); });
          heavyDone();
        } else toList();
      }, toList);
    } else toList();
  } else {
    strip(); panes();
    if (window.PhGrid) window.PhGrid.prepare().then(function () { refreshCovers(); heavyDone(); }); else heavyDone();
  }
  introP.then(function () { riseAll(document); });                  // 글자 올라오기(첫 제목은 바로, 나머지는 화면에 들어올 때) — 인트로가 있으면 걷힐 때

  /* ---------- 배경 음악: 화면마다 다른 곡 · 움직이면 테이프 속도가 바뀐다(12-01 사용자 "움직일 때 음악이 왜곡 · 프로젝트는 신나는 곡 · 소개는 다른 계열") ----------
     참고 사이트(phantom.land)의 방식을 그대로 따른다(곡은 직접 합성 — ph-sound.js):
     · 곡: 격자 = 앰비언트 · 이력 상세 = 하우스(116BPM) · 소개 = 어두운 앰비언트 맥박 '노와르'(77BPM · 12-02 · phantom.land 소개 곡의 결). 문의 창이 열리면 먹먹하게(300Hz).
     · 격자(끌기 모드): 캔버스를 누르고 0.1초 지나면 속도 = 1 − (화면 가운데에서 포인터까지 거리 ÷ 반대각선) · 끄는 동안 계속 · 놓으면 1.
       (참고 사이트는 0 까지 내려가지만 여기선 0.35 아래로는 안 내린다 — 내가 정한 값)
     · 상세 · 소개(스크롤 모드): 휠 한 번에 속도 = 1 + 0.3 × min(1, |deltaY| ÷ 100) · 멈추면 0.16초 뒤 1 로 돌아온다.
       폰 · 트랙패드는 스크롤 빠르기(한 화면 틀에 움직인 px × 4)를 같은 식에 넣는다(12-01 검토: touchmove 만으로는 거의 안 들림).
       쪽의 30% 아래부터 잔향이 늘어난다(맨 아래 = 최대). */
  (function music() {
    var S = window.PhSound; if (!S || !S.scene) return;
    function want() { return page !== 'work' ? 'other' : body.classList.contains('is-detail') ? 'project' : 'grid'; }
    function sync() {
      ty = null;                                                      // 화면이 바뀌면 스크롤 빠르기 기준을 새로 잡는다
      S.scene(want());
      S.muffle(body.classList.contains('is-contact'));
      if (want() === 'grid') { S.space(0); if (!held) S.rate(1, 0.12); }
    }
    var held = false, holdT = 0, lastD = 0, wheelT = 0, ty = null, raf = 0;
    if (window.MutationObserver) new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ['class'] });
    sync();

    function dist(x, y) {
      var a = window.innerWidth / 2, b = window.innerHeight / 2, dx = x - a, dy = y - b;
      return Math.min(1, Math.sqrt(dx * dx + dy * dy) / Math.max(1, Math.sqrt(a * a + b * b)));
    }
    function dragRate() { return Math.max(0.35, 1 - lastD); }
    var cv = page === 'work' ? $('#grid') : null;
    if (cv) {
      window.addEventListener('pointerdown', function (e) {
        if (e.target !== cv || want() !== 'grid' || body.classList.contains('is-list')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        lastD = dist(e.clientX, e.clientY);
        clearTimeout(holdT);
        holdT = setTimeout(function () { held = true; S.rate(dragRate(), 0.1); }, 100);
      }, true);
      window.addEventListener('pointermove', function (e) {
        lastD = dist(e.clientX, e.clientY);
        if (held) S.rate(dragRate(), 0.1);
      }, { passive: true });
      var up = function () { clearTimeout(holdT); if (held) { held = false; S.rate(1, 0.1); } };
      window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); window.addEventListener('blur', up);
    }

    function nudge(px) {                                              // 스크롤 모드: 굴린 만큼 잠깐 빨라졌다가 돌아온다
      if (want() === 'grid' || body.classList.contains('is-contact')) return;
      S.rate(1 + 0.3 * Math.min(1, Math.abs(px) / 100), 0.1);
      clearTimeout(wheelT); wheelT = setTimeout(function () { S.rate(1, 0.15); }, 160);
    }
    window.addEventListener('wheel', function (e) { nudge(e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? window.innerHeight : 1)); }, { passive: true });

    function depth() {                                                // 쪽을 얼마나 내려왔나 → 잔향 · 스크롤 빠르기 → 속도(손가락 · 관성 · 트랙패드도 같은 길)
      raf = 0;
      if (want() === 'grid') { ty = null; return; }
      var el = page === 'work' ? det : (document.scrollingElement || document.documentElement);
      if (!el) return;
      var top = el.scrollTop, dy = ty == null ? 0 : top - ty;
      ty = top;
      if (dy && Math.abs(dy) < 400) nudge(dy * 4);                     // 한 화면 틀에 25px 이상 = 최대(1.3) · 400px 넘게 튀는 건 코드가 옮긴 것이라 뺀다
      var max = el.scrollHeight - el.clientHeight, r = max > 0 ? top / max : 0;
      S.space(Math.max(0, (r - 0.3) / 0.7));
    }
    function onScroll() { if (!raf) raf = requestAnimationFrame(depth); }
    window.addEventListener('scroll', onScroll, { passive: true });
    if (det) det.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  })();

  /* ---------- 소리 켜기 안내(12-01 사용자 "그 사이트 처음 들어가면 소리 켜고 끌 건지 나오는 것 비슷하게") ----------
     phantom.land 처럼 커서 바로 옆에 점 무늬 + 'CLICK TO ENABLE SOUND' 가 따라다니고, 클릭하면 소리가 켜진다(그 클릭은 원래 동작도 그대로 한다).
     소리를 한 번도 고른 적 없을 때만(localStorage 'eyk-sound' 없음) · 한 창(세션)에 한 번 · 10초 지나면 조용히 사라진다(꺼진 채).
     폰은 커서가 없어 아래 메뉴 위 가운데에 뜨고, 탭하면 켜진다. 머리글 [소리] 버튼을 누르거나 Esc 를 누르면 안내만 사라진다. */
  (function soundAsk() {
    if (!window.PhSound || window.PhSound.isOn()) return;
    try {
      if (localStorage.getItem('eyk-sound') !== null || sessionStorage.getItem('eyk-sound-ask')) return;
      sessionStorage.setItem('eyk-sound-ask', '1');
    } catch (e) { return; }
    if (/^#\/work\//.test(location.hash) || location.hash === '#contact') return;   // 상세 · 문의로 바로 들어오면 묻지 않는다
    var touch = !(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    var el = document.createElement('div');
    el.className = 'ph-ask mono' + (touch ? ' is-touch' : '');
    el.setAttribute('aria-hidden', 'true');
    var dots = '';
    for (var cx = 0; cx < 8; cx++) for (var cy = 0; cy < 3; cy++) dots += '<circle cx="' + (1 + cx * 3) + '" cy="' + (1 + cy * 3) + '" r="1"/>';
    el.innerHTML = '<svg viewBox="0 0 23 8" width="23" height="8">' + dots + '</svg><span class="ph-ask__t">' +
      both(touch ? { ko: '탭하여 소리 켜기', en: 'Tap to enable sound' } : { ko: '클릭하여 소리 켜기', en: 'Click to enable sound' }) + '</span>';
    body.appendChild(el);
    var circles = $$('circle', el), alive = true, shown = false, mx = -1, my = -1, raf = 0, eq = 0, down = null, tOut = 0;
    function place() { raf = 0; if (!touch && mx >= 0) el.style.transform = 'translate(' + (mx + 10) + 'px,' + (my - 17) + 'px)'; }
    function show() {
      if (!alive || shown || (!touch && mx < 0)) return;
      shown = true; place(); el.classList.add('is-on');
      tOut = setTimeout(function () { bye(false); }, 12000);            // 보인 뒤 12초 동안 누르지 않으면 꺼진 채 사라진다
    }
    function dance() {                                                  // 점 무늬가 소리 막대처럼 들썩인다(아래 줄부터 켜짐)
      circles.forEach(function (c, i) { var col = Math.floor(i / 3), row = i % 3, lv = (Math.sin(Date.now() / 260 + col * 1.3) + 1) * 1.5; c.setAttribute('opacity', (2 - row) < lv ? '0.95' : '0.2'); });
    }
    function bye(on) {
      if (!alive) return; alive = false;
      clearInterval(eq); clearTimeout(tOut);
      window.removeEventListener('mousemove', move); window.removeEventListener('pointerdown', pd, true); window.removeEventListener('pointerup', pu, true); document.removeEventListener('keydown', key);
      if (on) { $('.ph-ask__t', el).innerHTML = both({ ko: '소리 켜짐', en: 'Sound on' }); el.classList.add('is-done'); }
      setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500); }, on ? 900 : 0);
    }
    function move(e) { mx = e.clientX; my = e.clientY; if (!shown) setTimeout(show, 0); if (!raf) raf = requestAnimationFrame(place); }
    function pd(e) { down = e.isPrimary ? [e.clientX, e.clientY] : null; }
    function pu(e) {
      if (!down || !alive) return;
      var moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8; down = null;
      if (moved || (e.target.closest && e.target.closest('.ph-sound'))) return;   // 끌기는 아님 · 머리글 [소리] 버튼은 그 버튼이 처리
      window.PhSound.setOn(true);                                       // 누른 그 순간(사용자 제스처) 안에서 켠다
      bye(true);
    }
    function key(e) { if (e.key === 'Escape') bye(false); }
    window.addEventListener('mousemove', move, { passive: true });
    window.addEventListener('pointerdown', pd, true);
    window.addEventListener('pointerup', pu, true);
    document.addEventListener('keydown', key);
    if (window.PhSound.onChange) window.PhSound.onChange(function () { bye(window.PhSound.isOn()); });
    eq = setInterval(dance, 90); dance();
    setTimeout(function () { if (touch) show(); }, reduce ? 0 : 1200); // 폰: 첫 그림 · 막대가 올라온 뒤
  })();
})();
