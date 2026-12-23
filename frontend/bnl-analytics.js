/* ════════════════════════════════════════════════════════════
   bnl-analytics.js (v11) — 방문 분석 + 구글 애널리틱스
   · 조회수, 스크롤, 구역별 본 시간, 클릭 위치, 마우스 움직임, 신청서 단계를 기록합니다.
   · 입력한 글자, 이름, IP 는 보내지 않습니다. 관리자 회원과 검색 로봇은 세지 않습니다.
   · 구글 애널리틱스 측정 ID 는 관리자 [방문 분석 → 설정]에서 넣습니다.
   · 내 방문을 빼려면 주소 뒤에 ?bnl_notrack=1 (다시 세려면 ?bnl_notrack=0)
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BNL_STATS) return;
  window.BNL_STATS = {};
  var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }

  /* ───────── 구역 나누기: h1·h2 제목이 있는 덩어리마다 한 구역 ───────── */
  function heads(el) { return (el.matches('h1,h2') ? 1 : 0) + el.querySelectorAll('h1,h2').length; }
  function label(el) {
    var h = el.querySelector('h1,h2,h3,strong'); if (el.matches('h1,h2')) h = el;
    var t = ((h && (h.innerText || h.textContent)) || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 50) || '(제목 없는 구역)';
  }
  var SKIP = /^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE)$/;
  function withHead(el) { return Array.prototype.filter.call(el.children, function (x) { return !SKIP.test(x.tagName) && heads(x); }); }
  function splits(el) { var k = withHead(el); return k.length > 1 || (k.length === 1 && splits(k[0])); }
  function sections() {
    var out = [];
    (function walk(el, path) {
      var prev = null;
      Array.prototype.forEach.call(el.children, function (c, i) {
        if (SKIP.test(c.tagName) || c.id === 'menu_navi' || /^bnl(Modal|Busy|Ref|Heat|Gate)/.test(c.id)) return;
        var pos = getComputedStyle(c).position; if (pos === 'fixed' || pos === 'absolute' || !c.offsetHeight) return;
        var key = c.id || path + '>' + i;
        if (c.id === 'footer_template') { out.push({ els: [c], k: 'footer', l: '푸터' }); prev = null; return; }
        if (splits(c)) { prev = null; return walk(c, key); }
        if (prev && !heads(c) && !c.matches('section')) { prev.els.push(c); return; }   // 제목 없는 덩어리는 바로 앞 구역에 붙임
        prev = { els: [c], k: key.slice(0, 80), l: label(c) }; out.push(prev);
      });
    })(document.body, 'p');
    return out.filter(function (s) { var r = box(s); return r.bottom - r.top >= 60; }).slice(0, 60);
  }
  function box(s) {   // 화면 기준 좌표
    var r = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
    s.els.forEach(function (e) { var b = e.getBoundingClientRect(); r.left = Math.min(r.left, b.left); r.top = Math.min(r.top, b.top); r.right = Math.max(r.right, b.right); r.bottom = Math.max(r.bottom, b.bottom); });
    r.width = Math.max(1, r.right - r.left); r.height = Math.max(1, r.bottom - r.top); return r;
  }
  function rect(s) { var r = box(s); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }

  /* ════════ 히트맵 보기 (관리자 화면 안에서만) ════════ */
  if (q.get('bnl_heat') === '1' && window.parent !== window) {
    var D = null, layer = null;
    var color = function (v) { v = Math.max(0, Math.min(1, v)); return 'hsla(' + Math.round(220 - 220 * v) + ',90%,50%,'; };
    var draw = function () {
      if (!D) return; if (layer) layer.remove();
      layer = document.createElement('div'); layer.id = 'bnlHeat'; layer.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:0;z-index:29000;pointer-events:none';
      document.documentElement.appendChild(layer);
      var by = {}; (D.points || []).forEach(function (p) { (by[p.s] = by[p.s] || []).push(p); });
      var mx = Math.max.apply(null, [1].concat((D.points || []).map(function (p) { return +p.n; }))), mm = Math.max.apply(null, [1].concat((D.sections || []).map(function (s) { return +s.ms; })));
      sections().forEach(function (s) {
        var r = rect(s), info = (D.sections || []).filter(function (x) { return x.k === s.k; })[0];
        var d = document.createElement('div'); d.style.cssText = 'position:absolute;left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px;overflow:hidden;box-sizing:border-box';
        if (D.mode === 'time') {
          if (info) { d.style.background = color(info.ms / mm) + '.26)'; d.style.borderTop = '2px solid ' + color(info.ms / mm) + '.9)'; }
          var t = document.createElement('div'); t.textContent = info ? '도달 ' + Math.round(info.seen / Math.max(1, D.n) * 100) + '% · 평균 ' + (info.ms / 1000).toFixed(1) + '초' : '기록 없음';
          t.style.cssText = 'position:sticky;top:80px;display:inline-block;margin:10px;padding:8px 14px;background:#0f2a57;color:#fff;font:700 15px/1.3 Pretendard,sans-serif'; d.style.overflow = 'visible'; d.appendChild(t);
        } else if (by[s.k]) {
          var c = document.createElement('canvas'), k = Math.min(1, 4000 / r.h); c.width = Math.max(1, r.w * k); c.height = Math.max(1, r.h * k); c.style.cssText = 'width:100%;height:100%;display:block';
          var g = c.getContext('2d'), R = (D.mode === 'move' ? 44 : 26) * k;
          by[s.k].sort(function (a, b) { return a.n - b.n; }).forEach(function (p) {
            var px = (D.mode === 'move' ? (+p.x + .5) / 20 : p.x / 1000) * c.width, py = (D.mode === 'move' ? (+p.y + .5) / 40 : p.y / 1000) * c.height, v = Math.sqrt(p.n / mx), col = color(v);
            var gr = g.createRadialGradient(px, py, 0, px, py, R); gr.addColorStop(0, col + (.35 + .5 * v) + ')'); gr.addColorStop(1, col + '0)'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, R, 0, 7); g.fill();
          });
          d.appendChild(c);
        }
        layer.appendChild(d);
      });
    };
    window.addEventListener('message', function (e) { if (e.source !== window.parent || !e.data || e.data.type !== 'bnl-heat') return; D = e.data; draw(); if (D.goto) { var s = sections().filter(function (x) { return x.k === D.goto; })[0]; if (s) scrollTo(0, rect(s).y - 70); } });
    var hi = function () { window.parent.postMessage({ type: 'bnl-heat-ready' }, '*'); };
    if (document.readyState === 'complete') hi(); else window.addEventListener('load', hi);
    var oh = 0; setInterval(function () { var h = document.body.offsetHeight; if (h !== oh) { oh = h; draw(); } }, 1200); window.addEventListener('resize', draw);
    return;
  }

  /* ════════ 세지 않는 경우 ════════ */
  if (q.has('bnl_notrack')) ls('bnl_notrack', q.get('bnl_notrack') === '0' ? null : '1');
  if (ls('bnl_notrack') || navigator.webdriver && !window.BNL_STATS_TEST || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|kakaotalk-scrap/i.test(navigator.userAgent) && !window.BNL_STATS_TEST) return;
  if (window.parent !== window) return;
  function isAdmin() { var u = window.BNL_AUTH && window.BNL_AUTH.user(); return !!(u && u.level === 'admin'); }

  function rid() { try { return crypto.randomUUID(); } catch (e) { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); } }
  var visitor = ls('bnl_v'); if (!visitor) { visitor = rid(); ls('bnl_v', visitor); }
  var ss = null; try { ss = JSON.parse(ls('bnl_s') || 'null'); } catch (e) {}
  if (!ss || Date.now() - ss.t > 18e5) ss = { id: rid(), t: 0 };
  function touch() { ss.t = Date.now(); ls('bnl_s', JSON.stringify(ss)); } touch();
  var page = ''; try { page = decodeURIComponent(location.pathname.split('/').pop()); } catch (e) {} page = page || 'index.html'; if (!/\.html?$/i.test(page)) page += '.html';
  var priv = page === 'member.html';   // 회원 정보가 보이는 화면은 누른 글자를 남기지 않음
  var ref = ''; try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {} if (ref === location.hostname.replace(/^www\./, '')) ref = '';
  var V = { id: rid(), page: page, title: document.title, visitor: visitor, session: ss.id, device: innerWidth < 768 ? 'mobile' : innerWidth < 1100 && matchMedia('(pointer:coarse)').matches ? 'tablet' : 'pc', vw: innerWidth, ref: ref, us: q.get('utm_source') || '', um: q.get('utm_medium') || '', uc: q.get('utm_campaign') || '', scroll: 0, active: 0, clicks: [], moves: {}, form: {} };
  var secs = [], S = {}, last = Date.now(), lastAct = Date.now(), nMove = 0, dirty = true;

  function find() {
    secs = sections();
    secs.forEach(function (s, i) { if (!S[s.k]) S[s.k] = { k: s.k, l: s.l, o: i, ms: 0, v: 0 }; else { S[s.k].o = i; if (S[s.k].l === '(제목 없는 구역)') S[s.k].l = s.l; } });
  }
  function at(x, y) { for (var i = secs.length - 1; i >= 0; i--) { var r = box(secs[i]); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { s: secs[i], r: r }; } return null; }
  function tick() {
    var now = Date.now(), dt = Math.min(now - last, 1500); last = now;
    if (document.visibilityState !== 'visible' || now - lastAct > 30000) return;
    var vh = innerHeight, dh = Math.max(document.documentElement.scrollHeight, 1);
    V.scroll = Math.max(V.scroll, Math.min(100, Math.round((scrollY + vh) / dh * 100))); V.active += dt; dirty = true;
    secs.forEach(function (s) {
      var r = box(s), h = Math.min(r.bottom, vh) - Math.max(r.top, 0); if (h <= 0) return;
      var o = S[s.k]; o.ms += dt * h / vh; if (h >= vh * .3 || h >= r.height * .5) o.v = 1;
    });
  }
  ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchstart'].forEach(function (n) { addEventListener(n, function () { lastAct = Date.now(); }, { passive: true, capture: true }); });

  var lastLb = 0;   // 라벨을 누르면 브라우저가 입력칸 클릭을 한 번 더 만들어서, 두 번 세지 않도록 함
  var ACT = 'a,button,input,select,textarea,label,summary,[role=button],[onclick]';
  document.addEventListener('click', function (e) {
    if (V.clicks.length >= 100 || !e.target.closest) return;
    if (e.target.matches('input') && Date.now() - lastLb < 80) return;
    if (e.target.closest('label')) lastLb = Date.now();
    var t = e.target.closest(ACT), p = e.detail || e.clientX || e.clientY ? at(e.clientX, e.clientY) : null, type = 'x', l = '';
    if (t) {
      type = t.matches('a') ? 'a' : t.matches('input,select,textarea,label') ? 'i' : 'b';
      l = type === 'i' ? ((t.closest('label') && (t.closest('label').querySelector('span') || {}).textContent) || t.getAttribute('aria-label') || t.name || '입력칸') : (t.innerText || t.getAttribute('aria-label') || '');
    } else { if (getComputedStyle(e.target).cursor === 'pointer') type = 'b'; l = e.target.children.length > 3 ? '' : (e.target.innerText || ''); }
    if (priv && type !== 'i') l = '';
    var menu = e.target.closest('#menu_navi,#nbbioHeaderLocal');
    var c = { s: menu ? 'menu' : p ? p.s.k : '', t: type, l: String(l).replace(/\s+/g, ' ').trim().slice(0, 40) };
    if (p && !menu) { c.x = Math.round((e.clientX - p.r.left) / p.r.width * 1000); c.y = Math.round((e.clientY - p.r.top) / p.r.height * 1000); }
    V.clicks.push(c); dirty = true;
    if (t && t.matches('a[href]')) send();
  }, true);
  var mt = 0;
  addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || Date.now() - mt < 250) return; mt = Date.now();
    var p = at(e.clientX, e.clientY); if (!p) return;
    var k = p.s.k + '|' + Math.min(19, Math.floor((e.clientX - p.r.left) / p.r.width * 20)) + '|' + Math.min(39, Math.floor((e.clientY - p.r.top) / p.r.height * 40));
    if (V.moves[k]) V.moves[k]++; else if (nMove < 400) { V.moves[k] = 1; nMove++; }
  }, { passive: true });

  /* ───────── 신청서 단계 ───────── */
  document.addEventListener('focusin', function (e) { var t = e.target; if (!t.form || !t.name || !t.matches('input,select,textarea') || t.type === 'search') return; if (t.type === 'password') { V.form.start = 1; return; } V.form.start = 1; V.form.last = t.name.slice(0, 40); dirty = true; });
  document.addEventListener('submit', function () { V.form.submit = (V.form.submit || 0) + 1; dirty = true; }, true);
  document.addEventListener('bnl:form', function (e) {
    var d = e.detail || {}; if (d.step === 'error') { V.form.err = V.form.err || []; (d.fields || []).forEach(function (f) { if (V.form.err.indexOf(f) < 0 && V.form.err.length < 15) V.form.err.push(String(f).slice(0, 40)); }); }
    if (d.step === 'done') { V.form.done = 1; if (window.gtag) window.gtag('event', 'generate_lead', { form_name: d.name || page }); } dirty = true; send();
  });

  /* ───────── 보내기 ───────── */
  var cfgP = null;
  function cfg() {
    if (window.BNL_SUPABASE && window.BNL_SUPABASE.url) return Promise.resolve(window.BNL_SUPABASE);
    return cfgP || (cfgP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = './frontend/supabase-config.js'; s.onload = function () { window.BNL_SUPABASE ? ok(window.BNL_SUPABASE) : no(); }; s.onerror = no; document.head.appendChild(s); }));
  }
  function post(c) {
    var body = JSON.stringify({ p: Object.assign({}, V, { sections: Object.keys(S).map(function (k) { var o = S[k]; return { k: o.k, l: o.l, o: o.o, ms: Math.round(o.ms), v: o.v }; }) }) });
    if (body.length > 55000) { V.moves = {}; nMove = 0; return; }
    fetch(c.url + '/rest/v1/rpc/bnl_track', { method: 'POST', keepalive: true, headers: { apikey: c.anonKey, Authorization: 'Bearer ' + c.anonKey, 'Content-Type': 'application/json' }, body: body }).catch(function () {});
  }
  function send() { if (!dirty || isAdmin()) return; dirty = false; touch(); if (window.BNL_SUPABASE && window.BNL_SUPABASE.url) post(window.BNL_SUPABASE); else cfg().then(post, function () {}); }

  /* ───────── 구글 애널리틱스 ───────── */
  function ga(set) {
    var id = String((set && set.ga_id) || '').trim().toUpperCase(); if (!/^G-[A-Z0-9]{4,20}$/.test(id) || window.BNL_STATS.ga || isAdmin()) return;
    window.BNL_STATS.ga = id; window.dataLayer = window.dataLayer || []; window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date()); window.gtag('config', id);
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(s);
  }
  function settings() {
    var site = window.BNL_SITE, pick = function (d) { return d && d.settings && d.settings.analytics; };
    if (site && site.ready) { var c = site.cached && pick(site.cached()); if (c) ga(c); site.ready.then(function (d) { ga(pick(d)); }); return; }
    cfg().then(function (c) { return fetch(c.url + '/rest/v1/site_settings?select=value&key=eq.analytics', { headers: { apikey: c.anonKey, Authorization: 'Bearer ' + c.anonKey } }).then(function (r) { return r.json(); }).then(function (r) { ga(r && r[0] && r[0].value); }); }).catch(function () {});
  }

  function start() {
    find(); tick(); settings(); setInterval(tick, 500); setTimeout(find, 1500); setInterval(find, 5000); setTimeout(send, 1800);
    setInterval(send, 15000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { dirty = true; send(); } else last = Date.now(); });
    addEventListener('pagehide', function () { dirty = true; send(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
