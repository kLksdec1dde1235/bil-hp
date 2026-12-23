/* ════════════════════════════════════════════════════════════
   bnl-pre1.js — 예비 생각 1% : 프로필 작성·수정, 목록, 협업 제안
   · 안내(pre1-guide.html)와 그룹(pre1-group.html) 두 페이지가 함께 씁니다.
   · 로그인은 frontend/bnl-auth.js, 저장 규칙과 공개 범위는 DB(supabase-schema-v16-pre1.sql)가 정합니다.
   · 연락처와 이메일은 어디에도 표시하지 않습니다. 제안은 연구소를 거쳐 전달됩니다.
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BNL_PRE1) return;
  var FIELDS = ['IT·AI', '콘텐츠·영상', '디자인', '마케팅', '식품·외식', '뷰티·헬스', '의료·바이오', '교육', '유통·커머스', '제조', '금융', '건설·부동산', '농업', '관광·문화', '사회·환경', '기타'];
  var STAGES = ['창업을 꿈꾸는 중', '아이디어를 정리하는 중', '작게 시험해 보는 중', '곧 시작할 예정'];
  var WAYS = ['아이디어 회의', '프로젝트 참여', '시장·고객 조사', '콘텐츠 제작', '기술 개발', '현장 경험', '공동 창업'];
  var DRAFT = 'bnl_pre1_draft', PAGE = 60;
  var A = null, me = null, meKnown = false, rows = [], more = false, F = { q: '', field: '', stage: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function $(s, r) { return (r || document).querySelector(s); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
  function auth() { return new Promise(function (ok) { (function w(n) { if (window.BNL_AUTH) return ok(window.BNL_AUTH); if (n > 200) return ok(null); setTimeout(function () { w(n + 1); }, 50); })(0); }); }
  function rpc(name, body) { return A.token().then(function (t) { if (!t) throw new Error('다시 로그인해 주세요.'); return A.call('/rest/v1/rpc/' + name, { token: t, method: 'POST', body: body || {}, timeout: 30000 }); }); }
  function koErr(e) { return A ? A.koErr(e) : '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; }

  /* ───────── 스타일 (.p1x 안에서만) ───────── */
  var CSS = '.p1x,.p1x *{box-sizing:border-box}.p1x{--p:#114ca5;--navy:#0f2a57;--ink:#111;--sub:#4a4f57;--mute:#6b727c;--line:#dfe2e7;--soft:#f4f6fa;font-family:Pretendard,"Noto Sans KR",sans-serif;color:var(--ink);word-break:keep-all;overflow-wrap:anywhere;letter-spacing:-.02em;line-height:1.65;text-align:left}' +
    '.p1x h2,.p1x h3,.p1x h4,.p1x p,.p1x ul,.p1x dl,.p1x dd,.p1x fieldset,.p1x legend{margin:0;padding:0;border:0}.p1x ul{list-style:none}' +
    '.p1x button,.p1x input,.p1x textarea,.p1x select{font-family:inherit;letter-spacing:inherit;color:inherit;border-radius:0}' +
    '.p1x .b{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 26px;border:1px solid var(--navy);background:var(--navy);color:#fff;font-size:16px;font-weight:700;line-height:1.3;text-decoration:none;cursor:pointer;transition:background .2s}.p1x .b:hover{background:var(--p)}.p1x .b.ln{background:#fff;color:var(--ink);border-color:#c4c9d1}.p1x .b.ln:hover{border-color:var(--ink)}.p1x .b[disabled]{opacity:.55;cursor:default}' +
    '.p1x .tg{display:flex;flex-wrap:wrap;gap:6px}.p1x .tg li{padding:4px 10px;background:var(--soft);font-size:14px;font-weight:600;color:#33415c}' +
    '.p1x a:focus-visible,.p1x button:focus-visible,.p1x input:focus-visible,.p1x textarea:focus-visible,.p1x label:focus-within>span.o{outline:3px solid rgba(17,76,165,.4);outline-offset:2px}' +
    '.p1x .ph{display:grid;place-items:center;overflow:hidden;background:#e4eaf5;color:var(--navy);font-weight:800}.p1x .ph img{display:block;width:100%;height:100%;object-fit:cover}' +
    'dialog.p1x{width:min(860px,calc(100vw - 32px));max-width:none;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);padding:0;border:0;background:#fff;overflow:auto;overscroll-behavior:contain}dialog.p1x::backdrop{background:rgba(8,18,38,.66)}' +
    '.p1x .hd{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 14px 14px clamp(20px,4vw,40px);background:#fff;border-bottom:1px solid var(--line)}.p1x .hd b{font-size:18px}.p1x .x{flex:none;width:44px;height:44px;border:0;background:none;font-size:28px;line-height:1;cursor:pointer}' +
    '.p1x .bd{padding:clamp(24px,4vw,40px)}.p1x .lead{font-size:16px;color:var(--sub)}' +
    '.p1x fieldset{padding:30px 0;border-bottom:1px solid var(--line)}.p1x legend{float:left;width:100%;margin-bottom:18px;font-size:19px;font-weight:700}.p1x legend+*{clear:both}' +
    '.p1x .f{display:block;margin-top:18px;font-size:15px;font-weight:700}.p1x .f:first-of-type{margin-top:0}.p1x .f small,.p1x .cap small{margin-left:4px;font-size:14px;font-weight:400;color:var(--mute)}.p1x .f i,.p1x .cap i{font-style:normal;color:#c02626;margin-left:2px}.p1x .cap{margin:22px 0 10px;font-size:15px;font-weight:700}' +
    '.p1x .f input,.p1x .f textarea{display:block;width:100%;margin-top:8px;padding:13px 14px;border:1px solid #c9ced6;background:#fff;font-size:16px;font-weight:400;line-height:1.6}.p1x .f textarea{min-height:118px;resize:vertical}.p1x .f input:focus,.p1x .f textarea:focus{border-color:var(--p);outline:0;box-shadow:0 0 0 3px rgba(17,76,165,.15)}' +
    '.p1x .r2{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.p1x .r2 .f{margin-top:0}' +
    '.p1x .op{display:flex;flex-wrap:wrap;gap:8px}.p1x .op label{position:relative;cursor:pointer}.p1x .op input{position:absolute;opacity:0;inset:0}.p1x .op span.o{display:inline-flex;align-items:center;min-height:44px;padding:0 15px;border:1px solid #c9ced6;font-size:15px;font-weight:600;color:var(--sub)}.p1x .op input:checked+span.o{border-color:var(--navy);background:var(--navy);color:#fff}' +
    '.p1x .pic{display:flex;align-items:center;gap:20px;margin-bottom:24px}.p1x .pic .ph{flex:none;width:112px;height:112px;font-size:38px}.p1x .pic p{margin-top:8px;font-size:14px;color:var(--mute)}.p1x .pic label.b{position:relative;min-height:44px;padding:0 18px;font-size:15px}.p1x .pic input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}.p1x .lk{border:0;background:none;padding:8px;font-size:14px;text-decoration:underline;cursor:pointer;color:var(--sub)}' +
    '.p1x .ck{display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-size:15.5px;cursor:pointer}.p1x .ck input{flex:none;width:20px;height:20px;margin:3px 0 0;accent-color:var(--navy)}' +
    '.p1x .ms{display:none;margin-top:18px;padding:14px 16px;background:#fdeeee;color:#a41c1c;font-size:15px;font-weight:600}.p1x .ms.on{display:block}.p1x .ms.ok{background:#eaf1fb;color:var(--navy)}.p1x .ft{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}' +
    '.p1x .dt{display:grid;grid-template-columns:180px 1fr;gap:clamp(20px,4vw,36px);align-items:center;padding-bottom:30px;border-bottom:2px solid var(--ink)}.p1x .dt .ph{width:180px;height:180px;font-size:60px}.p1x .dt h2{font-size:clamp(24px,3.4vw,32px);font-weight:800;line-height:1.35;letter-spacing:-.04em}.p1x .dt .s{font-size:15px;font-weight:600;color:var(--p)}.p1x .dt p{margin-top:8px;font-size:17px;color:var(--sub)}.p1x .dt .tg{margin-top:14px}' +
    '.p1x .sc{display:grid;grid-template-columns:180px 1fr;gap:8px clamp(20px,4vw,36px);padding:24px 0;border-bottom:1px solid var(--line)}.p1x .sc h3{font-size:16px;font-weight:700}.p1x .sc p{font-size:16.5px;line-height:1.75;color:#2b2f36}.p1x .sc a{color:var(--p)}' +
    '@media(max-width:640px){.p1x .r2{grid-template-columns:1fr}.p1x .r2 .f+.f{margin-top:18px}.p1x .dt,.p1x .sc{grid-template-columns:1fr}.p1x .dt .ph{width:128px;height:128px;font-size:44px}.p1x .ft .b{flex:1 1 100%}.p1x .pic{align-items:flex-start}.p1x .pic .ph{width:88px;height:88px}}';
  (function () { var s = document.createElement('style'); s.id = 'bnlPre1Css'; s.textContent = CSS; document.head.appendChild(s); })();

  function pic(p, cls) { var n = esc(String(p.name || '?').trim().charAt(0) || '?'); return '<div class="ph ' + (cls || '') + '">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="' + esc(p.name) + ' 프로필 사진">' : '<span aria-hidden="true">' + n + '</span>') + '</div>'; }
  function tags(a) { return a && a.length ? '<ul class="tg">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }

  /* ───────── 창 ───────── */
  function dialog(title, body) {
    var d = document.createElement('dialog'); d.className = 'p1x'; d.setAttribute('aria-label', title);
    d.innerHTML = '<div class="hd"><b>' + esc(title) + '</b><button type="button" class="x" aria-label="닫기">×</button></div><div class="bd">' + body + '</div>';
    document.body.appendChild(d); d.showModal(); d.scrollTop = 0;
    var ov = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    d.addEventListener('close', function () { document.documentElement.style.overflow = ov; d.remove(); });
    $('.x', d).addEventListener('click', function () { d.close(); });
    var down = null; d.addEventListener('mousedown', function (e) { down = e.target; }); d.addEventListener('click', function (e) { if (e.target === d && down === d && !d._form) d.close(); });
    return d;
  }

  /* 사진: 정사각형으로 잘라 작게 줄임 */
  function shrink(file) {
    return new Promise(function (ok, no) {
      if (!/^image\//.test(file.type)) return no(new Error('사진 파일을 골라 주세요.'));
      var u = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error('이 사진은 열 수 없습니다. JPG나 PNG 사진을 골라 주세요.')); };
      im.onload = function () {
        var s = Math.min(im.naturalWidth, im.naturalHeight), n = Math.min(480, s), c = document.createElement('canvas'); c.width = c.height = n;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
        x.drawImage(im, (im.naturalWidth - s) / 2, Math.max(0, (im.naturalHeight - s) * .35), s, s, 0, 0, n, n); URL.revokeObjectURL(u);
        var q = .85, o = c.toDataURL('image/jpeg', q); while (o.length > 150000 && q > .4) { q -= .1; o = c.toDataURL('image/jpeg', q); } ok(o);
      };
      im.src = u;
    });
  }

  /* ───────── 작성·수정 ───────── */
  function opts(name, list, val, type) { val = val || []; return '<div class="op">' + list.map(function (x) { return '<label><input type="' + type + '" name="' + name + '" value="' + esc(x) + '"' + ((type === 'radio' ? val === x : val.indexOf(x) >= 0) ? ' checked' : '') + '><span class="o">' + esc(x) + '</span></label>'; }).join('') + '</div>'; }
  function form(p, isNew) {
    var T = function (n, l, ph, o) { o = o || {}; return '<label class="f">' + l + (o.req ? '<i>*</i>' : ' <small>선택</small>') + (o.hint ? '<small>' + o.hint + '</small>' : '') + (o.area ? '<textarea name="' + n + '" maxlength="1500" placeholder="' + esc(ph) + '">' + esc(p[n]) + '</textarea>' : '<input name="' + n + '" maxlength="' + (o.max || 80) + '" placeholder="' + esc(ph) + '" value="' + esc(Array.isArray(p[n]) ? p[n].join(', ') : p[n]) + '">') + '</label>'; };
    return '<form novalidate>' + (isNew ? '<p class="lead">적어 주신 내용으로 프로필이 자동으로 만들어집니다. 연구소가 확인해 예비 생각 1%로 승인하면 그룹 페이지에 공개되고, 그 뒤에는 언제든 직접 고칠 수 있습니다.</p>' : '') +
      '<fieldset><legend>기본 소개</legend><div class="pic"><div data-pic></div><div><label class="b ln">사진 고르기<input type="file" accept="image/*" aria-label="프로필 사진 고르기"></label><button type="button" class="lk" data-nopic hidden>사진 빼기</button><p>얼굴이 잘 보이는 사진이 좋습니다. 없어도 괜찮습니다.</p></div></div>' +
      '<div class="r2">' + T('name', '이름 또는 활동명', '예) 김하늘', { req: 1, max: 40 }) + T('region', '활동 지역', '예) 서울, 온라인', { max: 40 }) + '</div>' +
      T('headline', '한 줄 소개', '예) 동네 가게와 AI를 잇고 싶은 개발자입니다', { req: 1 }) +
      '<p class="cap">지금 어디쯤 있나요?<i>*</i></p>' + opts('stage', STAGES, p.stage, 'radio') +
      '<p class="cap">관심 분야<i>*</i> <small>4개까지</small></p>' + opts('fields', FIELDS, p.fields, 'checkbox') + '</fieldset>' +
      '<fieldset><legend>나는 어떤 사람인가요</legend>' + T('bio', '소개', '어떤 일을 해 왔고, 무엇에 마음이 움직이는지 편하게 적어 주세요.', { req: 1, area: 1, hint: '20자 이상' }) +
      T('strengths', '장점', '예) 빠른 실행, 영상 편집, 사람 이야기 듣기', { req: 1, max: 200, hint: '쉼표로 나눠 6개까지' }) + T('career', '해 온 일과 경험', '일, 공부, 프로젝트, 취미로 해 본 것도 좋습니다.', { area: 1 }) + '</fieldset>' +
      '<fieldset><legend>함께하고 싶은 일</legend>' + T('dream', '하고 싶은 일', '만들어 보고 싶은 사업이나 풀고 싶은 문제를 적어 주세요.', { req: 1, area: 1, hint: '10자 이상' }) +
      T('offer', '생각 1% 사업자에게 줄 수 있는 것', '새로운 시선, 기술, 시간 등 내가 보탤 수 있는 것을 적어 주세요.', { area: 1 }) + T('want', '만나고 싶은 사업자', '어떤 업종의 대표와 무엇을 함께해 보고 싶은지 적어 주세요.', { area: 1 }) +
      '<p class="cap">함께할 수 있는 방식 <small>선택</small></p>' + opts('ways', WAYS, p.ways, 'checkbox') +
      '<label class="f" style="margin-top:22px">나를 보여 주는 링크 <small>선택, 한 줄에 하나씩 3개까지</small><textarea name="links" style="min-height:84px" placeholder="https://">' + esc((p.links || []).join('\n')) + '</textarea></label></fieldset>' +
      (isNew ? '<label class="f" style="margin-top:22px" data-refbox>추천인 코드 <small>선택</small><input name="ref_code" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false"><small class="refst" role="status" style="display:block;margin:6px 0 0">추천인이 없으면 비워 두세요.</small></label>' : '') +
      '<div style="padding-top:22px"><label class="ck"><input type="checkbox" name="is_open"' + (p.is_open === false ? '' : ' checked') + '><span>그룹 페이지에 내 프로필을 보여 줍니다. <span style="color:var(--mute)">끄면 나만 볼 수 있습니다.</span></span></label>' +
      '<label class="ck"><input type="checkbox" name="agree"' + (isNew ? '' : ' checked') + '><span>(필수) 위 내용과 사진을 사이트 회원에게 공개하는 데 동의합니다. 전화번호와 이메일은 공개되지 않으며, 언제든 숨기거나 삭제할 수 있습니다. <a href="./privacy.html" target="_blank" rel="noopener">개인정보처리방침</a></span></label></div>' +
      '<p class="ms" role="alert"></p><div class="ft"><button class="b" type="submit">' + (isNew ? '프로필 보내기' : '저장하기') + '</button>' + (isNew ? '' : '<button type="button" class="b ln" data-del>프로필 삭제</button>') + '</div></form>';
  }
  function read(f) {
    var g = function (n) { return f.elements[n].value.trim(); }, ck = function (n) { return [].map.call(f.querySelectorAll('[name="' + n + '"]:checked'), function (x) { return x.value; }); };
    return { name: g('name'), region: g('region'), headline: g('headline'), stage: ck('stage')[0] || '', fields: ck('fields'), bio: g('bio'), career: g('career'), dream: g('dream'), offer: g('offer'), want: g('want'), ways: ck('ways'),
      strengths: g('strengths').split(/[,\n，、]/).map(function (x) { return x.trim(); }).filter(Boolean), links: g('links').split(/\s+/).map(function (x) { return x && !/^https?:\/\//i.test(x) ? 'https://' + x : x; }).filter(Boolean),
      photo: f._photo || '', is_open: f.elements.is_open.checked, agree: f.elements.agree.checked ? 'true' : '' };
  }
  function check(d) {
    if (!d.name) return ['name', '이름 또는 활동명을 적어 주세요.'];
    if (d.headline.length < 5) return ['headline', '한 줄 소개를 5자 이상 적어 주세요.'];
    if (!d.stage) return ['stage', '지금 어디쯤 있는지 골라 주세요.'];
    if (!d.fields.length) return ['fields', '관심 분야를 하나 이상 골라 주세요.'];
    if (d.bio.length < 20) return ['bio', '소개를 20자 이상 적어 주세요.'];
    if (!d.strengths.length) return ['strengths', '장점을 하나 이상 적어 주세요.'];
    if (d.dream.length < 10) return ['dream', '하고 싶은 일을 10자 이상 적어 주세요.'];
    if (!d.agree) return ['agree', '프로필 공개에 동의해 주세요.'];
    return null;
  }
  function edit() {
    if (!A) return;
    var u = A.user();
    if (!u) { want = 'edit'; return A.open('join'); }
    return loadMe().then(function () {
      var isNew = !me, dr = isNew ? ls(DRAFT) : null, p = me || dr || { name: u.name };
      var d = dialog(isNew ? '예비 생각 1% 프로필 작성' : '내 프로필 수정', form(p, isNew)), f = $('form', d), ms = $('.ms', d); d._form = true; f._photo = p.photo || '';
      function drawPic() { $('[data-pic]', d).innerHTML = pic({ name: f.elements.name.value, photo: f._photo }); $('[data-nopic]', d).hidden = !f._photo; }
      function say(t, ok) { ms.textContent = t; ms.className = 'ms on' + (ok ? ' ok' : ''); }
      drawPic();
      if (f.elements.ref_code && window.BNL_REF) window.BNL_REF.field(f.elements.ref_code, $('.refst', f));
      var tm; function keep() { if (!isNew) return; clearTimeout(tm); tm = setTimeout(function () { var x = read(f); delete x.agree; ls(DRAFT, x); }, 400); }
      f.addEventListener('input', function () { if (!ms.classList.contains('ok')) ms.className = 'ms'; keep(); });
      f.addEventListener('change', function (e) {
        if (e.target.name === 'fields' && f.querySelectorAll('[name=fields]:checked').length > 4) { e.target.checked = false; say('관심 분야는 4개까지 고를 수 있습니다.'); }
        if (e.target.type === 'file' && e.target.files[0]) shrink(e.target.files[0]).then(function (o) { f._photo = o; drawPic(); keep(); }).catch(function (er) { say(er.message); });
        keep();
      });
      $('[data-nopic]', d).addEventListener('click', function () { f._photo = ''; drawPic(); keep(); });
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var x = read(f), bad = check(x), b = $('[type=submit]', f);
        if (bad) { say(bad[1]); var el = f.querySelector('[name="' + bad[0] + '"]'); el.focus({ preventScroll: true }); (el.closest('.op,.f,.ck') || el).scrollIntoView({ block: 'center' }); return; }
        b.disabled = true; b.textContent = '저장하고 있습니다';
        var R = window.BNL_REF, ri = f.elements.ref_code, rf = isNew && ri && R ? R.value(ri) : null;
        rpc('bnl_pre1_save', { p: x }).then(function (r) {
          if (rf && rf.code) { if (R.remember) R.remember(rf.code); return rpc('bnl_pre1_ref', { p_code: rf.code, p_source: rf.source }).catch(function (er) { console.warn('[추천인]', er.message); }).then(function () { return r; }); }   // 추천인 저장이 안 돼도 신청은 유지
          return r;
        }).then(function (r) {
          clearTimeout(tm); ls(DRAFT, null); me = r; meKnown = true; d.close(); mine(); if ($('#p1List')) load(true);
          done(isNew);
        }).catch(function (er) { b.disabled = false; b.textContent = isNew ? '프로필 보내기' : '저장하기'; say(koErr(er)); });
      });
      var del = $('[data-del]', d); if (del) del.addEventListener('click', function () {
        if (del._ask) { del.disabled = true; return rpc('bnl_pre1_leave').then(function () { me = null; d.close(); mine(); if ($('#p1List')) load(true); }).catch(function (er) { del.disabled = false; say(koErr(er)); }); }
        del._ask = true; del.textContent = '한 번 더 누르면 삭제됩니다'; say('프로필과 예비 생각 1% 자격이 함께 삭제됩니다. 잠시 숨기려면 위의 공개 표시를 꺼 주세요.');
      });
    }).catch(function (er) { notice('불러오지 못했습니다', koErr(er)); });
  }
  function notice(t, p, btn) { var d = dialog(t, '<p style="font-size:17px">' + p + '</p><div class="ft">' + (btn || '') + '<button type="button" class="b ln" data-c>닫기</button></div>'); $('[data-c]', d).addEventListener('click', function () { d.close(); }); return d; }
  function done(isNew) {
    var go = $('#p1List') ? '' : '<a class="b" href="./pre1-group.html">그룹 페이지 보기</a>';
    if (me.status === 'approved') notice(isNew ? '프로필이 공개되었습니다' : '저장했습니다', me.is_open ? '바꾼 내용이 그룹 페이지에 바로 보입니다.' : '지금은 비공개 상태라 나만 볼 수 있습니다.', go);
    else if (me.status === 'hidden') notice('저장했습니다', '지금은 연구소가 공개를 멈춘 상태입니다. 자세한 내용은 연구소로 문의해 주세요.');
    else notice('프로필을 받았습니다', '연구소가 내용을 확인한 뒤 승인하면 그룹 페이지에 공개됩니다. 그 전에도 언제든 고칠 수 있습니다.');
  }

  /* ───────── 상세 · 협업 제안 ───────── */
  function sec(t, v) { return v ? '<section class="sc"><h3>' + t + '</h3><div>' + v + '</div></section>' : ''; }
  function detail(p) {
    var own = me && me.id === p.id, P = function (v) { return v ? '<p>' + br(v) + '</p>' : ''; };
    var d = dialog(p.name + '님의 프로필', '<div class="dt">' + pic(p) + '<div><span class="s">' + esc([p.stage, p.region].filter(Boolean).join(' · ')) + '</span><h2>' + esc(p.name) + '</h2><p>' + esc(p.headline) + '</p>' + tags(p.fields) + '</div></div>' +
      sec('소개', P(p.bio)) + sec('장점', tags(p.strengths)) + sec('해 온 일과 경험', P(p.career)) + sec('하고 싶은 일', P(p.dream)) + sec('줄 수 있는 것', P(p.offer)) + sec('만나고 싶은 사업자', P(p.want)) + sec('함께할 수 있는 방식', tags(p.ways)) +
      sec('링크', (p.links || []).filter(function (x) { return /^https?:\/\//i.test(x); }).map(function (x) { return '<p><a href="' + esc(x) + '" target="_blank" rel="noopener nofollow ugc">' + esc(x.replace(/^https?:\/\//i, '').replace(/\/$/, '')) + '</a></p>'; }).join('')) +
      '<div class="ft"><button type="button" class="b" data-go>' + (own ? '내 프로필 수정' : '협업 제안하기') + '</button></div>');
    try { history.replaceState(null, '', '#p=' + p.id); } catch (e) {}
    d.addEventListener('close', function () { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} });
    $('[data-go]', d).addEventListener('click', function () { d.close(); own ? edit() : propose(p); });
  }
  function propose(p) {
    if (!A) return;
    if (!A.user()) return A.open('login', { why: '협업 제안은 로그인 후 보낼 수 있습니다.' });
    if (A.level() < 2 && !(me && me.status === 'approved')) return A.open('upgrade', { why: '협업 제안은 생각 1% 그룹과 승인된 예비 생각 1%가 보낼 수 있습니다.' });
    var d = dialog(p.name + '님에게 협업 제안', '<form novalidate><p class="lead">보내신 제안은 연구소가 확인하고 두 분을 연결해 드립니다. 상대의 연락처는 서로 동의한 뒤에 전달됩니다.</p><label class="f" style="margin-top:22px">함께하고 싶은 일<textarea name="m" maxlength="2500" style="min-height:180px" placeholder="내 사업(또는 나)을 소개하고, 어떤 일을 함께해 보고 싶은지 적어 주세요."></textarea></label><p class="ms" role="alert"></p><div class="ft"><button class="b">제안 보내기</button></div></form>');
    d._form = true; var f = $('form', d), ms = $('.ms', d), b = $('.b', f);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var m = f.elements.m.value.trim(); if (m.length < 10) { ms.textContent = '제안 내용을 10자 이상 적어 주세요.'; ms.className = 'ms on'; f.elements.m.focus(); return; }
      b.disabled = true;
      A.token().then(function (t) { return A.call('/rest/v1/connect_requests', { token: t, prefer: 'return=minimal', body: { company_id: 'pre1:' + p.id, company_name: '[예비 생각 1%] ' + p.name, message: m } }); })
        .then(function () { d.close(); notice('제안을 보냈습니다', '연구소에서 확인한 뒤 연락드리겠습니다.'); })
        .catch(function (er) { b.disabled = false; ms.textContent = koErr(er); ms.className = 'ms on'; });
    });
  }

  /* ───────── 내 상태 ───────── */
  function loadMe(force) {
    if (!A || !A.user()) { me = null; meKnown = true; return Promise.resolve(null); }
    if (meKnown && !force) return Promise.resolve(me);
    return rpc('bnl_pre1_me').then(function (r) { me = r && r.id ? r : null; meKnown = true; return me; });
  }
  function mine() {
    var s = !A || !A.user() ? 'out' : !me ? 'none' : me.status === 'approved' ? (me.is_open ? 'on' : 'off') : me.status;
    document.querySelectorAll('[data-p1-apply]').forEach(function (b) { if (!b._t) b._t = b.textContent; b.textContent = s === 'out' || s === 'none' ? b._t : '내 프로필 수정'; });
    var el = $('#p1Mine'); if (!el) return;
    var C = { out: ['예비 생각 1%로 함께하고 싶다면', '프로필을 보내 주시면 연구소가 확인한 뒤 이곳에 공개합니다.', '프로필 작성하기'], none: ['예비 생각 1%로 함께하고 싶다면', '프로필을 보내 주시면 연구소가 확인한 뒤 이곳에 공개합니다.', '프로필 작성하기'],
      pending: ['프로필을 확인하고 있습니다', '승인되면 이곳에 공개됩니다. 그 전에도 내용을 고칠 수 있습니다.', '내 프로필 수정'], rejected: ['프로필을 조금 더 채워 주세요', '아직 승인되지 않았습니다. 내용을 보완해 저장하면 다시 접수됩니다.', '보완해서 다시 보내기'],
      on: ['내 프로필이 공개 중입니다', '하고 싶은 일이나 장점이 바뀌면 언제든 고쳐 주세요. 저장하면 바로 반영됩니다.', '내 프로필 수정'], off: ['내 프로필이 비공개입니다', '지금은 나만 볼 수 있습니다. 수정 화면에서 다시 공개할 수 있습니다.', '내 프로필 수정'], hidden: ['공개가 멈춰 있습니다', '자세한 내용은 연구소로 문의해 주세요.', '내 프로필 보기'] }[s];
    el.innerHTML = '<div><strong>' + C[0] + '</strong><p>' + C[1] + '</p></div><button type="button" class="b" data-p1-edit>' + C[2] + '</button>';
  }

  /* ───────── 목록 ───────── */
  function load(reset) {
    var el = $('#p1List'); if (!el || !A) return Promise.resolve();
    if (reset) rows = [];
    return A.token().then(function (t) {
      return A.call('/rest/v1/pre1_profiles?select=id,name,headline,stage,region,photo,bio,career,dream,offer,want,fields,strengths,ways,links,featured,approved_at&order=featured.desc,approved_at.desc&limit=' + PAGE + '&offset=' + rows.length, { token: t });
    }).then(function (r) { r = Array.isArray(r) ? r : []; more = r.length === PAGE; rows = rows.concat(r); draw(); deep(); })
      .catch(function () { el.innerHTML = '<div class="em"><strong>프로필을 불러오지 못했습니다</strong><p>잠시 뒤 새로고침해 주세요.</p></div>'; });
  }
  var opened = false;
  function deep() { var m = /^#p=([0-9a-f-]{36})$/.exec(location.hash); if (opened || !m) return; opened = true; var p = rows.find(function (x) { return x.id === m[1]; }); if (p) detail(p); }
  function draw() {
    var el = $('#p1List'), fb = $('#p1Fields'), q = F.q.toLowerCase();
    var used = FIELDS.filter(function (x) { return rows.some(function (r) { return r.fields.indexOf(x) >= 0; }); });
    $('#p1Tool').hidden = !rows.length;
    fb.innerHTML = [''].concat(used).map(function (x) { return '<button type="button" data-fd="' + esc(x) + '" aria-pressed="' + (F.field === x) + '">' + (x || '전체') + '</button>'; }).join('');
    var list = rows.filter(function (r) { return (!F.field || r.fields.indexOf(F.field) >= 0) && (!F.stage || r.stage === F.stage) && (!q || [r.name, r.headline, r.bio, r.dream, r.offer, r.want, r.region, r.strengths.join(' '), r.fields.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0); });
    if (!rows.length) { el.innerHTML = '<div class="em"><strong>첫 번째 예비 생각 1%를 기다리고 있습니다</strong><p>새로운 일을 시작하고 싶은 마음이 있다면, 이 자리의 첫 이름이 되어 주세요.</p><button type="button" class="b" data-p1-edit>' + (me ? '내 프로필 수정' : '프로필 작성하기') + '</button></div>'; return; }
    el.innerHTML = (list.length ? '<ul class="cd">' + list.map(function (r) {
      return '<li><button type="button" data-id="' + r.id + '">' + pic(r) + '<span class="tx"><span class="s">' + esc(r.stage) + '</span><b>' + esc(r.name) + '</b><span class="h">' + esc(r.headline) + '</span>' +
        '<span class="k"><i>장점</i>' + esc(r.strengths.slice(0, 3).join(', ') || '-') + '</span><span class="k"><i>하고 싶은 일</i><span class="c2">' + esc(r.dream || '-') + '</span></span><span class="fd">' + r.fields.map(esc).join(' · ') + '</span></span></button></li>';
    }).join('') + '</ul>' : '<div class="em"><strong>조건에 맞는 분이 없습니다</strong><p>다른 분야나 검색어로 찾아보세요.</p></div>') + (more ? '<button type="button" class="b ln mo" data-more>더 보기</button>' : '');
  }

  /* 회원 전용 안내 문구를 이 페이지에 맞게 */
  function gateCopy() {
    if (!$('#p1List')) return;
    var fix = function () { var g = $('#bnlGate'); if (!g || g._p1) return; var h = $('h2', g), u = $('ul', g); if (!h || !u) return; g._p1 = true;
      h.innerHTML = '새로운 시작을 준비하는<br><b>예비 생각 1%</b>를 만나 보세요'; u.innerHTML = '<li>프로필과 소개, 장점</li><li>하고 싶은 일과 줄 수 있는 것</li><li>함께하고 싶은 사업자</li>'; };
    fix(); new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  }

  var want = '';
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-p1-apply],[data-p1-edit],[data-id],[data-fd],[data-more]'); if (!t || t.closest('dialog')) return;
    if (t.hasAttribute('data-p1-apply') || t.hasAttribute('data-p1-edit')) { e.preventDefault(); return edit(); }
    if (!t.closest('#pre1')) return;
    if (t.hasAttribute('data-more')) return load();
    if (t.hasAttribute('data-fd')) { F.field = t.getAttribute('data-fd'); return draw(); }
    var p = rows.find(function (x) { return x.id === t.getAttribute('data-id'); }); if (p) detail(p);
  });
  function boot() {
    gateCopy();
    var q = $('#p1Q'), st = $('#p1Stage');
    if (q) q.addEventListener('input', function () { F.q = q.value.trim(); draw(); });
    if (st) { st.innerHTML = '<option value="">모든 단계</option>' + STAGES.map(function (x) { return '<option>' + x + '</option>'; }).join(''); st.addEventListener('change', function () { F.stage = st.value; draw(); }); }
    auth().then(function (a) {
      A = a; if (!A) return; var uid = (A.user() || {}).id;
      mine(); loadMe().then(mine).catch(function () {});
      A.whenAllowed().then(function () { load(true); });
      if (/[?&]write=1/.test(location.search)) edit();
      A.on(function () {
        var n = (A.user() || {}).id; if (n === uid) return; uid = n; meKnown = false; me = null;
        loadMe().then(function () { mine(); if ($('#p1List') && A.can('pre1-group.html')) load(true); if (n && want === 'edit') { want = ''; setTimeout(edit, 700); } }).catch(mine);
      });
    });
  }
  window.BNL_PRE1 = { edit: edit, mine: function () { return me; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
