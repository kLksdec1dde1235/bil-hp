/* ════════════════════════════════════════════════════════════
   bnl-board.js — 생각 1% 협업 게시판 (think1-board.html)
   · 생각 1% 그룹 전용입니다. 화면 잠금은 bnl-auth.js, 실제 권한은 DB(supabase-schema-v16-board.sql)가 정합니다.
   · 글쓴이 연락 방법은 참여한 사람에게만, 참여자 연락 방법은 글쓴이에게만 보입니다.
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var root = document.getElementById('t1Board'); if (!root || root._on) return; root._on = true;
  var KINDS = ['공동 상품·서비스', '공동 마케팅', '기술·제조 협력', '유통·판로', '공간·행사', '스터디·모임', '기타'], ST = { open: '모집 중', going: '진행 중', done: '마감' };
  var SEEN = 'bnl_board_seen', DR = 'bnl_board_draft', A = null, rows = null, cur = null, F = { st: '', kind: '', q: '' }, seq = 0;
  var view = root.querySelector('.bv');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function rich(s) { return esc(s).replace(/https?:\/\/[^\s<]+/g, function (u) { var t = (/(?:[.,!?)]|&#39;|&quot;|&gt;)+$/.exec(u) || [''])[0], x = u.slice(0, u.length - t.length); return '<a href="' + x + '" target="_blank" rel="noopener nofollow ugc">' + x + '</a>' + t; }).replace(/\n/g, '<br>'); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
  function rpc(n, b) { return A.token().then(function (t) { if (!t) throw new Error('다시 로그인해 주세요.'); return A.call('/rest/v1/rpc/' + n, { method: 'POST', token: t, body: b || {} }); }); }
  function when(d) { var t = new Date(d), s = (Date.now() - t) / 1000; if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 604800) return Math.floor(s / 86400) + '일 전'; return t.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }); }
  function today() { return new Date(Date.now() + 324e5).toISOString().slice(0, 10); }
  function stOf(p) { return p.status !== 'done' && p.due && p.due < today() ? 'done' : p.status; }
  function badge(p) { if (p.is_notice) return '<span class="st n">공지</span>'; var s = stOf(p), full = s === 'open' && p.capacity && cnt(p) >= p.capacity; return '<span class="st ' + (full ? 'full' : s) + '">' + (full ? '인원 마감' : ST[s]) + '</span>'; }
  function cnt(p) { return p.people ? p.people.length : p.joins; }
  function num(p) { return cnt(p) + (p.capacity ? '/' + p.capacity : '') + '명'; }
  function who(w) { return w.lab ? '비즈니스혁신연구소' : [w.name, w.company, w.field].filter(Boolean).map(esc).join(' · '); }
  function due(d) { return d ? d.replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1월 $2일') : ''; }
  function fail(e) { view.innerHTML = '<div class="em"><strong>불러오지 못했습니다</strong><p>' + esc(A ? A.koErr(e) : '잠시 뒤 다시 시도해 주세요.') + '</p><a class="b ln" href="#">목록으로</a></div>'; }
  function go(h) { if (location.hash === h || (!h && !location.hash)) route(); else location.hash = h; }

  /* ── 목록 ── */
  function list() {
    cur = null; var my = ++seq; if (!rows) view.innerHTML = '<div class="em"><p>불러오는 중입니다.</p></div>'; else drawList();
    rpc('bnl_board_list').then(function (r) { if (my !== seq) return; rows = r || []; drawList(); }).catch(function (e) { if (my === seq) fail(e); });
  }
  function drawList() {
    var foc = document.activeElement && document.activeElement.name === 'q', q = F.q.toLowerCase(), seen = ls(SEEN) || {};
    var P = rows.filter(function (r) { return !r.is_notice; }), hit = function (r) { return !q || [r.title, r.excerpt, r.roles, r.kind, r.who.name, r.who.company, r.who.field].join(' ').toLowerCase().indexOf(q) >= 0; };
    var L = rows.filter(function (r) { if (!hit(r)) return false; if (r.is_notice) return !F.st && !F.kind; if (F.kind && r.kind !== F.kind) return false; return !F.st || (F.st === 'mine' ? r.mine || r.joined : stOf(r) === F.st); });
    var n = function (k) { return P.filter(function (r) { return k === 'mine' ? r.mine || r.joined : !k || stOf(r) === k; }).length; };
    var top = '<div class="tl"><div class="tb" role="group" aria-label="진행 상태">' + [['', '전체'], ['open', '모집 중'], ['going', '진행 중'], ['done', '마감'], ['mine', '내 글·참여']].map(function (x) { return '<button type="button" data-st="' + x[0] + '" aria-pressed="' + (F.st === x[0]) + '">' + x[1] + ' <i>' + n(x[0]) + '</i></button>'; }).join('') + '</div><a class="b" href="#write">협업 제안 쓰기</a></div>' +
      '<div class="sr"><input name="q" type="search" value="' + esc(F.q) + '" placeholder="제목, 내용, 업종, 이름으로 찾기" aria-label="게시판 검색"><select name="kind" aria-label="협업 종류"><option value="">모든 종류</option>' + KINDS.map(function (k) { return '<option' + (F.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>';
    view.innerHTML = top + (L.length ? '<ul class="ls">' + L.map(function (r) {
      var fresh = !r.mine && (!seen[r.id] || seen[r.id] < r.active_at);
      return '<li' + (r.is_notice ? ' class="nt"' : '') + '><a href="#' + r.id + '"><span class="s1">' + badge(r) + (r.kind && !r.is_notice ? '<span class="kd">' + esc(r.kind) + '</span>' : '') + (r.joined ? '<span class="kd me">참여 중</span>' : '') + (r.mine ? '<span class="kd me">내 글</span>' : '') + '</span>' +
        '<b>' + esc(r.title) + (fresh ? '<em title="새 소식">새 소식</em>' : '') + '</b><span class="ex">' + esc(r.excerpt) + '</span>' +
        '<span class="mt"><span>' + who(r.who) + '</span><span>' + when(r.created_at) + '</span></span></a>' +
        (r.is_notice ? '' : '<span class="nm"><span><i>참여</i><b>' + num(r) + '</b></span><span><i>댓글</i><b>' + r.comments + '</b></span></span>') + '</li>';
    }).join('') + '</ul>' : '<div class="em"><strong>' + (P.length ? '조건에 맞는 글이 없습니다' : '첫 번째 협업 제안을 기다리고 있습니다') + '</strong><p>' + (P.length ? '다른 상태나 검색어로 찾아보세요.' : '내 사업에 필요한 사람, 함께 만들어 보고 싶은 일을 편하게 올려 주세요.') + '</p><a class="b" href="#write">협업 제안 쓰기</a></div>');
    if (foc) { var i = view.querySelector('[name=q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  /* ── 글 보기 ── */
  function show(id, keep) {
    var my = ++seq; if (!keep) view.innerHTML = '<div class="em"><p>불러오는 중입니다.</p></div>';
    return rpc('bnl_board_get', { pid: id }).then(function (p) { if (my !== seq) return; cur = p; var s = ls(SEEN) || {}, ks = Object.keys(s); if (ks.length > 600) s = {}; s[p.id] = p.active_at; ls(SEEN, s); draw(p); if (!keep) scrollTop(); }).catch(function (e) { if (my === seq) { if (keep) say('.jm', e); else fail(e); } });
  }
  function scrollTop() { var y = root.querySelector('.main').getBoundingClientRect().top + scrollY - 70; if (scrollY > y) window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); }
  function side(p) {
    var s = stOf(p), full = p.capacity && p.people.length >= p.capacity, h = '<h3>참여 <b>' + num(p) + '</b></h3>';
    if (p.capacity) h += '<div class="br" aria-hidden="true"><i style="width:' + Math.min(100, p.people.length / p.capacity * 100) + '%"></i></div>';
    h += p.people.length ? '<ul class="pp">' + p.people.map(function (x) { return '<li><b>' + esc(x.who.name) + (x.me ? ' (나)' : '') + '</b><span>' + ([x.who.company, x.who.field].filter(Boolean).map(esc).join(' · ') || '생각 1% 그룹') + '</span>' + (x.note ? '<p>' + rich(x.note) + '</p>' : '') + (x.contact ? '<p class="ct">연락 방법: ' + rich(x.contact) + (x.me ? ' <small>글쓴이에게만 보임</small>' : '') + '</p>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="no">아직 참여한 분이 없습니다.</p>';
    if (p.contact) h += '<p class="ct bx">글쓴이 연락 방법<br><b>' + rich(p.contact) + '</b>' + (p.mine ? '<small>참여한 분에게만 보입니다</small>' : '') + '</p>';
    if (p.mine) h += '<label class="sl">진행 상태<select data-status>' + Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + (p.status === k ? ' selected' : '') + '>' + ST[k] + '</option>'; }).join('') + '</select></label>';
    else if (p.joined) h += '<button type="button" class="b ln w" data-leave>참여 취소</button>';
    else if (s === 'done') h += '<p class="no">모집이 마감되었습니다.</p>';
    else if (full) h += '<p class="no">모집 인원이 모두 찼습니다. 댓글로 의견을 남겨 주세요.</p>';
    else h += '<form data-join><label>한마디 <small>선택</small><textarea name="note" maxlength="300" placeholder="내가 보탤 수 있는 것을 적어 주세요."></textarea></label><label>내 연락 방법 <small>선택, 글쓴이에게만 보임</small><input name="contact" maxlength="200" placeholder="전화번호, 이메일, 오픈채팅 등"></label><button class="b w">참여하기</button></form>' + (p.has_contact ? '<p class="no">참여하면 글쓴이의 연락 방법이 보입니다.</p>' : '');
    return h + '<p class="ms jm" role="alert"></p>';
  }
  function draw(p) {
    var ta = view.querySelector('[data-talk] textarea'), keep = ta && view._id === p.id ? ta.value : ''; view._id = p.id;
    view.innerHTML = '<a class="bk" href="#">목록으로</a><div class="ps' + (p.is_notice ? ' solo' : '') + '"><article><div class="s1">' + badge(p) + (p.kind && !p.is_notice ? '<span class="kd">' + esc(p.kind) + '</span>' : '') + (p.hidden ? '<span class="kd me">연구소가 숨긴 글</span>' : '') + '</div><h2>' + esc(p.title) + '</h2><p class="mt"><span>' + who(p.who) + '</span><span>' + when(p.created_at) + '</span></p>' +
      (p.is_notice ? '' : '<dl>' + (p.roles ? '<div><dt>함께하고 싶은 분</dt><dd>' + esc(p.roles) + '</dd></div>' : '') + '<div><dt>모집 인원</dt><dd>' + (p.capacity ? p.capacity + '명' : '제한 없음') + '</dd></div>' + (p.due ? '<div><dt>모집 기한</dt><dd>' + due(p.due) + '까지</dd></div>' : '') + '</dl>') +
      '<div class="tx">' + rich(p.body) + '</div>' + (p.mine ? '<div class="ac"><a class="lk" href="#edit-' + p.id + '">글 수정</a><button type="button" class="lk" data-del>글 삭제</button></div>' : '') + '</article>' + (p.is_notice ? '' : '<aside>' + side(p) + '</aside>') +
      '<section class="tk"><h3>댓글 <b>' + p.talk.length + '</b></h3>' + (p.talk.length ? '<ul>' + p.talk.map(function (c) { return '<li data-c="' + c.id + '"><p class="cw"><b>' + (c.who.lab ? '비즈니스혁신연구소' : esc(c.who.name)) + '</b>' + (c.writer && !p.is_notice ? '<em>글쓴이</em>' : '') + '<span>' + [c.who.company, c.who.field].filter(Boolean).map(esc).join(' · ') + '</span><span>' + when(c.at) + (c.edited ? ' · 수정됨' : '') + '</span></p><div class="cb">' + rich(c.body) + '</div>' + (c.mine ? '<div class="ac"><button type="button" class="lk" data-ce>수정</button><button type="button" class="lk" data-cd>삭제</button></div>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="no">아직 댓글이 없습니다. 궁금한 점이나 의견을 남겨 주세요.</p>') +
      '<form data-talk><label><span class="hid">댓글</span><textarea name="body" maxlength="2000" placeholder="의견이나 궁금한 점을 적어 주세요."></textarea></label><p class="ms tm" role="alert"></p><button class="b">댓글 쓰기</button></form></section></div>';
    if (keep) view.querySelector('[data-talk] textarea').value = keep;
  }
  function say(sel, e) { var m = view.querySelector(sel); if (m) { m.textContent = typeof e === 'string' ? e : A.koErr(e); m.classList.add('on'); } }
  function act(btn, pr, sel, after) { btn.disabled = true; pr.then(after || function () { return show(cur.id, true); }).catch(function (e) { btn.disabled = false; say(sel, e); }); }
  function twice(b, t) { if (b._ask) return true; b._ask = true; b._t = b.textContent; b.textContent = t; setTimeout(function () { if (b.isConnected) { b._ask = false; b.textContent = b._t; } }, 4000); return false; }

  /* ── 쓰기 ── */
  function write(p) {
    ++seq; var isNew = !p; p = p || ls(DR) || {}; cur = isNew ? null : p;
    view.innerHTML = '<a class="bk" href="#' + (isNew ? '' : p.id) + '">' + (isNew ? '목록으로' : '글로 돌아가기') + '</a><form class="wr" data-write="' + (isNew ? '' : p.id) + '" novalidate><h2>' + (isNew ? '협업 제안 쓰기' : '글 수정') + '</h2>' +
      '<label>제목<i>*</i><input name="title" maxlength="100" value="' + esc(p.title) + '" placeholder="예) 우리 빵과 함께할 음료 브랜드를 찾습니다"></label>' +
      '<fieldset><legend>협업 종류</legend><div class="op">' + KINDS.map(function (k) { return '<label><input type="radio" name="kind" value="' + k + '"' + (p.kind === k ? ' checked' : '') + '><span>' + k + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<label>제안 내용<i>*</i><textarea name="body" maxlength="5000" style="min-height:260px" placeholder="지금 하고 있는 사업, 함께 만들어 보고 싶은 것, 서로 얻을 수 있는 것을 적어 주세요.">' + esc(p.body) + '</textarea></label>' +
      '<label>함께하고 싶은 분 <small>선택</small><input name="roles" maxlength="200" value="' + esc(p.roles) + '" placeholder="예) 음료를 만들거나 유통하는 대표님"></label>' +
      '<div class="r2"><label>모집 인원 <small>비우면 제한 없음</small><input name="capacity" type="number" min="1" max="100" inputmode="numeric" value="' + esc(p.capacity) + '"></label><label>모집 기한 <small>선택</small><input name="due" type="date" min="' + (isNew ? today() : '') + '" value="' + esc(p.due) + '"></label></div>' +
      '<label>내 연락 방법 <small>선택, 참여한 분에게만 보임</small><input name="contact" maxlength="200" value="' + esc(p.contact) + '" placeholder="전화번호, 이메일, 오픈채팅 등"></label><p class="ms wm" role="alert"></p><div class="ft"><button class="b">' + (isNew ? '올리기' : '저장하기') + '</button><a class="b ln" href="#' + (isNew ? '' : p.id) + '">취소</a></div></form>';
    scrollTop();
  }
  function data(f) { var g = function (n) { return f.elements[n].value.trim(); }, k = f.querySelector('[name=kind]:checked'); return { title: g('title'), body: g('body'), roles: g('roles'), capacity: g('capacity'), due: g('due'), contact: g('contact'), kind: k ? k.value : '' }; }

  root.addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, b = f.querySelector('.b');
    if (f.hasAttribute('data-write')) {
      var d = data(f), id = f.getAttribute('data-write'), bad = d.title.length < 5 ? ['title', '제목을 5자 이상 적어 주세요.'] : d.body.length < 20 ? ['body', '제안 내용을 20자 이상 적어 주세요.'] : null;
      if (bad) { say('.wm', bad[1]); f.elements[bad[0]].focus(); return; }
      if (id) d.id = id;
      return act(b, rpc('bnl_board_save', { p: d }), '.wm', function (r) { if (!id) ls(DR, null); go('#' + (id || r)); });
    }
    if (f.hasAttribute('data-join')) return act(b, rpc('bnl_board_join', { pid: cur.id, yes: true, note: f.elements.note.value, contact: f.elements.contact.value }), '.jm');
    if (f.hasAttribute('data-talk')) { var t = f.elements.body.value.trim(); if (!t) { say('.tm', '댓글을 적어 주세요.'); return; } return act(b, rpc('bnl_board_comment', { pid: cur.id, body: t }), '.tm', function () { f.elements.body.value = ''; return show(cur.id, true); }); }
    if (f.hasAttribute('data-cedit')) act(b, rpc('bnl_board_comment', { pid: cur.id, body: f.elements.body.value, cid: f.getAttribute('data-cedit') }), '.tm');
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-st')) { F.st = t.getAttribute('data-st'); return drawList(); }
    if (t.hasAttribute('data-leave')) return twice(t, '한 번 더 누르면 취소됩니다') && act(t, rpc('bnl_board_join', { pid: cur.id, yes: false }), '.jm');
    if (t.hasAttribute('data-del')) return twice(t, '한 번 더 누르면 삭제됩니다') && act(t, rpc('bnl_board_delete', { pid: cur.id }), '.jm', function () { go(''); });
    var li = t.closest('[data-c]'); if (!li) return; var c = cur.talk.find(function (x) { return x.id === li.getAttribute('data-c'); });
    if (t.hasAttribute('data-cd')) return twice(t, '한 번 더 누르면 삭제됩니다') && act(t, rpc('bnl_board_comment_delete', { cid: c.id }), '.tm');
    if (t.hasAttribute('data-ce')) { li.querySelector('.ac').remove(); li.querySelector('.cb').innerHTML = '<form data-cedit="' + c.id + '"><textarea name="body" maxlength="2000" aria-label="댓글 수정">' + esc(c.body) + '</textarea><button class="b">저장하기</button></form>'; li.querySelector('textarea').focus(); }
  });
  root.addEventListener('input', function (e) { view.querySelectorAll('.ms.on').forEach(function (m) { m.classList.remove('on'); }); if (e.target.name === 'q') { F.q = e.target.value.trim(); if (!e.isComposing) drawList(); return; } var f = e.target.closest('[data-write=""]'); if (f) ls(DR, data(f)); });
  root.addEventListener('compositionend', function (e) { if (e.target.name === 'q') { F.q = e.target.value.trim(); setTimeout(drawList, 0); } });
  root.addEventListener('change', function (e) { if (e.target.name === 'kind' && e.target.tagName === 'SELECT') { F.kind = e.target.value; drawList(); } if (e.target.hasAttribute('data-status')) act(e.target, rpc('bnl_board_status', { pid: cur.id, st: e.target.value }), '.jm'); });

  var ID = /^#(edit-)?([0-9a-f]{8}-[0-9a-f-]{27})$/;
  function route() {
    if (!A || !allowed) return; var m = ID.exec(location.hash);
    if (location.hash === '#write') return write();
    if (m && m[1]) { var n = ++seq; return rpc('bnl_board_get', { pid: m[2] }).then(function (p) { if (n === seq) p.mine ? write(p) : go('#' + p.id); }).catch(fail); }
    if (m) return show(m[2]); list();
  }
  var allowed = false;
  function gateCopy() {
    var g = document.getElementById('bnlGate'); if (!g) return; var h = g.querySelector('h2'), u = g.querySelector('ul'); if (!h || !u || h._b) return; h._b = true;
    h.innerHTML = '생각 1%끼리 협업을 나누는<br><b>전용 게시판</b>입니다'; u.innerHTML = '<li>함께하고 싶은 일을 제안하는 글</li><li>참여 인원과 진행 상태</li><li>댓글로 나누는 의견</li>';
  }
  new MutationObserver(gateCopy).observe(document.documentElement, { childList: true, subtree: true }); gateCopy();
  (function w(n) {
    A = window.BNL_AUTH; if (!A) { if (n < 200) setTimeout(function () { w(n + 1); }, 50); return; }
    var open = function () { if (allowed || A.level() < 2) return; allowed = true; route(); };
    /* 등급이 방금 바뀐 회원도 바로 들어올 수 있도록 회원 정보를 한 번 더 확인 */
    var asked = '', again = function () { var u = A.user(); if (u && A.level() < 2 && asked !== u.id) { asked = u.id; A.sync(true); } };
    again(); A.whenAllowed().then(open); A.on(function () { again(); if (A.level() < 2) { allowed = false; rows = null; view.innerHTML = ''; } else if (A.can('think1-board.html')) open(); });
    window.addEventListener('hashchange', route);
  })(0);
})();
