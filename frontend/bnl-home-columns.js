/* ════════════════════════════════════════════════════════════
   bnl-home-columns.js (v17) — 메인 화면의 혁신 칼럼을 칼럼 목록과 연동
   · 기준은 언제나 혁신 칼럼 목록(column.html)입니다.
     그 페이지에서 썸네일·제목·설명을 바꾸면 메인 화면도 저절로 같아집니다.
   · 메인에서 같은 글로 연결된 카드(column-1.html …)를 찾아 이미지와 문구만 바꿉니다. 디자인은 메인의 것을 그대로 씁니다.
   · 목록을 불러오지 못하면 원래 화면을 그대로 둡니다.
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BNL_HOME_COLUMNS) return; window.BNL_HOME_COLUMNS = true;

  var LIST = './column.html', KEY = 'bnl_home_columns_v1', URL_RE = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)"']*))\s*\)/g;

  function file(h) { var f = String(h || '').split(/[?#]/)[0].split('/').pop(); return /^column-\d+(\.html)?$/i.test(f) ? f.replace(/\.html$/i, '').toLowerCase() : ''; }
  /* 배경 값에서 사진 주소만 (자물쇠 같은 그림 아이콘은 제외) */
  function photo(v) {
    var m, out = ''; URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(v || ''))) { var u = (m[1] || m[2] || m[3] || '').trim(); if (u && !/^data:|\.svg($|\?)/i.test(u)) out = u; }
    return out;
  }
  function abs(u, base) { try { return new URL(u, base).href; } catch (e) { return ''; } }

  /* ───────── 칼럼 목록 읽기 ───────── */
  function cssRules(doc) {
    var out = [];
    (function walk(list) {
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (r.selectorText) { var u = photo(r.style.getPropertyValue('--h-bg')) || photo(r.style.backgroundImage) || photo(r.style.background); if (u) out.push([r.selectorText, u]); }
        else if (r.cssRules && (!r.media || matchMedia(r.media.mediaText).matches)) walk(r.cssRules);
      }
    })([].concat.apply([], [].map.call(doc.querySelectorAll('style'), function (s) {
      var h = document.implementation.createHTMLDocument(''), t = h.createElement('style'), c;   // 화면에 영향을 주지 않는 곳에서 해석
      t.textContent = s.textContent; h.head.appendChild(t);
      try { c = t.sheet && t.sheet.cssRules; } catch (e) {}
      if (!c && window.CSSStyleSheet && CSSStyleSheet.prototype.replaceSync) { c = new CSSStyleSheet(); c.replaceSync(s.textContent.replace(/@import[^;]+;/g, '')); c = c.cssRules; }
      return c ? [].slice.call(c) : [];
    })));
    return out;
  }
  function image(card, rules) {
    var u = card.getAttribute('data-thumb') || photo(card.style.getPropertyValue('--h-bg')) || photo(card.style.backgroundImage) || photo(card.style.background);
    if (u) return u;
    var own = '', inner = '';
    rules.forEach(function (r) {
      r[0].split(',').forEach(function (sel) {
        sel = sel.replace(/::?(before|after)\b/g, '').replace(/:(hover|focus|focus-visible|active)\b/g, '').trim(); if (!sel) return;
        try { if (card.matches(sel)) own = r[1]; else if (card.querySelector(sel)) inner = r[1]; } catch (e) {}
      });
    });
    if (own || inner) return own || inner;
    var im = card.querySelector('img:not([src$=".svg"])'); return im ? (im.getAttribute('data-src') || im.getAttribute('src') || '') : '';
  }
  /* 글자와 줄바꿈, 강조만 남김 */
  function rich(el) {
    if (!el) return '';
    return [].map.call(el.childNodes, function (n) {
      if (n.nodeType === 3) return n.nodeValue.replace(/\s+/g, ' ').replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
      if (n.nodeType !== 1) return '';
      if (n.tagName === 'BR') return '<br>';
      var t = { B: 'b', STRONG: 'b', EM: 'em' }[n.tagName]; return t ? '<' + t + '>' + rich(n) + '</' + t + '>' : rich(n);
    }).join('').trim();
  }
  var T = '.h-dummy-title, h3', D = '.h-banner-text, p';
  function parse(html, base) {
    var doc = new DOMParser().parseFromString(html, 'text/html'), rules = cssRules(doc), out = {};
    doc.querySelectorAll('a[href]').forEach(function (a) {
      var k = file(a.getAttribute('href')), t = a.querySelector(T); if (!k || !t || out[k]) return;
      var u = image(a, rules);
      out[k] = { t: rich(t), d: rich(a.querySelector(D)), i: u ? abs(u, base) : '', l: a.getAttribute('aria-label') || '' };
    });
    return out;
  }

  /* ───────── 메인 카드에 적용 ───────── */
  function cards() { return [].filter.call(document.querySelectorAll('a[href]'), function (a) { return file(a.getAttribute('href')) && a.querySelector(T) && !a.closest('#menu_navi, #footer_template, #bnlSeriesList'); }); }
  function setText(el, html) { if (el && html && rich(el) !== html) el.innerHTML = html; }
  function setImage(card, key, url) {
    if (!url || card.getAttribute('data-bnl-img') === url) return;
    var spots = [['', getComputedStyle(card)], ['::before', getComputedStyle(card, '::before')], ['::after', getComputedStyle(card, '::after')]], hit = null;
    spots.forEach(function (s) { if (!hit && photo(s[1].backgroundImage)) hit = s; });
    var child = null;
    if (!hit) [].some.call(card.querySelectorAll('*'), function (n) { return photo(getComputedStyle(n).backgroundImage) && (child = n); });
    var img = !hit && !child && card.querySelector('img:not([src$=".svg"])');
    var now = hit ? photo(hit[1].backgroundImage) : child ? photo(getComputedStyle(child).backgroundImage) : img ? img.src : '';
    if (now && abs(now, location.href) === url) return;
    var pre = new Image();
    pre.onload = function () {                       // 새 사진이 열리는 것을 확인한 뒤에만 바꿈
      var u = 'url("' + url.replace(/"/g, '%22') + '")', swap = function (v) { URL_RE.lastIndex = 0; return v.replace(URL_RE, function (all) { return photo(all) ? u : all; }); };
      card.setAttribute('data-bnl-img', url); card.style.setProperty('--h-bg', u);
      if (hit && hit[0]) {
        card.setAttribute('data-bnl-col', key);
        var id = 'bnlCol-' + key, st = document.getElementById(id) || document.createElement('style'); st.id = id;
        st.textContent = 'a[data-bnl-col="' + key + '"]' + hit[0] + '{background-image:' + swap(hit[1].backgroundImage) + '!important}'; document.head.appendChild(st);
      } else if (hit) card.style.setProperty('background-image', swap(hit[1].backgroundImage), 'important');
      else if (child) child.style.setProperty('background-image', swap(getComputedStyle(child).backgroundImage), 'important');
      else if (img) { img.removeAttribute('srcset'); img.src = url; }
      else if (!photo(getComputedStyle(card, '::before').backgroundImage)) { card.style.backgroundImage = u; card.style.backgroundSize = 'cover'; card.style.backgroundPosition = 'center'; }
    };
    pre.src = url;
  }
  function apply(data) {
    cards().forEach(function (a) {
      var k = file(a.getAttribute('href')), c = data[k]; if (!c) return;
      setText(a.querySelector(T), c.t); setText(a.querySelector(D), c.d); setImage(a, k, c.i);
      if (c.l) a.setAttribute('aria-label', c.l);
    });
  }

  function run() {
    if (!cards().length) return;
    try { var old = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (old) apply(old); } catch (e) {}
    fetch(LIST, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text().then(function (t) { return parse(t, r.url || abs(LIST, location.href)); }); })
      .then(function (d) { if (!Object.keys(d).length) return; try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} apply(d); })
      .catch(function (e) { console.warn('[혁신 칼럼 연동]', e.message); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
