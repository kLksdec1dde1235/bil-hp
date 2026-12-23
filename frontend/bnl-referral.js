/* ════════════════════════════════════════════════════════════
   bnl-referral.js (v17) — 추천 링크 · 추천인 코드
   · 추천 링크로 들어온 방문자의 코드를 30일 동안 기억했다가 신청서에 자동으로 넣습니다.
   · 푸터의 [내 추천 링크 복사], 마이페이지의 추천 링크 상자를 만듭니다.
   · 회원가입, 생각 1% 그룹(전환), 예비 생각 1% 신청서의 '추천인 코드' 칸을 채우고 확인합니다.
   · bnl-auth.js(회원)와 supabase-config.js(연결 정보)를 그대로 씁니다.
   링크 형식:  ?utm_source=referral&utm_medium=member&utm_campaign=…&utm_content=추천인코드
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BNL_REF) return;

  var KEEP_DAYS = 30, KEY = 'bnl_ref', PENDING = 'bnl_ref_send';
  var PAGES = {
    partner: { file: 'think1-partner-recruit.html', label: '생각 1% 파트너 신청', desc: '법률·세무·마케팅 등 전문 파트너사를 추천할 때' },
    think1: { file: 'think1-guide.html', label: '생각 1% 그룹 신청', desc: '함께 혁신할 대표를 추천할 때' },
    pre1: { file: 'pre1-guide.html', label: '예비 생각 1% 신청', desc: '새로운 사업과 창업을 꿈꾸는 분을 추천할 때' },
    join: { file: 'member.html', hash: '#join', label: '일반 회원가입', desc: '연구소를 먼저 둘러보면 좋을 분에게 보낼 때' }
  };
  var KINDS = ['partner', 'think1', 'pre1', 'join'];
  var GUIDE = './referral-guide.html';

  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
    return null;
  }
  function norm(s) { return String(s == null ? '' : s).replace(/\s/g, '').toLowerCase().slice(0, 120); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function isCode(s) { return /^[a-z0-9]{4,20}$/.test(s); }

  /* ───────── 들어온 추천 코드 기억 (가장 마지막에 누른 링크가 우선) ───────── */
  (function capture() {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    if (q.get('utm_source') !== 'referral') return;
    var c = norm(q.get('utm_content')); if (!isCode(c)) return;
    ls(KEY, { code: c, medium: (q.get('utm_medium') || '').slice(0, 100), campaign: (q.get('utm_campaign') || '').slice(0, 100), t: Date.now() });
  })();
  function saved() {
    var r = ls(KEY);
    if (!r || !isCode(r.code || '') || Date.now() - r.t > KEEP_DAYS * 864e5) return null;
    return r;
  }

  /* 직접 적은 코드도 기억 (link 로 들어온 것과 구분) */
  function remember(code) { var c = norm(code), s = saved(); if (isCode(c) && !(s && s.code === c)) ls(KEY, { code: c, medium: 'member', campaign: 'input', typed: true, t: Date.now() }); }

  /* ───────── 회원 모듈 연결 ───────── */
  var authP = null;
  function auth() {
    if (window.BNL_AUTH) return Promise.resolve(window.BNL_AUTH);
    if (authP) return authP;
    authP = new Promise(function (ok, no) {
      var n = 0;
      (function wait() {
        if (window.BNL_AUTH) return ok(window.BNL_AUTH);
        if (n === 40) { var s = document.createElement('script'); s.src = './frontend/bnl-auth.js'; document.head.appendChild(s); }   // 메뉴가 없는 페이지 대비
        if (n++ > 200) { authP = null; return no(new Error('회원 기능을 불러오지 못했습니다.')); }
        setTimeout(wait, 50);
      })();
    });
    return authP;
  }
  function rpc(name, body, needLogin) {
    return auth().then(function (A) {
      return (needLogin ? A.token() : Promise.resolve(null)).then(function (t) {
        if (needLogin && !t) throw new Error('로그인이 필요합니다.');
        return A.call('/rest/v1/rpc/' + name, { token: t || undefined, method: 'POST', body: body || {} });
      });
    });
  }
  function check(code) { return rpc('bnl_check_ref', { p_code: code }); }

  /* ───────── 링크 만들기 ───────── */
  function here() {
    var f = ''; try { f = decodeURIComponent(location.pathname.split('/').pop()); } catch (e) {}
    return f || 'index.html';
  }
  function link(kind, code) {
    var base = location.origin + location.pathname.replace(/[^/]*$/, '');
    var file = PAGES[kind] ? PAGES[kind].file : (here() === 'index.html' ? '' : encodeURIComponent(here()));
    return base + file + '?utm_source=referral&utm_medium=member&utm_campaign=' + kind + '&utm_content=' + encodeURIComponent(code) + ((PAGES[kind] || {}).hash || '');
  }
  function copy(text, input) {
    function old() {
      var t = input || document.createElement('textarea');
      if (!input) { t.value = text; t.style.cssText = 'position:fixed;top:0;left:-9999px;font-size:16px'; document.body.appendChild(t); }
      t.focus(); t.select(); try { t.setSelectionRange(0, text.length); } catch (e) {}
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      if (!input) t.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error('copy'));
    }
    return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(old) : old();
  }

  /* ───────── 스타일 ───────── */
  var FONT = 'font-family:Pretendard,"Noto Sans KR",system-ui,sans-serif;letter-spacing:-.02em;word-break:keep-all;';
  var CSS =
    '#bnlRef{position:fixed;inset:0;z-index:30005;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,18,38,.66)}' +
    '#bnlRef .bx{position:relative;width:100%;max-width:600px;max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px);overflow:auto;padding:44px 40px 36px;background:#fff}' +
    '#bnlRef .xx{position:absolute;right:12px;top:12px;width:44px;height:44px;border:0;background:none;cursor:pointer}#bnlRef .xx::before,#bnlRef .xx::after{content:"";position:absolute;left:13px;top:21px;width:18px;height:1.5px;background:#111;transform:rotate(45deg)}#bnlRef .xx::after{transform:rotate(-45deg)}' +
    '.bnlrf,.bnlrf *{box-sizing:border-box;margin:0;padding:0;' + FONT + '}.bnlrf{color:#111;line-height:1.6;text-align:left}' +
    '.bnlrf h2{font-size:26px;font-weight:700;line-height:1.35}.bnlrf .ds{margin-top:10px;font-size:16px;color:#4a4f57}' +
    '.bnlrf .cd{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:24px;padding:16px 20px;background:#0f2a57;color:#fff}.bnlrf .cd span{font-size:14px;color:#c6d5ee}.bnlrf .cd b{display:block;font-size:24px;font-weight:800;letter-spacing:.06em}' +
    '.bnlrf .it{padding:20px 0;border-bottom:1px solid #e2e5ea}.bnlrf .it strong{display:block;font-size:17px;font-weight:700}.bnlrf .it p{margin-top:2px;font-size:14px;color:#6b717a}' +
    '.bnlrf .ln{display:flex;margin-top:10px}.bnlrf .ln input{flex:1;min-width:0;height:48px;padding:0 14px;border:1px solid #d5dae2;border-right:0;border-radius:0;background:#f6f8fb;font-size:14px;color:#4a4f57}' +
    '.bnlrf button.cp{flex:none;min-width:104px;min-height:48px;padding:0 18px;border:1px solid #114ca5;border-radius:0;background:#114ca5;color:#fff;font-size:15px;font-weight:700;cursor:pointer}.bnlrf button.cp:hover{background:#0c3a80}.bnlrf button.cp.ok{background:#0f2a57;border-color:#0f2a57}' +
    '.bnlrf .cd button.cp{background:#fff;border-color:#fff;color:#0f2a57}' +
    '.bnlrf .ct{margin-top:18px;font-size:14px;color:#4a4f57}.bnlrf .ct b{color:#114ca5}.bnlrf a{color:#114ca5;font-weight:700;text-underline-offset:3px}' +
    '.bnlrf .er{margin-top:20px;padding:14px 16px;border-left:3px solid #b3261e;background:#fdf1f0;color:#b3261e;font-size:15px}' +
    '.bnlrf button:focus-visible,.bnlrf a:focus-visible,.bnlrf input:focus-visible{outline:3px solid rgba(17,76,165,.35);outline-offset:2px}' +
    '@media(max-width:520px){#bnlRef{padding:0;align-items:flex-end}#bnlRef .bx{max-height:94vh;max-height:94dvh;padding:40px 20px 28px}.bnlrf h2{font-size:23px}.bnlrf button.cp{min-width:84px;padding:0 12px}}' +
    /* 푸터 */
    '#footerElite .bnl-reffoot{display:flex;align-items:center;justify-content:space-between;gap:16px 28px;flex-wrap:wrap;padding:1.5rem 0;border-bottom:1px solid rgba(255,255,255,.08);' + FONT + '}' +
    '#footerElite .bnl-reffoot strong{display:block;font-size:1rem;font-weight:700;color:#fff}#footerElite .bnl-reffoot p{margin:.2rem 0 0;font-size:.92rem;line-height:1.6;color:#9aa1aa}' +
    '#footerElite .bnl-reffoot div+div{display:flex;gap:10px;flex-wrap:wrap}' +
    '#footerElite .bnl-reffoot button,#footerElite .bnl-reffoot a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border:1px solid rgba(255,255,255,.35);border-radius:0;background:none;color:#fff;font:inherit;font-size:.95rem;font-weight:700;cursor:pointer;text-decoration:none}' +
    '#footerElite .bnl-reffoot button{background:#fff;border-color:#fff;color:#0f2a57}#footerElite .bnl-reffoot button:hover{background:#c6d5ee}#footerElite .bnl-reffoot a:hover{border-color:#fff}' +
    '@media(max-width:760px){#footerElite .bnl-reffoot{text-align:left}#footerElite .bnl-reffoot div+div{width:100%}#footerElite .bnl-reffoot button,#footerElite .bnl-reffoot a{flex:1 1 140px;padding:0 12px}}' +
    /* 마이페이지 */
    '#mb .bnl-refcard{margin-top:34px;padding-top:28px;border-top:2px solid #111}#mb .bnl-refcard h2{font-size:21px}#mb .bnl-refcard .ln input{border-bottom:1px solid #d5dae2}' +
    /* 전환 신청 창 */
    '.bnl-refin small.st{display:block;margin-top:6px;font-size:13px!important;color:#7d838c}.bnl-refin small.st.ok{color:#114ca5}';
  function style() {
    if (document.getElementById('bnlRefCss')) return;
    var s = document.createElement('style'); s.id = 'bnlRefCss';
    s.textContent = CSS.replace(/\.bnlrf(?= [a-z.])/g, ':is(.bnlrf,#mb .bnlrf)');   // 마이페이지의 여백 초기화(#mb *)보다 우선하도록
    (document.head || document.documentElement).appendChild(s);
  }

  /* ───────── 추천 링크 상자 (공유 창 · 마이페이지 공용) ───────── */
  function item(kind, code, label, desc) {
    return '<div class="it"><strong>' + esc(label) + '</strong><p>' + esc(desc) + '</p><div class="ln"><input readonly aria-label="' + esc(label) + ' 추천 링크" value="' + esc(link(kind, code)) + '"><button type="button" class="cp" data-cp="link">링크 복사</button></div></div>';
  }
  function boxHTML(d, withPage) {
    var f = here(), extra = withPage && !KINDS.some(function (k) { return PAGES[k].file === f; });
    return '<div class="cd"><div><span>내 추천인 코드</span><b>' + esc(d.code) + '</b></div><button type="button" class="cp" data-cp="code" data-v="' + esc(d.code) + '">코드 복사</button></div>' +
      KINDS.map(function (k) { return item(k, d.code, PAGES[k].label, PAGES[k].desc); }).join('') +
      (extra ? item('page', d.code, '지금 보고 있는 페이지', '이 글이나 화면을 그대로 보내면서 추천할 때') : '') +
      '<p class="ct">내 추천으로 들어온 신청: 파트너 <b>' + (+d.partner || 0) + '건</b> · 생각 1% 그룹 <b>' + (+d.think1 || 0) + '건</b> · 예비 생각 1% <b>' + (+d.pre1 || 0) + '건</b> · 회원가입 <b>' + (+d.join || 0) + '명</b> <a href="' + GUIDE + '" style="display:inline-block;margin-left:8px">사용 방법 보기</a></p>';
  }
  function bindCopy(root) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cp]'); if (!b) return;
      var i = b.getAttribute('data-cp') === 'link' ? b.parentNode.querySelector('input') : null, was = b.getAttribute('data-t') || b.textContent;
      b.setAttribute('data-t', was);
      function say(t, ok) { b.textContent = t; b.classList.toggle('ok', ok); clearTimeout(b._t); b._t = setTimeout(function () { b.textContent = was; b.classList.remove('ok'); }, 2200); }
      copy(i ? i.value : b.getAttribute('data-v'), i).then(function () { say('복사했습니다', true); }, function () { if (i) i.select(); say('길게 눌러 복사', false); });
    });
  }
  var mine = null;   // 같은 화면에서 다시 열 때 바로 보여주기 위한 값
  function my(A) {
    var u = A.user(); if (!u) return Promise.reject(new Error('로그인이 필요합니다.'));
    return rpc('bnl_my_ref', {}, true).then(function (d) { mine = { id: u.id, d: d }; return d; });
  }

  var back = null, wantOpen = false;
  function close() { var m = document.getElementById('bnlRef'); if (!m) return; m.remove(); document.removeEventListener('keydown', key, true); if (back && back.isConnected) back.focus({ preventScroll: true }); }
  function key(e) {
    if (e.key === 'Escape') { e.stopPropagation(); return close(); }
    if (e.key !== 'Tab') return;
    var m = document.getElementById('bnlRef'), f = m && m.querySelectorAll('button,input,a[href]'); if (!f || !f.length) return;
    var a = document.activeElement, last = f[f.length - 1];
    if (!m.contains(a)) { e.preventDefault(); f[0].focus(); } else if (e.shiftKey && a === f[0]) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); f[0].focus(); }
  }
  function open() {
    style();
    auth().then(function (A) {
      if (!A.user()) { wantOpen = true; return A.open('login', { why: '추천 링크는 회원마다 다르게 만들어집니다. 로그인하면 바로 복사할 수 있습니다.' }); }
      wantOpen = false; close(); back = document.activeElement;
      var m = document.createElement('div'); m.id = 'bnlRef';
      m.innerHTML = '<div class="bx bnlrf" role="dialog" aria-modal="true" aria-labelledby="bnlRefT"><button type="button" class="xx" aria-label="닫기"></button><h2 id="bnlRefT">내 추천 링크</h2><p class="ds">링크를 복사해 카카오톡이나 문자로 보내세요. 그 링크로 들어와 신청하면 추천인 코드가 자동으로 들어갑니다.</p><div class="ct0"><p class="ds" role="status">불러오는 중입니다</p></div></div>';
      document.body.appendChild(m); bindCopy(m); document.addEventListener('keydown', key, true);
      m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
      m.querySelector('.xx').addEventListener('click', close); m.querySelector('.xx').focus();
      var c = m.querySelector('.ct0'), u = A.user();
      if (mine && mine.id === u.id) c.innerHTML = boxHTML(mine.d, true);
      my(A).then(function (d) { c.innerHTML = boxHTML(d, true); }, function (er) { if (!mine || mine.id !== u.id) c.innerHTML = '<p class="er" role="alert">' + esc(A.koErr(er)) + '</p>'; });
    }).catch(function (e) { alertBar(e.message); });
  }
  function alertBar(t) { if (window.console) console.warn('[추천 링크]', t); }

  /* ───────── 푸터 ───────── */
  function footer() {
    var f = document.getElementById('footerElite'); if (!f || f.querySelector('.bnl-reffoot')) return;
    var g = f.querySelector('.navGrid'); if (!g) return;
    style();
    var d = document.createElement('div'); d.className = 'bnl-reffoot';
    d.innerHTML = '<div><strong>함께하면 좋을 분이 떠오르셨나요?</strong><p>회원이라면 누구나 내 추천 링크로 생각 1% 파트너, 생각 1% 그룹, 예비 생각 1%를 추천할 수 있습니다.</p></div><div><button type="button">내 추천 링크 복사</button><a href="' + GUIDE + '">추천 링크 사용 방법</a></div>';
    g.insertAdjacentElement('afterend', d);
    d.querySelector('button').addEventListener('click', open);
  }

  /* ───────── 마이페이지 ───────── */
  function mypage() {
    var nm = document.querySelector('#mb .nm'); if (!nm) return;
    var box = nm.parentNode; if (box.querySelector('.bnl-refcard')) return;
    var A = window.BNL_AUTH; if (!A || !A.user()) return;
    style();
    var d = document.createElement('div'); d.className = 'bnl-refcard bnlrf'; d.innerHTML = '<h2>내 추천 링크</h2><p class="ds">불러오는 중입니다</p>';
    box.appendChild(d); bindCopy(d);
    my(A).then(function (r) { d.innerHTML = '<h2>내 추천 링크</h2><p class="ds">링크를 복사해 보내면 추천인 코드가 자동으로 들어갑니다.</p>' + boxHTML(r); }, function (er) { d.innerHTML = '<h2>내 추천 링크</h2><p class="er">' + esc(A.koErr(er)) + '</p>'; });
  }

  /* ───────── 추천인 코드 입력칸 공용 동작 ───────── */
  function field(input, state) {
    var s = saved(), seq = 0, tm;
    if (s && !input.value) input.value = s.code;
    function show(t, ok) { state.textContent = t; state.classList.toggle('ok', !!ok); }
    function run() {
      var v = norm(input.value), k = ++seq, viaLink = saved() && saved().code === v && !saved().typed;
      if (!v) return show(input.getAttribute('data-hint') || '추천인이 없으면 비워 두세요.');
      if (v.indexOf('@') > 0) return show('추천인의 아이디로 신청됩니다. 연구소에서 확인합니다.');
      show('확인하고 있습니다');
      check(v).then(function (ok) { if (k !== seq) return; show(ok ? (viaLink ? '추천 링크의 코드가 자동으로 들어갔습니다.' : '확인된 추천인 코드입니다.') : '등록되지 않은 코드입니다. 다시 확인해 주세요. 그대로 두어도 ' + (input.form && input.form.getAttribute('data-f') === 'join' ? '가입' : '신청') + '은 됩니다.', ok); },
        function () { if (k === seq) show('입력한 코드로 신청됩니다.'); });
    }
    input.addEventListener('input', function () { seq++; clearTimeout(tm); tm = setTimeout(run, 450); });
    run();
  }
  function value(input) {
    var v = norm(input && input.value), s = saved();
    return { code: v, source: v ? (s && s.code === v && !s.typed ? 'link' : 'input') : '' };
  }

  /* ───────── 생각 1% 그룹(전환) 신청 창 ───────── */
  function applyForm() {
    document.querySelectorAll('form[data-f="apply"]').forEach(function (f) {
      if (f._ref) return; f._ref = true; style();
      var l = document.createElement('label'); l.className = 'f bnl-refin';
      l.innerHTML = '추천인 코드 (아이디) <small>(선택)</small><input name="ref_code" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false"><small class="st" role="status"></small>';
      var t = f.querySelector('textarea'), a = t && t.closest('label'); if (a) a.insertAdjacentElement('afterend', l); else f.insertBefore(l, f.firstChild);
      field(l.querySelector('input'), l.querySelector('.st'));
    });
  }
  /* ───────── 회원가입 창: 추천 링크의 코드를 채우고 맞는지 확인 (칸은 bnl-auth.js 가 만듦) ───────── */
  function joinForm() {
    document.querySelectorAll('form[data-f="join"]').forEach(function (f) {
      var i = f.querySelector('[name=ref_code]'), st = i && i.parentNode.querySelector('.st'); if (!i || !st || f._ref) return;
      f._ref = true; style(); field(i, st);
    });
  }
  /* 신청 버튼을 누를 때 추천인도 함께 저장. 실패하면 다음 방문 때 다시 보냄 */
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f.matches || !f.matches('form[data-f="apply"]')) return;
    var i = f.querySelector('[name=ref_code]'), r = f.querySelector('[name=reason]'), A = window.BNL_AUTH, u = A && A.user();
    if (!i || !u || !r || r.value.trim().length < 10) return;
    var v = value(i); ls(PENDING, { id: u.id, code: v.code, source: v.source }); flush();
  }, true);
  function flush() {
    var p = ls(PENDING), A = window.BNL_AUTH, u = A && A.user();
    if (!p || !u || u.id !== p.id) return Promise.resolve();
    return rpc('bnl_set_ref', { p_code: p.code, p_source: p.source || 'input', p_final: true }, true)
      .then(function () { var n = ls(PENDING); if (n && n.code === p.code) ls(PENDING, null); }).catch(function (e) { alertBar(e.message); });
  }
  /* 추천 링크로 들어와 가입·로그인한 일반 회원은 미리 기록 (다른 기기에서 신청해도 이어지도록) */
  function claim() {
    var A = window.BNL_AUTH, u = A && A.user(), s = saved(); if (!u || !s || u.level !== 'member' || u.apply === 'pending') return;
    var mark = u.id + ':' + s.code; if (ls('bnl_ref_claim') === mark) return;
    rpc('bnl_set_ref', { p_code: s.code, p_source: s.typed ? 'input' : 'link', p_final: false }, true).then(function () { ls('bnl_ref_claim', mark); }).catch(function (e) { alertBar(e.message); });
  }

  window.BNL_REF = { saved: saved, link: link, open: open, field: field, value: value, remember: remember, utm: function (k) { var s = saved(); return s ? { utm_source: 'referral', utm_medium: s.medium || 'member', utm_campaign: s.campaign || '', utm_content: s.code }[k] || null : null; } };

  /* ───────── 시작 ───────── */
  function scan() { footer(); mypage(); applyForm(); joinForm(); }
  function boot() {
    scan();
    var q = false;
    new MutationObserver(function () { if (q) return; q = true; setTimeout(function () { q = false; scan(); }, 60); }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', function (e) { if (e.target.closest('[data-bnl-ref-open]')) { e.preventDefault(); open(); } });
    auth().then(function (A) {
      flush().then(claim);
      A.on(function () {
        if (!A.user()) { mine = null; return; }
        claim(); mypage();
        if (wantOpen) { wantOpen = false; setTimeout(open, 700); }   // 로그인 창이 닫힌 뒤 이어서 열기
      });
    }).catch(function () {});
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
