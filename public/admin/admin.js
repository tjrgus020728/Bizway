/* BizWay 관리자 콘솔 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // DOM 생성 — 사용자 데이터는 항상 textContent로 넣는다
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked') n.checked = !!v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return n;
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', 'X-BizWay-Request': '1' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin'
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (res.status === 401 && !opts.allow401) { showLogin(); throw Object.assign(new Error('로그인이 필요합니다.'), { status: 401 }); }
    if (res.status === 403 && data.mustChange) { showView('pw'); throw new Error(data.error); }
    if (!res.ok) throw Object.assign(new Error(data.error || '요청을 처리하지 못했습니다.'), { status: res.status, errors: data.errors || {} });
    return data;
  }

  let toastT;
  function toast(msg, err) {
    const t = $('#toast');
    t.textContent = msg; t.classList.toggle('is-err', !!err); t.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('is-on'), 2600);
  }

  const fmtDate = iso => {
    if (!iso) return '-';
    const d = new Date(iso);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const fmtDay = iso => fmtDate(iso).slice(0, 10);

  let META = null;
  let ME = null;
  const svcLabel = id => (META.services.find(s => s.id === id) || {}).label || id;

  /* ---------------- 화면 전환 ---------------- */
  function showView(name) {
    $('#boot').hidden = true;
    $('#view-login').hidden = name !== 'login';
    $('#view-pw').hidden = name !== 'pw';
    $('#view-app').hidden = name !== 'app';
    if (name === 'login') setTimeout(() => $('#login-form [name=username]').focus(), 50);
    if (name === 'pw') setTimeout(() => $('#view-pw [name=current]').focus(), 50);
  }
  function showLogin() { closeDrawer(); showView('login'); }

  async function boot() {
    try {
      META = await api('/api/meta');
      const me = await api('/api/admin/me', { allow401: true });
      ME = me.admin;
      if (ME.mustChange) return showView('pw');
      startApp();
    } catch (e) {
      if (e.status === 401) showLogin();
      else if (!e.status || e.status === 404 || e.status === 405) { $('#boot').textContent = '관리자 기능은 서버 배포 후 사용할 수 있습니다. (현재 미리보기 버전)'; }
      else { $('#boot').textContent = '관리자 페이지를 불러오지 못했습니다. 새로고침해 주세요.'; }
    }
  }

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const err = $('#login-err');
    err.textContent = '';
    const username = f.username.value.trim(), password = f.password.value;
    if (!username || !password) { err.textContent = '아이디와 비밀번호를 입력해 주세요.'; return; }
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await api('/api/admin/login', { method: 'POST', body: { username, password }, allow401: true });
      f.reset();
      ME = r.admin;
      if (ME.mustChange) showView('pw'); else startApp();
    } catch (ex) { err.textContent = ex.message; f.password.value = ''; f.password.focus(); }
    finally { btn.disabled = false; }
  });

  function bindPwForm(form, onDone) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = form.querySelector('.auth__err, .pw-err');
      err.textContent = '';
      const cur = form.current.value, next = form.next.value, conf = form.confirm.value;
      if (next.length < 10 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) { err.textContent = '새 비밀번호는 10자 이상, 영문과 숫자를 모두 포함해야 합니다.'; return; }
      if (next !== conf) { err.textContent = '새 비밀번호가 서로 일치하지 않습니다.'; return; }
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        await api('/api/admin/password', { method: 'POST', body: { current: cur, next } });
        form.reset();
        toast('비밀번호를 변경했습니다.');
        onDone && onDone();
      } catch (ex) { err.textContent = ex.message; }
      finally { btn.disabled = false; }
    });
  }
  bindPwForm($('#view-pw form'), () => { ME.mustChange = false; startApp(); });

  document.addEventListener('click', async e => {
    if (e.target.closest('[data-action="logout"]')) {
      try { await api('/api/admin/logout', { method: 'POST', allow401: true }); } catch (_) {}
      ME = null; location.hash = ''; showLogin();
    }
  });

  /* ---------------- 앱 / 라우팅 ---------------- */
  let started = false;
  function startApp() {
    showView('app');
    $('#side-user').textContent = ME ? `${ME.username} 님` : '';
    if (!started) { window.addEventListener('hashchange', route); started = true; }
    if (!location.hash || location.hash === '#') location.hash = '#/dashboard'; else route();
  }

  const VIEWS = { dashboard: viewDashboard, applications: viewApplications, cases: viewCases, faqs: viewFaqs, account: viewAccount };
  function route() {
    if ($('#view-app').hidden) return;
    const [, name = 'dashboard', query = ''] = location.hash.match(/^#\/([a-z]+)\??(.*)$/) || [];
    const fn = VIEWS[name] || viewDashboard;
    $$('.side__nav a').forEach(a => a.classList.toggle('is-on', a.dataset.route === name));
    closeDrawer();
    const main = $('#main');
    main.textContent = '';
    fn(main, new URLSearchParams(query));
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  /* ---------------- 드로어 ---------------- */
  let drawerReturn = null;
  function openDrawer(title, body) {
    drawerReturn = document.activeElement;
    $('#drawer-title').textContent = title;
    const b = $('#drawer-body'); b.textContent = ''; b.appendChild(body); b.scrollTop = 0;
    $('#drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('.drawer__x').focus(), 30);
  }
  function closeDrawer() {
    if ($('#drawer').hidden) return;
    $('#drawer').hidden = true;
    document.body.style.overflow = '';
    if (drawerReturn && document.contains(drawerReturn)) drawerReturn.focus();
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-drawer-close]')) closeDrawer(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

  const pageHead = (title, desc, ...actions) => h('div', { class: 'ph' },
    h('div', null, h('h1', { text: title }), desc ? h('p', { text: desc }) : null),
    actions.length ? h('div', { class: 'ph__actions' }, actions) : null);

  const typeTag = t => h('span', { class: `tag tag--${t}`, text: t === 'consult' ? '무료 상담' : '외주 신청' });
  const statusEl = s => h('span', { class: 'st', 'data-s': s, text: s });

  /* ---------------- 대시보드 ---------------- */
  async function viewDashboard(main) {
    main.appendChild(pageHead('대시보드', '신청 현황과 프로젝트 진행 상태를 확인합니다.'));
    const wrap = h('div');
    main.appendChild(wrap);
    let s;
    try { s = await api('/api/admin/stats'); } catch (e) { wrap.appendChild(h('p', { class: 'empty', text: e.message })); return; }
    const kpi = (label, value, note, href, accent) => h('a', { class: `kpi${accent ? ' kpi--accent' : ''}`, href },
      h('p', { class: 'kpi__label', text: label }), h('p', { class: 'kpi__value' }, String(value), h('small', { text: '건' })), h('p', { class: 'kpi__note', text: note }));
    wrap.appendChild(h('div', { class: 'kpis' },
      kpi('전체 신청', s.total, `최근 7일 신규 ${s.newThisWeek}건`, '#/applications', true),
      kpi('상담 신청', s.consult, '무료 상담 신청서', '#/applications?type=consult'),
      kpi('외주 신청', s.outsource, '외주 서비스 신청서', '#/applications?type=outsource'),
      kpi('진행 중인 프로젝트', s.inProgress, '계약 완료 · 제작 중 · 검수 중', '#/applications?group=progress'),
      kpi('완료된 프로젝트', s.completed, '납품 완료', '#/applications?status=' + encodeURIComponent('납품 완료'))
    ));

    const max = Math.max(1, ...Object.values(s.byStatus));
    const pipe = h('div', { class: 'pipe' }, META.statuses.map(st => {
      const bar = h('i');
      bar.style.width = (s.byStatus[st] / max * 100) + '%';
      return h('div', { class: 'pipe__row' },
        h('button', { type: 'button', text: st, onclick: () => { location.hash = '#/applications?status=' + encodeURIComponent(st); } }),
        h('div', { class: 'pipe__track' }, bar),
        h('span', { class: 'pipe__n', text: String(s.byStatus[st]) }));
    }));

    const rows = s.recent.map(a => h('tr', { class: 'is-click', onclick: () => openApplication(a.id) },
      h('td', { class: 'nowrap muted', text: fmtDate(a.createdAt) }),
      h('td', null, typeTag(a.type)),
      h('td', { class: 'strong nowrap', text: a.name }),
      h('td', { class: 'nowrap', text: a.program }),
      h('td', null, statusEl(a.status))));
    const recent = h('div', { class: 'tbl-wrap' }, rows.length
      ? h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['접수일', '유형', '성함', '지원사업', '상태'].map(t => h('th', { text: t })))), h('tbody', null, rows))
      : h('p', { class: 'empty', text: '아직 접수된 신청이 없습니다.' }));

    wrap.appendChild(h('div', { class: 'grid2' },
      h('section', { class: 'box' }, h('div', { class: 'box__head' }, h('h2', { text: '최근 신청' }), h('a', { href: '#/applications', text: '전체 보기' })), recent),
      h('section', { class: 'box' }, h('div', { class: 'box__head' }, h('h2', { text: '진행 단계별 현황' })), h('div', { class: 'box__body' }, pipe))
    ));
  }

  /* ---------------- 신청 관리 ---------------- */
  async function viewApplications(main, params) {
    main.appendChild(pageHead('고객 · 신청 관리', '이름, 연락처, 지원사업, 신청 서비스로 검색하고 진행 상태를 관리합니다.'));
    const sel = (name, label, opts, val) => h('select', { class: 'inp', name, 'aria-label': label },
      h('option', { value: '', text: label }), opts.map(([v, t]) => h('option', { value: v, text: t, selected: v === val })));
    const q = h('input', { class: 'inp', name: 'q', type: 'search', placeholder: '이름 · 연락처 · 이메일 · 접수번호 · 아이템명 검색', value: params.get('q') || '' });
    const fType = sel('type', '전체 유형', [['consult', '무료 상담'], ['outsource', '외주 신청']], params.get('type') || '');
    const fProg = sel('program', '전체 지원사업', META.programs.map(p => [p, p]), params.get('program') || '');
    const fSvc = sel('service', '전체 서비스', META.services.map(s => [s.id, s.label]), params.get('service') || '');
    const fStatus = sel('status', '전체 상태', [['__progress', '진행 중 (계약~검수)'], ...META.statuses.map(s => [s, s])], params.get('group') === 'progress' ? '__progress' : (params.get('status') || ''));
    const reset = h('button', { class: 'btn btn--line', type: 'button', text: '초기화' });
    const filters = h('form', { class: 'filters', role: 'search' }, q, fType, fProg, fSvc, fStatus, reset);
    const count = h('p', { class: 'count' });
    const box = h('div', { class: 'tbl-wrap' });
    main.append(filters, count, box);

    let seq = 0;
    async function load() {
      const my = ++seq;
      const sp = new URLSearchParams();
      if (q.value.trim()) sp.set('q', q.value.trim());
      if (fType.value) sp.set('type', fType.value);
      if (fProg.value) sp.set('program', fProg.value);
      if (fSvc.value) sp.set('service', fSvc.value);
      if (fStatus.value && fStatus.value !== '__progress') sp.set('status', fStatus.value);
      let items;
      try { items = (await api('/api/admin/applications?' + sp.toString())).items; } catch (e) { box.textContent = ''; box.appendChild(h('p', { class: 'empty', text: e.message })); return; }
      if (my !== seq) return;
      if (fStatus.value === '__progress') items = items.filter(a => ['계약 완료', '제작 중', '검수 중'].includes(a.status));
      count.textContent = `총 ${items.length}건`;
      box.textContent = '';
      if (!items.length) { box.appendChild(h('p', { class: 'empty', text: '조건에 맞는 신청 내역이 없습니다.' })); return; }
      box.appendChild(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['접수일', '접수번호', '유형', '성함', '연락처', '지원사업 · 라운드', '신청 서비스', '상태'].map(t => h('th', { text: t })))),
        h('tbody', null, items.map(a => h('tr', { class: 'is-click', tabindex: '0', onclick: () => openApplication(a.id, load), onkeydown: e => { if (e.key === 'Enter') openApplication(a.id, load); } },
          h('td', { class: 'nowrap muted', text: fmtDate(a.createdAt) }),
          h('td', { class: 'nowrap muted', text: a.receiptNo }),
          h('td', null, typeTag(a.type)),
          h('td', { class: 'strong nowrap', text: a.name }),
          h('td', { class: 'nowrap', text: a.phone }),
          h('td', { class: 'nowrap' }, a.program, h('br'), h('span', { class: 'muted', text: a.round })),
          h('td', null, h('div', { class: 'svc-chips' }, a.services.map(id => h('span', { class: 'tag', text: svcLabel(id) })))),
          h('td', null, statusEl(a.status))
        )))));
    }
    let t;
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
    [fType, fProg, fSvc, fStatus].forEach(s => s.addEventListener('change', load));
    filters.addEventListener('submit', e => { e.preventDefault(); load(); });
    reset.addEventListener('click', () => { q.value = ''; [fType, fProg, fSvc, fStatus].forEach(s => { s.value = ''; }); load(); });
    load();
  }

  async function openApplication(id, onChange) {
    let data;
    try { data = await api(`/api/admin/applications/${id}`); } catch (e) { toast(e.message, true); return; }
    const a = data.item;
    const body = h('div');
    const changed = () => { onChange && onChange(); };

    // 진행 상태
    const curIdx = META.statuses.indexOf(a.status);
    const stepper = h('div', { class: 'stepper', role: 'group', 'aria-label': '진행 상태' }, META.statuses.map((st, i) => h('button', {
      type: 'button', class: i === curIdx ? 'is-cur' : i < curIdx ? 'is-past' : '', 'aria-pressed': String(i === curIdx), text: st,
      onclick: async () => {
        if (i === curIdx) return;
        try { await api(`/api/admin/applications/${id}`, { method: 'PATCH', body: { status: st } }); toast(`진행 상태를 '${st}'(으)로 변경했습니다.`); changed(); openApplication(id, onChange); }
        catch (e) { toast(e.message, true); }
      }
    })));

    body.appendChild(h('section', { class: 'sec' },
      h('p', { class: 'sec__h' }, h('span', { text: '진행 상태' }), statusEl(a.status)), stepper));

    body.appendChild(h('section', { class: 'sec' },
      h('p', { class: 'sec__h', text: '접수 정보' }),
      h('dl', { class: 'meta' },
        h('div', null, h('dt', { text: '접수번호' }), h('dd', { text: a.receiptNo })),
        h('div', null, h('dt', { text: '유형' }), h('dd', null, typeTag(a.type))),
        h('div', null, h('dt', { text: '접수일' }), h('dd', { text: fmtDate(a.createdAt) })),
        h('div', null, h('dt', { text: '최종 수정' }), h('dd', { text: fmtDate(a.updatedAt) }))),
      h('p', { class: 'consent-info', text: `개인정보 수집·이용 동의 ${a.consentPrivacy ? '완료' : '없음'} (${fmtDate(a.consentAt)}) · 정보 수신 동의 ${a.consentMarketing ? '동의' : '미동의'}` })));

    // 수정 폼
    const fld = (label, el, full, key) => h('label', { class: `f${full ? ' full' : ''}` }, h('span', { text: label }), el, h('em', { class: 'err', 'data-err': key }));
    const inp = (name, val, type = 'text', max) => h('input', { name, type, value: val || '', maxlength: max });
    const select = (name, opts, val, empty) => h('select', { name }, empty ? h('option', { value: '', text: empty }) : null, opts.map(o => h('option', { value: o, text: o, selected: o === val })));
    const svcBox = h('div', { class: 'checks' }, META.services.map(s => h('label', null, h('input', { type: 'checkbox', name: 'services', value: s.id, checked: a.services.includes(s.id) }), s.label)));
    const form = h('form', { class: 'fgrid', novalidate: true },
      fld('성함', inp('name', a.name, 'text', 30), false, 'name'),
      fld('연락처', inp('phone', a.phone, 'tel', 13), false, 'phone'),
      fld('이메일', inp('email', a.email, 'email', 100), false, 'email'),
      fld('참여 지원사업', select('program', META.programs, a.program), false, 'program'),
      fld('진행 라운드', select('round', META.rounds, a.round), false, 'round'),
      fld('지원금 규모', select('grant', META.grants || [], a.grant, '미입력'), false, 'grant'),
      fld('예상 예산', select('budget', META.budgets, a.budget, '미입력'), false, 'budget'),
      h('div', { class: 'f full' }, h('span', { text: '신청 서비스' }), svcBox, h('em', { class: 'err', 'data-err': 'services' })),
      fld('창업 아이템명', inp('item_name', a.item_name, 'text', 60), false, 'item_name'),
      fld('희망 완료 시점', inp('schedule', a.schedule, 'text', 40), false, 'schedule'),
      fld('제작 요구사항', h('textarea', { name: 'requirements', rows: '4', maxlength: '3000', value: a.requirements }), true, 'requirements'),
      fld(a.type === 'consult' ? '상담 내용' : '추가 문의', h('textarea', { name: 'message', rows: '4', maxlength: '2000', value: a.message }), true, 'message'),
      fld('참고 자료 링크', inp('reference_url', a.reference_url, 'url', 300), true, 'reference_url'),
      h('div', { class: 'actions full' },
        h('button', { class: 'btn btn--danger', type: 'button', text: '신청 삭제', onclick: async () => {
          if (!confirm(`${a.name} 님의 신청 내역과 메모를 삭제합니다. 삭제한 정보는 복구할 수 없습니다. 계속할까요?`)) return;
          try { await api(`/api/admin/applications/${id}`, { method: 'DELETE' }); toast('신청 내역을 삭제했습니다.'); closeDrawer(); changed(); if (!onChange) route(); }
          catch (e) { toast(e.message, true); }
        } }),
        h('button', { class: 'btn btn--primary', type: 'submit', text: '변경 사항 저장' }))
    );
    if (a.reference_url) {
      form.querySelector('[name=reference_url]').after(h('a', { href: a.reference_url, target: '_blank', rel: 'noopener noreferrer nofollow', class: 'consent-info', text: '링크 열기 ↗' }));
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      $$('[data-err]', form).forEach(x => { x.textContent = ''; });
      const fd = new FormData(form);
      const payload = {};
      ['name', 'phone', 'email', 'program', 'round', 'grant', 'budget', 'item_name', 'schedule', 'requirements', 'message', 'reference_url'].forEach(k => { payload[k] = fd.get(k) || ''; });
      payload.services = fd.getAll('services');
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try { await api(`/api/admin/applications/${id}`, { method: 'PATCH', body: payload }); toast('고객 정보를 저장했습니다.'); changed(); }
      catch (ex) {
        Object.entries(ex.errors || {}).forEach(([k, v]) => { const el = form.querySelector(`[data-err="${k}"]`); if (el) el.textContent = v; });
        toast(ex.message, true);
      } finally { btn.disabled = false; }
    });
    body.appendChild(h('section', { class: 'sec' }, h('p', { class: 'sec__h', text: '고객 정보 · 신청 내용' }), form));

    // 메모
    const list = h('div', { class: 'notes' });
    const renderNote = n => h('div', { class: 'note' },
      h('div', { class: 'note__meta' }, h('span', { text: `${n.author} · ${fmtDate(n.created_at)}` }),
        h('button', { type: 'button', text: '삭제', onclick: async ev => {
          if (!confirm('메모를 삭제할까요?')) return;
          try { await api(`/api/admin/notes/${n.id}`, { method: 'DELETE' }); ev.target.closest('.note').remove(); toast('메모를 삭제했습니다.'); } catch (e) { toast(e.message, true); }
        } })),
      h('p', { class: 'note__body', text: n.body }));
    data.notes.forEach(n => list.appendChild(renderNote(n)));
    const ta = h('textarea', { class: 'inp', rows: '3', maxlength: '2000', placeholder: '상담 내용, 업체 회신, 다음 할 일 등을 기록하세요.', 'aria-label': '관리자 메모' });
    const add = h('button', { class: 'btn btn--dark', type: 'button', text: '메모 추가', onclick: async () => {
      const v = ta.value.trim(); if (!v) { ta.focus(); return; }
      add.disabled = true;
      try { const r = await api(`/api/admin/applications/${id}/notes`, { method: 'POST', body: { body: v } }); list.prepend(renderNote(r.note)); ta.value = ''; toast('메모를 추가했습니다.'); }
      catch (e) { toast(e.message, true); } finally { add.disabled = false; }
    } });
    body.appendChild(h('section', { class: 'sec' },
      h('p', { class: 'sec__h' }, h('span', { text: '관리자 메모' }), h('span', { text: `${data.notes.length}건` })),
      ta, h('div', { class: 'actions' }, h('span'), add), list));

    openDrawer(`${a.name} 님 · ${a.type === 'consult' ? '무료 상담' : '외주 신청'}`, body);
  }

  /* ---------------- 성공 사례 ---------------- */
  async function viewCases(main) {
    main.appendChild(pageHead('성공 사례', '홈페이지 포트폴리오 영역에 노출되는 사례를 관리합니다.',
      h('button', { class: 'btn btn--primary', type: 'button', text: '사례 등록', onclick: () => editCase(null, reload) })));
    main.appendChild(h('p', { class: 'banner', text: '고객 동의를 받은 실제 진행 사례만 등록해 주세요. 사실과 다른 실적이나 후기는 표시광고법 위반이 될 수 있습니다.' }));
    const box = h('div', { class: 'tbl-wrap' });
    main.appendChild(box);
    async function reload() {
      let items;
      try { items = (await api('/api/admin/cases')).items; } catch (e) { box.textContent = ''; box.appendChild(h('p', { class: 'empty', text: e.message })); return; }
      box.textContent = '';
      if (!items.length) { box.appendChild(h('p', { class: 'empty', text: '등록된 사례가 없습니다. 홈페이지에는 "사례 준비 중" 안내가 표시됩니다.' })); return; }
      box.appendChild(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['사진', '창업 아이템명', '지원사업 · 구분', '최종 성과', '노출', '순서', '수정일'].map(t => h('th', { text: t })))),
        h('tbody', null, items.map(c => h('tr', { class: 'is-click', tabindex: '0', onclick: () => editCase(c, reload), onkeydown: e => { if (e.key === 'Enter') editCase(c, reload); } },
          h('td', null, c.image ? h('img', { class: 'thumb', src: c.image, alt: '' }) : h('span', { class: 'thumb' })),
          h('td', { class: 'strong', text: c.title }),
          h('td', { class: 'nowrap', text: c.program || '-' }),
          h('td', { class: 'ellipsis', text: c.result || '-' }),
          h('td', null, h('span', { class: `pub ${c.published ? 'pub--on' : 'pub--off'}`, text: c.published ? '공개' : '비공개' })),
          h('td', { text: String(c.sort) }),
          h('td', { class: 'nowrap muted', text: fmtDay(c.updatedAt) }))))));
    }
    reload();
  }

  async function resizeImage(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('PNG, JPG, WEBP 이미지만 업로드할 수 있습니다.');
    if (file.size > 20 * 1024 * 1024) throw new Error('20MB 이하의 이미지를 선택해 주세요.');
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  }

  function editCase(c, done) {
    const isNew = !c;
    c = c || { title: '', program: '', image: '', tasks: '', process: '', result: '', published: true, sort: 0 };
    let image = c.image;
    const preview = h('div', { class: 'img-pick__preview' });
    const showPreview = () => { preview.textContent = ''; preview.appendChild(image ? h('img', { src: image, alt: '미리보기' }) : document.createTextNode('사진 없음')); };
    showPreview();
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    const removeBtn = h('button', { class: 'btn btn--line btn--sm', type: 'button', text: '사진 제거', onclick: () => { image = ''; showPreview(); } });
    file.addEventListener('change', async () => {
      const f = file.files[0]; if (!f) return;
      try {
        preview.textContent = '업로드 중...';
        const dataUrl = await resizeImage(f);
        const r = await api('/api/admin/uploads', { method: 'POST', body: { dataUrl } });
        image = r.url; showPreview();
      } catch (e) { toast(e.message, true); showPreview(); }
      file.value = '';
    });
    const fld = (label, el, key, full = true) => h('label', { class: `f${full ? ' full' : ''}` }, h('span', { text: label }), el, h('em', { class: 'err', 'data-err': key }));
    const form = h('form', { class: 'fgrid', novalidate: true },
      fld('창업 아이템명 *', h('input', { name: 'title', value: c.title, maxlength: '80', required: true }), 'title', false),
      fld('지원사업 · 구분', h('input', { name: 'program', value: c.program, maxlength: '60', placeholder: 'ex) 모두의창업 로컬트랙 · 파이널 라운드' }), 'program', false),
      h('div', { class: 'f full' }, h('span', { text: '제품 사진' }), h('div', { class: 'img-pick' }, preview, h('div', null, file, h('p', { class: 'consent-info', text: 'PNG · JPG · WEBP, 긴 변 1600px로 자동 조정됩니다.' }), removeBtn)), h('em', { class: 'err', 'data-err': 'image' })),
      fld('지원 업무', h('textarea', { name: 'tasks', rows: '3', maxlength: '1000', value: c.tasks, placeholder: 'ex) 제품 디자인 · 시제품 제작 외주 매칭, 집행 서류 작성' }), 'tasks'),
      fld('진행 과정', h('textarea', { name: 'process', rows: '4', maxlength: '2000', value: c.process, placeholder: '단계별 진행 내용을 적어 주세요.' }), 'process'),
      fld('최종 성과', h('textarea', { name: 'result', rows: '2', maxlength: '1000', value: c.result, placeholder: 'ex) 로컬트랙 파이널 라운드 진출' }), 'result'),
      h('div', { class: 'f' }, h('span', { text: '노출' }), h('label', { class: 'switch' }, h('input', { type: 'checkbox', name: 'published', checked: c.published }), '홈페이지에 공개')),
      fld('정렬 순서 (작을수록 앞)', h('input', { name: 'sort', type: 'number', value: String(c.sort), min: '-9999', max: '9999' }), 'sort', false),
      h('div', { class: 'actions full' },
        isNew ? h('span') : h('button', { class: 'btn btn--danger', type: 'button', text: '사례 삭제', onclick: async () => {
          if (!confirm(`'${c.title}' 사례를 삭제할까요? 사진도 함께 삭제됩니다.`)) return;
          try { await api(`/api/admin/cases/${c.id}`, { method: 'DELETE' }); toast('사례를 삭제했습니다.'); closeDrawer(); done(); } catch (e) { toast(e.message, true); }
        } }),
        h('button', { class: 'btn btn--primary', type: 'submit', text: isNew ? '등록' : '저장' })));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      $$('[data-err]', form).forEach(x => { x.textContent = ''; });
      const fd = new FormData(form);
      const payload = { title: fd.get('title'), program: fd.get('program'), tasks: fd.get('tasks'), process: fd.get('process'), result: fd.get('result'),
        image, published: form.published.checked, sort: parseInt(fd.get('sort'), 10) || 0 };
      if (!String(payload.title).trim()) { form.querySelector('[data-err=title]').textContent = '창업 아이템명을 입력해 주세요.'; return; }
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api(isNew ? '/api/admin/cases' : `/api/admin/cases/${c.id}`, { method: isNew ? 'POST' : 'PATCH', body: payload });
        toast(isNew ? '사례를 등록했습니다.' : '사례를 저장했습니다.'); closeDrawer(); done();
      } catch (ex) {
        Object.entries(ex.errors || {}).forEach(([k, v]) => { const el = form.querySelector(`[data-err="${k}"]`); if (el) el.textContent = v; });
        toast(ex.message, true);
      } finally { btn.disabled = false; }
    });
    openDrawer(isNew ? '성공 사례 등록' : '성공 사례 수정', form);
  }

  /* ---------------- FAQ ---------------- */
  async function viewFaqs(main) {
    main.appendChild(pageHead('FAQ', '홈페이지 자주 묻는 질문을 관리합니다.',
      h('button', { class: 'btn btn--primary', type: 'button', text: 'FAQ 등록', onclick: () => editFaq(null, reload) })));
    const box = h('div', { class: 'tbl-wrap' });
    main.appendChild(box);
    async function reload() {
      let items;
      try { items = (await api('/api/admin/faqs')).items; } catch (e) { box.textContent = ''; box.appendChild(h('p', { class: 'empty', text: e.message })); return; }
      box.textContent = '';
      if (!items.length) { box.appendChild(h('p', { class: 'empty', text: '등록된 FAQ가 없습니다.' })); return; }
      box.appendChild(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['순서', '질문', '답변', '노출'].map(t => h('th', { text: t })))),
        h('tbody', null, items.map(f => h('tr', { class: 'is-click', tabindex: '0', onclick: () => editFaq(f, reload), onkeydown: e => { if (e.key === 'Enter') editFaq(f, reload); } },
          h('td', { class: 'muted', text: String(f.sort) }),
          h('td', { class: 'strong', text: f.question }),
          h('td', { class: 'ellipsis muted', text: f.answer }),
          h('td', null, h('span', { class: `pub ${f.published ? 'pub--on' : 'pub--off'}`, text: f.published ? '공개' : '비공개' })))))));
    }
    reload();
  }

  function editFaq(f, done) {
    const isNew = !f;
    f = f || { question: '', answer: '', published: true, sort: 100 };
    const form = h('form', { class: 'fgrid', novalidate: true },
      h('label', { class: 'f full' }, h('span', { text: '질문 *' }), h('input', { name: 'question', value: f.question, maxlength: '200' }), h('em', { class: 'err', 'data-err': 'question' })),
      h('label', { class: 'f full' }, h('span', { text: '답변 *' }), h('textarea', { name: 'answer', rows: '8', maxlength: '3000', value: f.answer }), h('em', { class: 'err', 'data-err': 'answer' })),
      h('div', { class: 'f' }, h('span', { text: '노출' }), h('label', { class: 'switch' }, h('input', { type: 'checkbox', name: 'published', checked: f.published }), '홈페이지에 공개')),
      h('label', { class: 'f' }, h('span', { text: '정렬 순서 (작을수록 위)' }), h('input', { name: 'sort', type: 'number', value: String(f.sort) })),
      h('div', { class: 'actions full' },
        isNew ? h('span') : h('button', { class: 'btn btn--danger', type: 'button', text: 'FAQ 삭제', onclick: async () => {
          if (!confirm('이 질문을 삭제할까요?')) return;
          try { await api(`/api/admin/faqs/${f.id}`, { method: 'DELETE' }); toast('FAQ를 삭제했습니다.'); closeDrawer(); done(); } catch (e) { toast(e.message, true); }
        } }),
        h('button', { class: 'btn btn--primary', type: 'submit', text: isNew ? '등록' : '저장' })));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      $$('[data-err]', form).forEach(x => { x.textContent = ''; });
      const payload = { question: form.question.value, answer: form.answer.value, published: form.published.checked, sort: parseInt(form.sort.value, 10) || 0 };
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api(isNew ? '/api/admin/faqs' : `/api/admin/faqs/${f.id}`, { method: isNew ? 'POST' : 'PATCH', body: payload });
        toast(isNew ? 'FAQ를 등록했습니다.' : 'FAQ를 저장했습니다.'); closeDrawer(); done();
      } catch (ex) {
        Object.entries(ex.errors || {}).forEach(([k, v]) => { const el = form.querySelector(`[data-err="${k}"]`); if (el) el.textContent = v; });
        toast(ex.message, true);
      } finally { btn.disabled = false; }
    });
    openDrawer(isNew ? 'FAQ 등록' : 'FAQ 수정', form);
  }

  /* ---------------- 계정 ---------------- */
  function viewAccount(main) {
    main.appendChild(pageHead('계정 설정', `${ME.username} 계정의 비밀번호를 변경합니다. 변경하면 다른 기기의 로그인은 모두 해제됩니다.`));
    const form = h('form', { class: 'box box__body', novalidate: true },
      h('label', { class: 'f' }, h('span', { text: '현재 비밀번호' }), h('input', { name: 'current', type: 'password', autocomplete: 'current-password' })),
      h('label', { class: 'f' }, h('span', { text: '새 비밀번호 (10자 이상, 영문+숫자)' }), h('input', { name: 'next', type: 'password', autocomplete: 'new-password' })),
      h('label', { class: 'f' }, h('span', { text: '새 비밀번호 확인' }), h('input', { name: 'confirm', type: 'password', autocomplete: 'new-password' })),
      h('p', { class: 'pw-err auth__err', role: 'alert' }),
      h('button', { class: 'btn btn--primary', type: 'submit', text: '비밀번호 변경' }));
    form.style.maxWidth = '480px';
    main.appendChild(form);
    bindPwForm(form);
  }

  boot();
})();
