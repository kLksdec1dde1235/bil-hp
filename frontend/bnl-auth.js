/* ════════════════════════════════════════════════════════════
   bnl-auth.js (v17) — 사이트 회원: 로그인 · 회원가입(이메일 코드 인증) · 아이디/비밀번호 찾기 · 등급 · 접근 제한
   · 라이브러리 없이 Supabase Auth 를 바로 호출합니다(가볍고 빠름).
   · 연결 정보는 ./frontend/supabase-config.js 를 그대로 씁니다.
   · 메뉴별 권한은 관리자 [회원·접근 권한]에서 바꿉니다(page_access 테이블).
   · 여기서 화면을 막고, 실제 데이터는 DB 권한(RLS)이 한 번 더 막습니다.
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BNL_AUTH) return;

  var LV = { public: 0, member: 1, think1: 2, admin: 3 };
  var LV_NAME = { public: '비회원', member: '일반 회원', think1: '생각 1% 그룹', admin: '관리자' };
  /* 관리자 설정을 받기 전(첫 방문) 기본값 */
  var DEFAULT_RULES = { 'community-company.html': 'member', 'innolab.html': 'member', 'community-solution.html': 'member' };
  /* 글 한 편은 그 글이 속한 목록 메뉴의 권한을 따릅니다 */
  var GROUPS = [[/^column-\d+\.html$/, 'column.html'], [/^special-column\d+\.html$/, 'special-column.html'],
    [/^case-column\d+\.html$/, 'case-column.html'], [/^series-column\d+\.html$/, 'series-column.html'], [/^success-case\d+\.html$/, 'success-case.html'], [/^partner\.html$/, 'community-company.html']];
  var GATE_COPY = {
    'community-company.html': { t: '각 분야의 생각 1%를<br><b>회원에게만 공개</b>합니다', d: ['분야별 업체의 사업·강점·관심 분야', '어떤 사업과 연결되고 싶은지', '지금까지의 포트폴리오'] },
    'innolab.html': { t: '지금 만들어지고 있는 혁신을<br><b>회원에게만 공개</b>합니다', d: ['이업종과 기술이 만난 프로젝트', '프로젝트별 융합 방식과 결과', '현재 진행 단계'] },
    'community-solution.html': { t: '혁신 기업의 해법을<br><b>회원에게만 공개</b>합니다', d: ['기업들의 혁신 사례 분석', '분야별 솔루션과 인사이트', '내 사업에 대입할 수 있는 아이디어'] }
  };
  var S_KEY = 'bnl_session', R_KEY = 'bnl_rules', C_KEY = 'bnl_code';   // C_KEY: 코드 인증을 하다 창이 닫혀도 이어서 하도록 이메일만 기억

  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
    return null;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }

  /* ───────── 연결 ───────── */
  var cfgP = null;
  function cfg() {
    if (window.BNL_SUPABASE && window.BNL_SUPABASE.url) return Promise.resolve(window.BNL_SUPABASE);
    if (cfgP) return cfgP;
    cfgP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = './frontend/supabase-config.js';
      s.onload = function () { window.BNL_SUPABASE ? ok(window.BNL_SUPABASE) : no(new Error('config')); };
      s.onerror = function () { cfgP = null; no(new Error('config')); };
      (document.head || document.documentElement).appendChild(s);
    });
    return cfgP;
  }
  function call(path, o) {
    o = o || {};
    return cfg().then(function (c) {
      var ac = window.AbortController ? new AbortController() : null;
      var tm = setTimeout(function () { if (ac) ac.abort(); }, o.timeout || 20000);
      var h = { apikey: c.anonKey, Authorization: 'Bearer ' + (o.token || c.anonKey) };
      if (o.body) h['Content-Type'] = 'application/json';
      if (o.prefer) h.Prefer = o.prefer;
      return fetch(c.url + path, { method: o.method || (o.body ? 'POST' : 'GET'), headers: h, body: o.body ? JSON.stringify(o.body) : undefined, signal: ac ? ac.signal : undefined })
        .then(function (r) {
          return r.text().then(function (t) {
            clearTimeout(tm);
            var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
            if (!r.ok) { var er = new Error((j && (j.msg || j.message || j.error_description)) || ('오류 ' + r.status)); er.status = r.status; er.code = j && (j.error_code || j.code || j.error); throw er; }
            return j;
          });
        }, function (e) { clearTimeout(tm); e.network = true; throw e; });
    });
  }
  /* 로그인 버튼을 누르기 전에 서버와 미리 연결해 첫 응답을 앞당김 */
  var warmed = false;
  function warm() {
    if (warmed) return; warmed = true;
    cfg().then(function (c) {
      var l = document.createElement('link'); l.rel = 'preconnect'; l.href = c.url; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
      fetch(c.url + '/auth/v1/health', { headers: { apikey: c.anonKey } }).catch(function () {});
    }).catch(function () { warmed = false; });
  }
  function koErr(e) {
    var m = (e && (e.code + ' ' + e.message)) || '';
    if (e && (e.network || e.name === 'AbortError')) return '서버와 연결되지 않았습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.';
    if (/invalid_credentials|invalid login/i.test(m)) return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (/email_not_confirmed/i.test(m)) return '이메일 인증이 아직 끝나지 않았습니다. 메일로 받은 코드를 입력해 주세요.';
    if (/otp_expired|token has expired|invalid.*(otp|token)/i.test(m)) return '코드가 맞지 않거나 시간이 지났습니다. 가장 최근 메일의 코드를 확인해 주세요.';
    if (/error sending|smtp/i.test(m)) return '인증 메일을 보내지 못했습니다. 잠시 뒤 다시 시도하거나 연구소로 문의해 주세요.';
    if (/already|user_already_exists/i.test(m)) return '이미 가입된 이메일입니다. 로그인해 주세요.';
    if (/weak_password|at least/i.test(m)) return '비밀번호를 더 길게(8자 이상) 만들어 주세요.';
    if (/same_password/i.test(m)) return '기존과 다른 비밀번호를 입력해 주세요.';
    if (/rate_limit|429/i.test(m) || (e && e.status === 429)) return '요청이 많습니다. 1분 뒤 다시 시도해 주세요.';
    if (/email_address_invalid|validate email/i.test(m)) return '이메일 주소를 다시 확인해 주세요.';
    if (/banned/i.test(m)) return '이용이 정지된 계정입니다. 연구소로 문의해 주세요.';
    if (/[가-힣]/.test(e && e.message)) return e.message;
    return '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  }

  /* ───────── 세션 ───────── */
  var S = ls(S_KEY), subs = [];
  function emit() { subs.forEach(function (f) { try { f(); } catch (e) { console.warn(e); } }); }
  function saveFrom(j) {
    var u = j.user || {}, md = u.user_metadata || {}, am = u.app_metadata || {};
    var old = S && S.user && S.user.id === u.id ? S.user : {};
    S = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000,
      user: { id: u.id, email: u.email, name: old.name || md.name || (u.email || '').split('@')[0], level: LV[am.bnl_level] ? am.bnl_level : (old.level || 'member'), status: old.status || 'active', apply: old.apply || '' } };
    ls(S_KEY, S);
  }
  function clear() { S = null; ls(S_KEY, null); try { localStorage.removeItem('bnl_me'); } catch (e) {} emit(); }
  var rP = null;
  function token() {
    if (!S) return Promise.resolve(null);
    if (S.exp - Date.now() > 60000) return Promise.resolve(S.at);
    if (rP) return rP;
    function doIt() {
      var fresh = ls(S_KEY);                                   // 다른 탭이 이미 갱신했는지
      if (!fresh) { S = null; emit(); return null; }
      if (fresh.exp - Date.now() > 60000) { S = fresh; return S.at; }
      return call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: fresh.rt } })
        .then(function (j) { saveFrom(j); return S.at; })
        .catch(function (e) { if (!e.network && e.status >= 400 && e.status < 500 && e.status !== 429) clear(); return null; });
    }
    rP = (navigator.locks ? navigator.locks.request('bnl_refresh', doIt) : Promise.resolve().then(doIt));
    rP.then(function () { rP = null; }, function () { rP = null; });
    return rP;
  }
  function level() { return !S ? 0 : S.user.status === 'blocked' ? 0 : (LV[S.user.level] || 1); }

  /* ───────── 권한 ───────── */
  function curPage() {
    var p = ''; try { p = decodeURIComponent(location.pathname.split('/').pop()); } catch (e) {}
    if (!p) return 'index.html';
    return /\.html?$/i.test(p) ? p : p + '.html';
  }
  function ruleKey(p) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0].test(p)) return GROUPS[i][1]; return p; }
  function fileOf(href) { return String(href || '').split(/[?#]/)[0].replace(/^\.?\//, ''); }
  var rules = ls(R_KEY);
  function ruleOf(p) { var k = ruleKey(p), v = rules && rules[k]; return v || DEFAULT_RULES[k] || 'public'; }
  function can(p) { return level() >= (LV[ruleOf(p)] || 0); }

  function syncRules() {
    return call('/rest/v1/page_access?select=page,min_level').then(function (rows) {
      if (!Array.isArray(rows) || !rows.length) return;
      var o = {}; rows.forEach(function (r) { o[r.page] = r.min_level; });
      if (JSON.stringify(o) !== JSON.stringify(rules)) { rules = o; ls(R_KEY, o); emit(); }
    }).catch(function () {});
  }
  function syncMe(force) {
    if (!S) return Promise.resolve(null);
    var last = +(ls('bnl_me') || 0);
    if (!force && Date.now() - last < 60000) return Promise.resolve(S.user);
    var uid = S.user.id;
    return token().then(function (t) {
      if (!t) return null;
      return call('/rest/v1/members?select=id,email,name,phone,company,field,biz_type,level,status,apply_status,created_at&id=eq.' + uid, { token: t }).then(function (r) {
        var m = r && r[0]; if (!m || !S || S.user.id !== uid) return null;
        ls('bnl_me', Date.now());
        var b = JSON.stringify(S.user);
        S.user = { id: m.id, email: m.email, name: m.name || S.user.name, level: m.level, status: m.status, apply: m.apply_status };
        if (JSON.stringify(S.user) !== b) { ls(S_KEY, S); emit(); }
        return m;
      });
    }).catch(function () { return null; });
  }

  /* ───────── 스타일 ───────── */
  var CSS = '' +
  '.bnlx,.bnlx *{box-sizing:border-box}.bnlx{--p:#114ca5;--ink:#111;--sub:#4a4f57;--mute:#7d838c;--line:#dfe2e7;font-family:Pretendard,"Noto Sans KR",system-ui,sans-serif;color:var(--ink);word-break:keep-all;line-height:1.6;text-align:left;font-weight:400;font-kerning:normal}.bnlx,.bnlx *{letter-spacing:-.02em!important;word-spacing:0!important;text-transform:none;font-style:normal}' +
  '.bnlx h2,.bnlx h3,.bnlx p,.bnlx ul,.bnlx form,.bnlx fieldset{margin:0;padding:0;border:0}.bnlx ul{list-style:none}' +
  '.bnlx button,.bnlx input,.bnlx textarea,.bnlx select{font-family:inherit;font-weight:400;line-height:1.6;color:inherit}' +
  '.bnlx .bt{display:flex;align-items:center;justify-content:center;width:100%;min-height:54px;padding:0 22px;border:1px solid var(--p);background:var(--p);color:#fff;font-size:16px;font-weight:700;text-decoration:none;cursor:pointer;border-radius:2px;transition:background .2s}' +
  '.bnlx .bt:hover{background:#0c3a80}.bnlx .bt.ln{background:#fff;color:var(--ink);border-color:#c4c9d1}.bnlx .bt.ln:hover{border-color:var(--ink)}.bnlx .bt[disabled]{opacity:.55;cursor:default}' +
  '.bnlx a:focus-visible,.bnlx button:focus-visible,.bnlx input:focus-visible{outline:3px solid rgba(17,76,165,.35);outline-offset:2px}' +
  /* 모달 */
  '#bnlModal{position:fixed;inset:0;z-index:30000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,18,38,.66)}' +
  '#bnlModal .bx{position:relative;width:100%;max-width:480px;max-height:calc(100vh - 48px);max-height:calc(100dvh - 48px);overflow:auto;background:#fff}#bnlModal .bx:has(.split){max-width:920px}' +
  '#bnlModal .xx{position:absolute;z-index:2;right:16px;top:16px;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer}#bnlModal .xx::before,#bnlModal .xx::after{content:"";position:absolute;left:13px;top:21px;width:18px;height:1.5px;background:#111;transform:rotate(45deg)}#bnlModal .xx::after{transform:rotate(-45deg)}' +
  /* 좌측 브랜드 영역 + 우측 폼 */
  '.bnlx .fm{padding:56px 48px 48px}.bnlx.split,.bnlx .split{display:grid;grid-template-columns:372px 1fr;min-height:560px;background:linear-gradient(90deg,#0f2a57 372px,#fff 372px)}' +
  '.bnlx .sd{position:sticky;top:0;align-self:start;height:100%;max-height:calc(100vh - 48px);min-height:560px;display:flex;flex-direction:column;justify-content:space-between;gap:40px;padding:56px 40px 48px;background:#0f2a57;color:#fff}.bnlx .sd img{display:block;width:150px;height:auto}' +
  '.bnlx .sd strong{display:block;font-size:30px;font-weight:700;line-height:1.4}.bnlx .sd p{margin-top:20px!important;font-size:15px;line-height:1.75;color:#b9cbea}.bnlx .sd strong::before{content:"";display:block;width:32px;height:2px;margin-bottom:28px;background:#fff}' +
  '@media(max-width:820px){.bnlx.split,.bnlx .split{grid-template-columns:1fr;min-height:0;background:#fff}.bnlx .sd{position:static;height:auto;min-height:0;padding:26px 24px}.bnlx .sd div,.bnlx .sd strong::before{display:none}.bnlx .sd img{width:124px}.bnlx .fm{padding:40px 24px 36px}#bnlModal .bx:has(.split) .xx::before,#bnlModal .bx:has(.split) .xx::after{background:#fff}#bnlModal .bx:has(.split){max-width:480px}#bnlModal .xx{top:12px;right:10px}}' +
  '@media(max-width:480px){#bnlModal{padding:0;align-items:flex-end}#bnlModal .bx{max-height:94vh;max-height:94dvh}}' +
  /* 폼 */
  '.bnlx .fh{font-size:32px;font-weight:700;line-height:1.35}.bnlx .fp{margin-top:12px!important;font-size:16px;color:var(--sub);overflow-wrap:anywhere}.bnlx .fp b{font-weight:700;color:var(--ink)}' +
  '.bnlx form{margin-top:40px;display:flex;flex-direction:column;gap:28px;position:relative}' +
  '.bnlx label.f{display:block;font-size:14px;font-weight:600;line-height:20px;color:var(--ink)}.bnlx label.f small{font-size:14px;font-weight:400;color:var(--mute)}' +
  '.bnlx label.f input,.bnlx label.f textarea,.bnlx label.f select{display:block;width:100%;height:48px;margin:0;padding:0;border:0;border-bottom:1px solid #b9bec7;border-radius:0;background:none;font-size:17px;font-weight:500;color:var(--ink);box-shadow:none;-webkit-appearance:none;appearance:none;transition:border-color .2s}' +
  '.bnlx label.f textarea{height:132px;margin-top:10px;padding:14px 16px;border:1px solid #b9bec7;font-size:16px;font-weight:400;line-height:1.7;resize:vertical}.bnlx ::placeholder{color:#9aa1aa;opacity:1}' +
  '.bnlx label.f select{padding-right:24px;background:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'8\' fill=\'none\' stroke=\'%23111\' stroke-width=\'1.5\'%3E%3Cpath d=\'M1 1l5 5 5-5\'/%3E%3C/svg%3E") no-repeat right 2px center}' +
  '.bnlx label.f input:focus,.bnlx label.f select:focus{outline:0;border-bottom-color:var(--p);box-shadow:0 1px 0 var(--p)}.bnlx label.f textarea:focus{outline:0;border-color:var(--p);box-shadow:inset 0 0 0 1px var(--p)}.bnlx input:-webkit-autofill{-webkit-box-shadow:0 0 0 60px #fff inset!important;-webkit-text-fill-color:#111}' +
  '.bnlx .pw{position:relative;display:block}.bnlx .pw input{padding-right:52px!important}.bnlx .pw button{position:absolute;right:0;top:4px;height:40px;padding:0 0 0 12px;border:0;background:none;font-size:14px;color:var(--mute);cursor:pointer}' +
  '.bnlx .r2{display:grid;grid-template-columns:1fr 1fr;gap:28px 24px}@media(max-width:480px){.bnlx .r2{grid-template-columns:1fr}}' +
  '.bnlx .agree{display:flex;flex-direction:column;border-top:2px solid var(--ink)}.bnlx .ck{display:flex;gap:12px;align-items:center;min-height:40px;font-size:15px;color:var(--sub);cursor:pointer}.bnlx .ck:first-child{min-height:52px;margin-bottom:6px;border-bottom:1px solid var(--line);color:var(--ink)}.bnlx .ck b{font-weight:700}.bnlx .ck a{color:var(--ink);text-decoration:underline;text-underline-offset:3px}' +
  '.bnlx .ck input{flex:0 0 20px;width:20px;height:20px;margin:0;border:1px solid #b9bec7;border-radius:0;background:#fff;-webkit-appearance:none;appearance:none;cursor:pointer}.bnlx .ck input:checked{border-color:var(--p);background:var(--p) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'9\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'2\'%3E%3Cpath d=\'M1 4l3.5 3.5L11 1\'/%3E%3C/svg%3E") no-repeat center}' +
  '.bnlx .msg{display:none;padding:14px 16px;border-left:3px solid #b3261e;background:#fdf1f0;font-size:15px;font-weight:500;color:#b3261e}.bnlx .msg.on{display:block}.bnlx .msg.ok{border-color:var(--p);background:#eef3fb;color:#0f2a57}' +
  '.bnlx form .bt{min-height:58px;margin-top:4px;font-size:17px;border-radius:0}.bnlx .bt{border-radius:0}' +
  '.bnlx .sw{margin-top:24px!important;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;font-size:15px;line-height:24px;color:var(--mute)}.bnlx .sw>*+*{margin-left:17px!important;padding-left:17px!important;position:relative}.bnlx .sw>*+*::before{content:"";position:absolute;left:0;top:6px;width:1px;height:12px;background:#c9cdd4}' +
  '.bnlx .sw>*{padding:0;margin:0;border:0;background:none;font-size:15px;line-height:24px;font-weight:400;color:var(--sub);text-decoration:none;cursor:pointer}.bnlx .sw>:hover{color:var(--p)}.bnlx .sw>span{cursor:default;color:var(--mute)}.bnlx .sw [data-k]{font-weight:700;color:var(--ink)}' +
  '.bnlx .tx{padding:4px 0;border:0;background:none;font-size:15px;font-weight:600;color:var(--p);text-decoration:underline;text-underline-offset:4px;cursor:pointer}' +
  /* 코드 입력 · 찾기 탭 · 로그아웃 확인 */
  '.bnlx .cdin input{height:64px!important;font-size:30px!important;font-weight:700!important;letter-spacing:.28em!important;font-variant-numeric:tabular-nums}.bnlx .cdin input::placeholder{letter-spacing:.28em!important;color:#d5dae2}.bnlx .st{display:block;margin-top:8px;font-size:14px;font-weight:400;line-height:1.55;color:var(--mute)}.bnlx .st.ok{color:var(--p)}' +
  '.bnlx .tabs{display:grid;grid-template-columns:1fr 1fr;margin-top:28px;border-bottom:1px solid var(--line)}.bnlx .tabs button{min-height:48px;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;font-size:16px;font-weight:600;color:var(--mute);cursor:pointer}.bnlx .tabs [aria-selected=true]{border-color:var(--ink);color:var(--ink)}.bnlx .tabs+form,.bnlx .tabs+.fp+form{margin-top:32px}.bnlx .tabs+.fp{margin-top:24px!important}' +
  '.bnlx .ids{border-top:2px solid var(--ink)}.bnlx .ids li{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 0;border-bottom:1px solid var(--line);font-size:18px;font-weight:700}.bnlx .ids small{font-size:14px;font-weight:400;color:var(--mute);line-height:28px}' +
  '#bnlModal .bx:has(.ask){max-width:400px}.bnlx .ask{padding:44px 32px 32px;text-align:center}.bnlx .ask .fh{font-size:23px}.bnlx .ask .fp{font-size:15px}.bnlx .ask>div{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:28px}' +
  /* 진행 화면 */
  '#bnlBusy{position:fixed;inset:0;z-index:30010;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(255,255,255,.96)}' +
  '#bnlBusy .in{width:100%;max-width:380px;text-align:center}#bnlBusy .st{font-size:28px;font-weight:700}#bnlBusy .ds{margin-top:8px!important;font-size:15px;color:var(--sub);min-height:3.2em}' +
  '#bnlBusy .br{height:3px;margin:28px 0 20px;background:#e6e8ec;overflow:hidden}#bnlBusy .br i{display:block;height:100%;width:8%;background:var(--p);transition:width .5s ease-out}' +
  '#bnlBusy .br i.mv{background:linear-gradient(90deg,#114ca5 0%,#114ca5 35%,#6f9be0 50%,#114ca5 65%);background-size:200% 100%;animation:bnlmv 1.1s linear infinite}@keyframes bnlmv{from{background-position:200% 0}to{background-position:0 0}}' +
  '.bnlLoad{display:flex;align-items:center;justify-content:center;gap:12px;padding:70px 20px;font:600 16px Pretendard,"Noto Sans KR",sans-serif;color:#4a4f57}.bnlLoad::before{content:"";width:22px;height:22px;border:3px solid #d5dae2;border-top-color:#114ca5;border-radius:50%;animation:bnlsp .8s linear infinite}@keyframes bnlsp{to{transform:rotate(360deg)}}' +
  /* 잠금 화면 */
  'html.bnl-locked body>*:not(#menu_navi):not(#footer_template):not(#bnlGate):not(#bnlModal):not(#bnlBusy){display:none!important}' +
  '#bnlGate{position:relative;background:#f5f7fa;overflow:hidden;display:flex;align-items:center;min-height:100vh;min-height:100svh;padding:120px 20px 72px}' +
  '#bnlGate .gh{position:absolute;inset:0;display:grid;grid-template-columns:repeat(4,1fr);gap:22px;max-width:1280px;margin:0 auto;padding:60px 20px;filter:blur(7px);opacity:.75}#bnlGate .gh i{display:block;height:300px;background:linear-gradient(#cdd8ea 62%,#fff 62%);border:1px solid #dfe5ee}#bnlGate .gh i:nth-child(3n){background:linear-gradient(#b9c9e3 62%,#fff 62%)}' +
  '@media(max-width:760px){#bnlGate .gh{grid-template-columns:1fr 1fr}}' +
  '#bnlGate .gc{position:relative;width:100%;max-width:900px;margin:0 auto;background:#fff;border:1px solid var(--line);display:grid;grid-template-columns:1.15fr 1fr;overflow:hidden;box-shadow:0 24px 60px -24px rgba(17,40,80,.3)}' +
  '#bnlGate .gl{padding:clamp(30px,5vw,54px)}#bnlGate .gl h2{font-size:clamp(25px,3vw,34px);font-weight:700;line-height:1.4}#bnlGate .gl h2 b{color:var(--p);font-weight:700}' +
  '#bnlGate .gl ul{margin-top:24px;border-top:1px solid var(--line)}#bnlGate .gl li{padding:13px 0;border-bottom:1px solid var(--line);font-size:16px;color:var(--sub)}' +
  '#bnlGate .gr{padding:clamp(28px,4vw,44px);background:#0f2a57;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:12px}#bnlGate .gr strong{font-size:20px;font-weight:700;line-height:1.45}#bnlGate .gr p{font-size:15px;color:#c9d6ec;margin-bottom:10px}' +
  '#bnlGate .gr .bt{background:#fff;color:#0f2a57;border-color:#fff}#bnlGate .gr .bt:hover{background:#e6edf8}#bnlGate .gr .bt.ln{background:none;color:#fff;border-color:rgba(255,255,255,.45)}#bnlGate .gr .bt.ln:hover{border-color:#fff}' +
  '#bnlGate .gn{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:space-between;padding:18px clamp(30px,5vw,54px);background:#eef3fb;font-size:14px;color:var(--sub)}#bnlGate .gn a{color:var(--p);font-weight:700}' +
  '@media(max-width:760px){#bnlGate .gc{grid-template-columns:1fr}}' +
  /* 헤더 */
  '#nbbioHeaderLocal .bnl-slot{display:flex;align-items:center;gap:8px;white-space:nowrap;font-size:15px;font-weight:600}#nbbioHeaderLocal .bnl-slot *{letter-spacing:-.02em!important}#nbbioHeaderLocal .bnl-slot button,#nbbioHeaderLocal .bnl-slot a{display:inline-flex;align-items:center;min-height:36px;padding:0 10px;border:0;background:none;font:inherit;color:#0b1220;text-decoration:none;cursor:pointer}' +
  '#nbbioHeaderLocal .bnl-slot .hi{border:1px solid #0b1220;border-radius:10px;padding:0 14px}#nbbioHeaderLocal .bnl-slot em{font-style:normal;font-size:12px;font-weight:700;margin-left:7px;padding:2px 8px;border-radius:20px;background:#e7eefa;color:#114ca5}' +
  '#nbbioHeaderLocal.at-top .bar:not(:hover) .bnl-slot button,#nbbioHeaderLocal.at-top .bar:not(:hover) .bnl-slot a{color:#fff}#nbbioHeaderLocal.at-top .bar:not(:hover) .bnl-slot .hi{border-color:rgba(255,255,255,.6)}#nbbioHeaderLocal.at-top.hovering .bar .bnl-slot button,#nbbioHeaderLocal.at-top.hovering .bar .bnl-slot a{color:#0b1220!important}#nbbioHeaderLocal.at-top.hovering .bar .bnl-slot .hi{border-color:#0b1220!important}' +
  '@media(max-width:640px){#nbbioHeaderLocal .bar .bnl-slot{font-size:14px}#nbbioHeaderLocal .bar .bnl-slot .op{display:none}#nbbioHeaderLocal .bar .bnl-slot em{display:none}#nbbioHeaderLocal .bar .bnl-slot a.me{max-width:110px;overflow:hidden}}' +
  'html.bnl-dark #nbbioHeaderLocal.at-top:not(.hovering) .bar:not(:hover){background:#0f2a57}' +
  '#nbbioHeaderLocal .drawer .bnl-slot{padding:10px 0 16px;border-bottom:1px solid #e8ecef;flex-wrap:wrap}' +
  '#nbbioHeaderLocal .bnl-soon{color:#9aa1aa!important;cursor:not-allowed!important;pointer-events:none}#nbbioHeaderLocal a.bnl-lk::after{content:attr(data-lk);margin-left:7px;padding:1px 7px;border-radius:20px;background:#eef1f5;color:#5b6472;font-size:11px;font-weight:700;vertical-align:middle;letter-spacing:0}';
  function style() {
    if (document.getElementById('bnlAuthCss')) return;
    if (!document.querySelector('link[href*="pretendard"]')) { var pf = document.createElement('link'); pf.rel = 'stylesheet'; pf.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css'; document.head && document.head.appendChild(pf); }
    var s = document.createElement('style'); s.id = 'bnlAuthCss'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  /* ───────── 진행 표시: 누르는 즉시 전체 화면으로 알림 ───────── */
  function busy(title, steps) {
    style();
    var el = document.getElementById('bnlBusy'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'bnlBusy'; el.className = 'bnlx'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'assertive');
    el.innerHTML = '<div class="in"><p class="st"></p><div class="br"><i class="mv"></i></div><p class="ds"></p></div>';
    document.body.appendChild(el);
    var st = el.querySelector('.st'), ds = el.querySelector('.ds'), bar = el.querySelector('i'), ts = [];
    function set(t, d, w) { if (t) st.textContent = t; if (d != null) ds.textContent = d; if (w) bar.style.width = w + '%'; }
    set(title, '잠시만 기다려 주세요.', 8);
    ts.push(setTimeout(function () { set(null, null, 45); }, 60));
    (steps || [[1500, '회원 정보를 확인하고 있습니다.', 65], [4000, '정상적으로 진행 중입니다. 이 화면을 그대로 두세요.', 80], [9000, '평소보다 조금 걸리고 있습니다. 뒤로 가기를 누르지 말고 기다려 주세요.', 90]])
      .forEach(function (x) { ts.push(setTimeout(function () { set(null, x[1], x[2]); }, x[0])); });
    function stop() { ts.forEach(clearTimeout); }
    return {
      done: function (t, d) { stop(); bar.classList.remove('mv'); set(t, d || '', 100); },
      close: function () { stop(); el.remove(); }
    };
  }

  /* ───────── 폼 ───────── */
  function F(label, attr, small) { return '<label class="f">' + label + (small ? ' <small>' + small + '</small>' : '') + '<input ' + attr + '></label>'; }
  function PW(label, name, ac, small) { return '<label class="f">' + label + (small ? ' <small>' + small + '</small>' : '') + '<span class="pw"><input type="password" name="' + name + '" autocomplete="' + ac + '" required minlength="8"><button type="button" data-eye>보기</button></span></label>'; }
  function tabs(on) { return '<div class="tabs" role="tablist">' + [['findid', '아이디 찾기'], ['find', '비밀번호 찾기']].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === on) + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>'; }
  /* 코드를 기다리는 중인 이메일 (1시간) */
  function pend(kind) { var c = ls(C_KEY); return c && c.email && Date.now() - c.t < 36e5 && (!kind || c.kind === kind) ? c : null; }
  var VIEWS = {
    login: function (o) {
      return '<h2 class="fh" id="bnlT">로그인</h2><p class="fp">' + (o.why || '이메일과 비밀번호를 입력해 주세요.') + '</p><form data-f="login" novalidate>' +
        F('이메일', 'type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="off" required') + PW('비밀번호', 'password', 'current-password').replace(' minlength="8"', '') +
        '<p class="msg" role="alert"></p><button class="bt">로그인</button></form><div class="sw"><button type="button" data-v="join" data-k>회원가입</button><button type="button" data-v="findid">아이디 찾기</button><button type="button" data-v="find">비밀번호 찾기</button></div>';
    },
    join: function () {
      return '<h2 class="fh" id="bnlT">회원가입</h2><p class="fp">이메일로 받은 코드를 확인하면 가입이 끝나고, 바로 혁신 광장을 볼 수 있습니다.</p><form data-f="join" novalidate>' +
        F('이메일', 'type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="off" required') + PW('비밀번호', 'password', 'new-password', '8자 이상') +
        F('이름', 'name="name" autocomplete="name" maxlength="50" required') + F('휴대폰', 'type="tel" name="phone" autocomplete="tel" inputmode="tel" maxlength="20"', '(선택) 아이디를 찾을 때 필요합니다') +
        '<div class="r2"><label class="f">구분<select name="biz_type"><option value="biz">기존 사업자</option><option value="pre">예비 창업자</option><option value="etc">기타</option></select></label>' + F('업종·분야', 'name="field" maxlength="80"', '(선택)') + '</div>' +
        '<label class="f bnl-refin">추천인 코드 <small>(선택)</small><input name="ref_code" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false"><small class="st" role="status">추천인이 없으면 비워 두세요.</small></label>' +
        '<div class="agree"><label class="ck"><input type="checkbox" data-all><b>모두 동의합니다</b></label><label class="ck"><input type="checkbox" name="age" data-req>(필수) 만 14세 이상입니다</label><label class="ck"><input type="checkbox" name="terms" data-req><span>(필수) <a href="./terms.html" target="_blank">이용약관</a>에 동의합니다</span></label><label class="ck"><input type="checkbox" name="privacy" data-req><span>(필수) <a href="./privacy.html" target="_blank">개인정보 수집·이용</a>에 동의합니다</span></label><label class="ck"><input type="checkbox" name="marketing">(선택) 모임·행사 소식을 받겠습니다</label></div>' +
        '<p class="msg" role="alert"></p><button class="bt">인증 코드 받기</button></form><div class="sw"><span>이미 회원이신가요?</span><button type="button" data-v="login" data-k>로그인</button>' + (pend('signup') ? '<button type="button" data-v="code">받은 코드 입력</button>' : '') + '</div>';
    },
    /* 이메일로 받은 코드 입력 (회원가입 · 비밀번호 찾기 공용) */
    code: function (o) {
      var c = o.code || pend() || {}, join = c.kind !== 'recovery';
      return '<h2 class="fh" id="bnlT">인증 코드 입력</h2><p class="fp"><b>' + esc(c.email) + '</b>' + (join ? ' 주소로 코드를 보냈습니다.' : ' 주소가 가입된 이메일이면 코드가 도착합니다.') + ' 메일이 안 보이면 스팸함도 확인해 주세요.</p><form data-f="code" novalidate>' +
        '<label class="f cdin">코드<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="12" placeholder="000000" required></label>' +
        '<p class="msg" role="alert"></p><button class="bt">' + (join ? '확인하고 가입 마치기' : '확인') + '</button></form><div class="sw"><button type="button" data-resend>코드 다시 받기</button><button type="button" data-v="' + (join ? 'join' : 'find') + '">이메일 바꾸기</button></div>';
    },
    findid: function () {
      return '<h2 class="fh" id="bnlT">아이디·비밀번호 찾기</h2>' + tabs('findid') + '<p class="fp">아이디는 가입한 이메일입니다. 가입할 때 적은 이름과 휴대폰 번호로 찾습니다.</p><form data-f="findid" novalidate>' + F('이름', 'name="name" autocomplete="name" maxlength="50" required') + F('휴대폰', 'type="tel" name="phone" autocomplete="tel" inputmode="tel" maxlength="20" required') +
        '<p class="msg" role="alert"></p><button class="bt">아이디 찾기</button></form><div class="sw"><button type="button" data-v="login">로그인으로 돌아가기</button></div>';
    },
    ids: function (o) {
      var L = o.ids || [];
      return '<h2 class="fh" id="bnlT">' + (L.length ? '가입한 아이디입니다' : '일치하는 회원이 없습니다') + '</h2><p class="fp">' + (L.length ? '개인정보를 지키기 위해 일부를 가렸습니다.' : '이름과 번호를 다시 확인해 주세요. 가입할 때 휴대폰을 적지 않았다면 이 방법으로는 찾을 수 없습니다.') + '</p><form>' + (L.length ? '<ul class="ids">' + L.map(function (x) { return '<li>' + esc(x.id) + '<small>' + esc(x.at) + ' 가입</small></li>'; }).join('') + '</ul>' : '') +
        '<button type="button" class="bt" data-v="' + (L.length ? 'login' : 'findid') + '">' + (L.length ? '로그인하기' : '다시 찾기') + '</button></form><div class="sw"><button type="button" data-v="find">비밀번호 찾기</button>' + (L.length ? '' : '<button type="button" data-v="join">회원가입</button>') + '</div>';
    },
    find: function () {
      return '<h2 class="fh" id="bnlT">아이디·비밀번호 찾기</h2>' + tabs('find') + '<p class="fp">가입한 이메일로 인증 코드를 보내 드립니다. 코드를 확인하면 새 비밀번호를 만들 수 있습니다.</p><form data-f="find" novalidate>' + F('이메일', 'type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="off" required') +
        '<p class="msg" role="alert"></p><button class="bt">인증 코드 받기</button></form><div class="sw"><button type="button" data-v="login">로그인으로 돌아가기</button></div>';
    },
    logout: function () { return '<div class="ask"><h2 class="fh" id="bnlT">로그아웃 하시겠습니까?</h2><p class="fp">다시 이용하려면 이메일과 비밀번호가 필요합니다.</p><div><button type="button" class="bt ln" data-x>취소</button><button type="button" class="bt" data-out>로그아웃</button></div></div>'; },
    reset: function () { return '<h2 class="fh" id="bnlT">새 비밀번호</h2><p class="fp">앞으로 사용할 비밀번호를 입력해 주세요.</p><form data-f="reset" novalidate>' + PW('새 비밀번호', 'password', 'new-password', '8자 이상') + '<p class="msg" role="alert"></p><button class="bt">비밀번호 바꾸기</button></form>'; },
    upgrade: function (o) {
      var ap = S && S.user.apply === 'pending';
      return '<h2 class="fh" id="bnlT">생각 1% 그룹으로<br>전환하면 이용할 수 있습니다</h2><p class="fp">' + (o.why || '이 기능은 생각 1% 그룹 전용입니다.') + ' 지금 등급은 <b>' + LV_NAME[S ? S.user.level : 'public'] + '</b>입니다.</p>' +
        (ap ? '<form><p class="msg ok on">전환 신청을 확인하고 있습니다. 검토 후 안내해 드립니다.</p></form>' :
        '<form data-f="apply" novalidate><label class="f">어떤 사업을 하고, 무엇을 바꾸고 싶으신가요?<textarea name="reason" maxlength="2000" required placeholder="하고 있는 사업(또는 준비 중인 사업), 해결하고 싶은 문제, 함께하고 싶은 분야를 적어 주세요."></textarea></label><p class="msg" role="alert"></p><button class="bt">전환 신청하기</button></form>') +
        '<div class="sw"><a href="./think1-guide.html">생각 1% 그룹 기준 보기</a></div>';
    },
    connect: function (o) {
      return '<h2 class="fh" id="bnlT">' + esc(o.name) + '<br>연결 문의</h2><p class="fp">연구소가 내용을 확인하고 두 사업을 연결해 드립니다.</p><form data-f="connect" novalidate><label class="f">함께하고 싶은 일<textarea name="message" maxlength="3000" required placeholder="내 사업 소개와, 이 업체와 함께 만들고 싶은 것을 적어 주세요."></textarea></label><p class="msg" role="alert"></p><button class="bt">문의 보내기</button></form>';
    }
  };

  var SIDE = { login: ['다시 만나<br>반갑습니다', '생각 1%가 만나<br>더 큰 사업을 만드는 곳,<br>비즈니스혁신연구소입니다.'], join: ['다르게 생각하는<br>1%를 기다립니다', '서로 다른 업종이 만나<br>새로운 사업을 만듭니다.<br>그 시작을 함께해 주세요.'] };
  SIDE.find = SIDE.findid = SIDE.ids = SIDE.reset = SIDE.login; SIDE.code = SIDE.join;
  function frame(v, o) {
    var s = SIDE[v];
    return (s ? '<aside class="sd"><img src="./img/logo-w.png" alt="비즈니스혁신연구소" onerror="this.remove()"><div><strong>' + s[0] + '</strong><p>' + s[1] + '</p></div></aside>' : '') + (v === 'logout' ? VIEWS[v](o) : '<div class="fm">' + VIEWS[v](o) + '</div>');
  }
  function go(next) {
    var n = next || new URLSearchParams(location.search).get('next') || '';
    return /^[a-z0-9_-]+\.html(#[^\s]*)?$/i.test(n) ? './' + n : '';   // 우리 사이트 안의 페이지로만 이동
  }
  function bind(box, view, o) {
    o = o || {};
    function draw(v) {
      if (v === 'code' && !o.code && !pend()) v = 'join';
      view = v; box.innerHTML = frame(v, o); box.classList.toggle('split', !!SIDE[v]); warm();
      if (box._bnl) { if (o.modal) { var bx = box.closest('.bx'); if (bx) bx.scrollTop = 0; } else { var y = box.getBoundingClientRect().top; if (y < 60 || y > innerHeight * .6) window.scrollTo(0, Math.max(0, y + pageYOffset - 100)); } }   // 화면이 바뀌면 제목부터 보이게
      var f = box.querySelector('input:not([type=checkbox]),textarea'); if (f && (o.modal || matchMedia('(hover:hover)').matches)) setTimeout(function () { f.focus({ preventScroll: true }); }, 30);
    }
    draw(view);
    if (box._bnl) return; box._bnl = true;
    var again = 0, tick;
    /* 코드 다시 받기: 메일 서버 제한에 맞춰 60초에 한 번 */
    function wait() {
      again = Date.now() + 60000; clearInterval(tick);
      tick = setInterval(function () { var b = box.querySelector('[data-resend]'), n = Math.ceil((again - Date.now()) / 1000); if (!box.isConnected || n <= 0) clearInterval(tick); if (b) { b.disabled = n > 0; b.textContent = n > 0 ? n + '초 뒤 다시 받기' : '코드 다시 받기'; } }, 500);
    }
    function msg(t, ok) { var m = box.querySelector('.msg'); if (m) { m.textContent = t; m.className = 'msg on' + (ok ? ' ok' : ''); } }
    box.addEventListener('click', function (e) {
      var v = e.target.closest('[data-v]'); if (v) { var keep = box.querySelector('[name=email]'); keep = keep && keep.value; o.code = null; draw(v.getAttribute('data-v')); var em = box.querySelector('[name=email]'); if (em && keep) em.value = keep; return; }
      if (e.target.closest('[data-x]')) return closeModal();
      if (e.target.closest('[data-out]')) { closeModal(); return doLogout(); }
      var rs = e.target.closest('[data-resend]');
      if (rs) {
        var c = o.code || pend(); if (!c || rs.disabled) return;
        rs.disabled = true;
        (c.kind === 'recovery' ? call('/auth/v1/recover', { body: { email: c.email } }) : call('/auth/v1/resend', { body: { type: 'signup', email: c.email } })).then(function () { msg('코드를 다시 보냈습니다. 가장 최근 메일의 코드를 입력해 주세요.', true); wait(); }, function (er) { msg(koErr(er)); if (er.status === 429) wait(); else rs.disabled = false; });
        return;
      }
      var eye = e.target.closest('[data-eye]'); if (eye) { var i = eye.parentNode.querySelector('input'); var sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; eye.textContent = sh ? '숨김' : '보기'; }
    });
    box.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-all')) box.querySelectorAll('.agree input').forEach(function (c) { c.checked = e.target.checked; });
    });
    box.addEventListener('submit', function (e) {
      var fm = e.target.closest('form[data-f]'); if (!fm) return;
      e.preventDefault();
      if (fm._busy) return;
      var kind = fm.getAttribute('data-f'), d = {}; new FormData(fm).forEach(function (v, k) { d[k] = String(v).trim(); });
      if (fm.password) d.password = fm.password.value;
      if (fm.email && !/^\S+@\S+\.\S+$/.test(d.email)) return msg('이메일 주소를 확인해 주세요.'), fm.email.focus();
      if (kind === 'login' && !d.password) return msg('비밀번호를 입력해 주세요.'), fm.password.focus();
      if ((kind === 'join' || kind === 'reset') && d.password.length < 8) return msg('비밀번호는 8자 이상이어야 합니다.'), fm.password.focus();
      if ((kind === 'join' || kind === 'findid') && !d.name) return msg('이름을 입력해 주세요.'), fm.name.focus();
      if (kind === 'join' && fm.querySelector('[data-req]:not(:checked)')) return msg('필수 항목에 모두 동의해 주세요.');
      if (kind === 'findid' && d.phone.replace(/\D/g, '').length < 9) return msg('휴대폰 번호를 확인해 주세요.'), fm.phone.focus();
      if (kind === 'code') { d.code = d.code.replace(/\D/g, ''); if (d.code.length < 6) return msg('메일로 받은 숫자 코드를 모두 입력해 주세요.'), fm.elements.code.focus(); }
      if (kind === 'apply' && d.reason.length < 10) return msg('조금 더 자세히 적어 주세요. (10자 이상)');
      if (kind === 'connect' && d.message.length < 5) return msg('문의 내용을 적어 주세요.');
      fm._busy = true; var btn = fm.querySelector('.bt'); btn.disabled = true;
      if (document.activeElement) document.activeElement.blur();
      var b = busy({ login: '로그인 중입니다', join: '인증 코드를 보내고 있습니다', code: '코드를 확인하고 있습니다', findid: '아이디를 찾고 있습니다', find: '인증 코드를 보내고 있습니다', reset: '비밀번호를 바꾸고 있습니다', apply: '신청서를 보내고 있습니다', connect: '문의를 보내고 있습니다' }[kind]);
      ACT[kind](d, o).then(function (r) {
        fm._busy = false; btn.disabled = false;
        if (r && r.view) { b.close(); if (r.code) { o.code = r.code; ls(C_KEY, { email: r.code.email, kind: r.code.kind, t: Date.now() }); } if (r.ids) o.ids = r.ids; draw(r.view); if (r.view === 'code' && r.sent !== false) wait(); return; }
        if (r && r.msg) { b.close(); fm.querySelectorAll('label,.agree,.bt').forEach(function (x) { x.style.display = 'none'; }); return msg(r.msg, true); }
        /* 로그인·가입 완료 */
        var n = o.modal ? '' : go(o.next) || './index.html';
        b.done(kind === 'reset' ? '비밀번호를 바꿨습니다' : S.user.name + '님, 환영합니다', n ? '페이지를 여는 중입니다.' : '');
        if (n) { location.replace(n); return; }
        emit();
        setTimeout(function () { b.close(); closeModal(); }, 450);
      }).catch(function (er) {
        fm._busy = false; btn.disabled = false; b.close();
        if (kind === 'login' && /email_not_confirmed|not confirmed/i.test(er.code + ' ' + er.message)) {   // 가입하다 만 회원: 코드를 새로 보내고 이어서 진행
          o.code = { email: d.email, kind: 'signup' }; ls(C_KEY, { email: d.email, kind: 'signup', t: Date.now() }); draw('code');
          return call('/auth/v1/resend', { body: { type: 'signup', email: d.email } }).then(function () { msg('이메일 인증이 남아 있어 코드를 새로 보냈습니다.', true); wait(); }, function (e2) { msg(koErr(e2)); wait(); });
        }
        msg(koErr(er));
      });
    });
  }
  function memberUrl() { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'member.html'; }
  var ACT = {
    login: function (d) { return call('/auth/v1/token?grant_type=password', { body: { email: d.email, password: d.password } }).then(function (j) { saveFrom(j); ls('bnl_me', null); }); },
    join: function (d) {
      var R = window.BNL_REF, sv = R && R.saved && R.saved(), ref = String(d.ref_code || '').replace(/\s/g, '').toLowerCase();
      if (ref && R && R.remember) R.remember(ref);   // 나중에 다른 신청서를 쓸 때도 같은 추천인이 이어지도록
      var data = { name: d.name, phone: d.phone || '', field: d.field || '', biz_type: d.biz_type || 'etc', marketing_ok: d.marketing ? 'true' : '', ref_code: ref, ref_source: ref ? (sv && sv.code === ref && !sv.typed ? 'link' : 'input') : '' };
      return call('/auth/v1/signup?redirect_to=' + encodeURIComponent(memberUrl()), { body: { email: d.email, password: d.password, data: data } }).then(function (j) {
        if (j && j.access_token) { saveFrom(j); return; }   // 이메일 인증을 꺼 둔 경우
        var u = j && (j.user || j);
        if (u && Array.isArray(u.identities) && !u.identities.length) { var e = new Error('already'); e.code = 'user_already_exists'; throw e; }
        return { view: 'code', code: { email: d.email, kind: 'signup', password: d.password, data: data, old: !!(u && u.created_at && Date.now() - Date.parse(u.created_at) > 60000) } };
      });
    },
    code: function (d, o) {
      var c = o.code || pend(); if (!c) return Promise.reject(new Error('처음부터 다시 진행해 주세요.'));
      return call('/auth/v1/verify', { body: { type: c.kind, email: c.email, token: d.code } }).then(function (j) {
        if (!j || !j.access_token) throw new Error('otp_expired');
        ls(C_KEY, null); o.code = null; saveFrom(j); ls('bnl_me', null);
        if (c.kind === 'recovery') return { view: 'reset' };
        if (!c.old || !c.password) return;
        /* 예전에 인증하지 않고 멈춘 이메일로 다시 가입: 이번에 적은 비밀번호와 정보로 맞춤 */
        return call('/auth/v1/user', { method: 'PUT', token: S.at, body: { password: c.password, data: c.data } }).catch(function () {}).then(function () {
          return call('/rest/v1/members?id=eq.' + S.user.id, { method: 'PATCH', token: S.at, prefer: 'return=minimal', body: { name: c.data.name, phone: c.data.phone, field: c.data.field } }).catch(function () {});
        }).then(function () { S.user.name = c.data.name; ls(S_KEY, S); });
      });
    },
    findid: function (d) { return call('/rest/v1/rpc/bnl_find_id', { body: { p_name: d.name, p_phone: d.phone } }).then(function (r) { return { view: 'ids', ids: Array.isArray(r) ? r : [] }; }); },
    find: function (d) { return call('/auth/v1/recover?redirect_to=' + encodeURIComponent(memberUrl()), { body: { email: d.email } }).then(function () { return { view: 'code', code: { email: d.email, kind: 'recovery' } }; }); },
    reset: function (d) { return token().then(function (t) { if (!t) throw new Error('시간이 지났습니다. 비밀번호 찾기를 다시 해 주세요.'); return call('/auth/v1/user', { method: 'PUT', token: t, body: { password: d.password } }); }).then(function () {}); },
    apply: function (d) { return token().then(function (t) { return call('/rest/v1/rpc/bnl_apply_think1', { token: t, body: { reason: d.reason } }); }).then(function () { if (S) { S.user.apply = 'pending'; ls(S_KEY, S); emit(); } return { msg: '전환 신청이 접수되었습니다. 검토 후 안내해 드립니다.' }; }); },
    connect: function (d, o) { return token().then(function (t) { return call('/rest/v1/connect_requests', { token: t, prefer: 'return=minimal', body: { company_id: String(o.id || ''), company_name: o.name, message: d.message } }); }).then(function () { return { msg: '문의를 보냈습니다. 연구소에서 확인 후 연락드리겠습니다.' }; }); }
  };

  /* ───────── 모달 ───────── */
  var lastFocus = null;
  function closeModal() { var m = document.getElementById('bnlModal'); if (m) { m.remove(); document.removeEventListener('keydown', onKey, true); if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); } }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); closeModal(); return; }
    if (e.key !== 'Tab') return;
    var m = document.getElementById('bnlModal'); if (!m) return;
    var f = m.querySelectorAll('a[href],button:not([disabled]),input,select,textarea'); if (!f.length) return;
    var a = document.activeElement;
    if (!m.contains(a)) { e.preventDefault(); f[0].focus(); }
    else if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
  function open(view, o) {
    style(); closeModal(); lastFocus = document.activeElement;
    o = Object.assign({ modal: true }, o || {});
    var m = document.createElement('div'); m.id = 'bnlModal'; m.className = 'bnlx';
    m.innerHTML = '<div class="bx" role="dialog" aria-modal="true" aria-labelledby="bnlT"><button class="xx" type="button" aria-label="닫기"></button><div class="bd"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('mousedown', function (e) { if (e.target === m) closeModal(); });
    m.querySelector('.xx').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey, true);
    bind(m.querySelector('.bd'), view, o);
  }
  function logout() { if (S) open('logout'); }   // 한 번 더 확인하고 나감
  function doLogout() {
    var t = S && S.at; clear(); ls('bnl_me', null);
    if (t) call('/auth/v1/logout?scope=local', { method: 'POST', token: t }).catch(function () {});
    if (curPage() === 'member.html') location.replace('./index.html');
  }

  /* ───────── 페이지 잠금 ───────── */
  var waiters = [], locked = false, gateSig = '';
  function whenAllowed() { return can(curPage()) ? Promise.resolve() : new Promise(function (r) { waiters.push(r); }); }
  function gate() {
    var p = curPage(), ok = can(p);
    if (ok) {
      if (locked) { locked = false; gateSig = ''; document.documentElement.classList.remove('bnl-locked', 'bnl-dark'); var g = document.getElementById('bnlGate'); if (g) g.remove(); window.dispatchEvent(new Event('resize')); }
      waiters.splice(0).forEach(function (f) { f(); });
      return;
    }
    style(); locked = true; document.documentElement.classList.add('bnl-locked');
    if (!document.body) return;
    document.documentElement.classList.add('bnl-dark');   // 상단 이미지까지 가리므로 메뉴 배경을 어둡게
    var need = ruleOf(p), c = GATE_COPY[ruleKey(p)] || { t: '이 글은<br><b>' + (need === 'member' ? '회원에게만' : LV_NAME[need] + '에게만') + ' 공개</b>합니다', d: ['혁신 칼럼과 실제 기업 사례', '혁신 광장의 프로젝트와 인사이트', '분야별 생각 1% 업체 정보'] };
    var sig = p + need + level() + (S ? S.user.apply + S.user.status : ''); if (sig === gateSig && document.getElementById('bnlGate')) return; gateSig = sig;
    var r;
    if (!S) r = '<strong>' + (need === 'member' ? '회원가입하면<br>바로 열립니다' : '먼저 회원가입이<br>필요합니다') + '</strong><p>' + (need === 'member' ? '가입비 없이 1분이면 됩니다.' : '이 메뉴는 ' + LV_NAME[need] + ' 전용입니다. 가입 후 전환을 신청할 수 있습니다.') + '</p><button class="bt" type="button" data-o="join">회원가입하고 보기</button><button class="bt ln" type="button" data-o="login">로그인</button>';
    else if (S.user.status === 'blocked') r = '<strong>이용이 정지된 계정입니다</strong><p>자세한 내용은 연구소로 문의해 주세요.</p><button class="bt ln" type="button" data-o="logout">로그아웃</button>';
    else if (need === 'think1') r = '<strong>생각 1% 그룹<br>전용 메뉴입니다</strong><p>' + (S.user.apply === 'pending' ? '전환 신청을 확인하고 있습니다.' : '일반 회원은 전환 신청 후 이용할 수 있습니다.') + '</p><button class="bt" type="button" data-o="upgrade">' + (S.user.apply === 'pending' ? '신청 상태 보기' : '전환 신청하기') + '</button><a class="bt ln" href="./think1-guide.html">기준 보기</a>';
    else r = '<strong>관리자 전용 메뉴입니다</strong><p>현재 등급으로는 볼 수 없습니다.</p><a class="bt ln" href="./index.html">처음으로</a>';
    var g = document.getElementById('bnlGate') || document.createElement('section');
    g.id = 'bnlGate'; g.className = 'bnlx'; g.setAttribute('aria-label', '회원 전용 안내');
    g.innerHTML = '<div class="gh" aria-hidden="true">' + new Array(9).join('<i></i>') + '</div><div class="gc"><div class="gl"><h2>' + c.t + '</h2><ul>' + c.d.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div><div class="gr">' + r + '</div>' +
      '<div class="gn"><span><b>업체와 연결 문의</b>는 일반 회원에서 <b>생각 1% 그룹</b>으로 전환되어야 이용할 수 있습니다.</span><a href="./think1-guide.html">생각 1% 그룹 기준 보기</a></div></div>';
    if (!g.parentNode) {
      var f = document.getElementById('footer_template'); if (f && f.parentNode === document.body) document.body.insertBefore(g, f); else document.body.appendChild(g);
      g.addEventListener('click', function (e) { var b = e.target.closest('[data-o]'); if (!b) return; var v = b.getAttribute('data-o'); v === 'logout' ? logout() : open(v); });
      g.addEventListener('pointerover', warm, { once: true }); setTimeout(warm, 600);
    }
  }

  /* ───────── 헤더 표시 ───────── */
  function header() {
    style();
    document.querySelectorAll('[data-bnl-auth]').forEach(function (el) {
      var sig = S ? S.user.name + S.user.level : '-'; if (el._sig === sig) return; el._sig = sig;
      el.className = 'bnl-slot';
      el.innerHTML = S ? '<a class="me" href="./member.html#me">' + esc(S.user.name) + '님<em>' + LV_NAME[S.user.level] + '</em></a><button type="button" class="op" data-ba="logout">로그아웃</button>'
        : '<button type="button" data-ba="login">로그인</button><button type="button" class="hi op" data-ba="join">회원가입</button>';
      if (!el._b) { el._b = true; el.addEventListener('click', function (e) { var b = e.target.closest('[data-ba]'); if (!b) return; var v = b.getAttribute('data-ba'); if (v === 'logout') return logout(); if (curPage() === 'member.html') location.hash = v; else open(v); }); el.addEventListener('pointerover', warm, { once: true }); }
    });
    document.querySelectorAll('#nbbioHeaderLocal a[href]').forEach(function (a) {
      var h = fileOf(a.getAttribute('href')); if (!/\.html$/.test(h) || a.closest('.cf-list')) return;
      var no = !can(h);
      a.classList.toggle('bnl-lk', no); if (no) a.setAttribute('data-lk', { member: '회원', think1: '생각 1%', admin: '관리자' }[ruleOf(h)] || '회원');
    });
  }

  /* ───────── 공개 API ───────── */
  window.BNL_AUTH = {
    user: function () { return S ? Object.assign({}, S.user) : null; }, level: level, levelName: function (k) { return LV_NAME[k]; },
    token: token, can: can, whenAllowed: whenAllowed, open: open, logout: logout, header: header, sync: syncMe, call: call, koErr: koErr, busy: busy,
    on: function (f) { subs.push(f); },
    mount: function (el, view, o) { style(); el.classList.add('bnlx'); bind(el, view, o); var n = go(o && o.next); if (n) { var l = document.createElement('link'); l.rel = 'prefetch'; l.href = n; document.head.appendChild(l); } },
    adopt: function (at, rt, exp) { return call('/auth/v1/user', { token: at }).then(function (u) { saveFrom({ access_token: at, refresh_token: rt, expires_in: exp, user: u }); emit(); }); },
    clear: clear,
    /* 업체 '연결 문의하기' */
    connect: function (c) {
      if (!S) return open('login', { why: '연결 문의는 생각 1% 그룹 전용입니다. 먼저 로그인해 주세요.' });
      if (level() >= 2) return open('connect', c);
      open('upgrade', { why: '업체와 연결 문의하기는 생각 1% 그룹부터 이용할 수 있습니다.' });
    },
    /* 데이터를 불러오는 동안 보여줄 안내 */
    loading: function (el) {
      style(); if (!el) return function () {};
      var d = document.createElement('div'); d.className = 'bnlLoad'; d.setAttribute('role', 'status'); d.textContent = '불러오는 중입니다'; el.insertBefore(d, el.firstChild);
      return function () { d.remove(); };
    }
  };

  /* ───────── 시작 ───────── */
  /* 메일 링크가 다른 페이지로 열려도 회원 페이지에서 마무리 */
  if (curPage() !== 'member.html' && /^#(access_token=|error=|error_code=)/.test(location.hash) && /access_token=|error_description=/.test(location.hash)) { location.replace('./member.html' + location.hash); return; }
  subs.push(gate, header);
  if (!can(curPage())) { style(); document.documentElement.classList.add('bnl-locked'); locked = true; }   // 본문이 그려지기 전에 먼저 잠금
  function boot() { gate(); header(); syncRules(); syncMe(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('storage', function (e) { if (e.key === S_KEY) { S = ls(S_KEY); emit(); } });
})();
