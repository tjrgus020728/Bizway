/* BizWay 홈페이지 */
(function () {
  'use strict';
  const BW = window.BW;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVC_ICON = { 'product-design': 'ic-design', prototype: 'ic-proto', '3d-design': 'ic-3d', package: 'ic-package', web: 'ic-web', documents: 'ic-doc-check' };
  function icon(id, cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    if (cls) svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  /* ---------------- 네비게이션 ---------------- */
  const nav = $('#nav');
  const hero = $('.hero');
  function updateNav() {
    const limit = hero ? hero.offsetHeight - nav.offsetHeight - 10 : 0;
    nav.classList.toggle('is-solid', window.scrollY > limit);
  }
  window.addEventListener('scroll', updateNav, { passive: true });
  window.addEventListener('resize', updateNav);
  updateNav();

  const toggle = $('.nav__toggle');
  const mmenu = $('#mobile-menu');
  function setMenu(open) {
    mmenu.hidden = !open;
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  }
  toggle.addEventListener('click', () => setMenu(mmenu.hidden));
  mmenu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  window.addEventListener('resize', () => { if (window.innerWidth > 1024 && !mmenu.hidden) setMenu(false); });

  // 현재 섹션 표시
  const links = $$('.nav__menu a');
  // 메뉴에 없는 구간(히어로·상담·FAQ)에 들어가면 표시를 지운다
  const sections = $$('main > section[id]');
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const key = '#' + (en.target.dataset.nav || en.target.id);
        links.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === key));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(s => spy.observe(s));
  }

  /* ---------------- 등장 애니메이션 ---------------- */
  // .js가 붙어야만 .reveal을 숨긴다. 스크립트가 실패하면 내용은 그대로 보인다.
  document.documentElement.classList.add('js');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const t = en.target;
        const sibs = t.parentElement ? $$(':scope > .reveal', t.parentElement) : [];
        const idx = Math.max(0, sibs.indexOf(t));
        t.style.transitionDelay = `${Math.min(idx, 4) * 90}ms`;
        t.classList.add('is-in');
        io.unobserve(t);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    $$('.reveal').forEach(n => io.observe(n));
  } else {
    $$('.reveal').forEach(n => n.classList.add('is-in'));
  }

  /* ---------------- 히어로 웨이브 ---------------- */
  const canvas = $('#wave');
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, raf = 0, visible = true;
    const N = 54;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      const step = Math.max(6, Math.round(w / 220));
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1);
        const center = 1 - Math.abs(k - 0.5) * 2;
        ctx.beginPath();
        for (let x = -step; x <= w + step; x += step) {
          const nx = x / w;
          const y = h * (0.74 - 0.42 * nx)
            + Math.sin(nx * 3.1 + t * 0.00022 + k * 1.8) * h * 0.11
            + Math.sin(nx * 6.4 - t * 0.00031 + k * 3.2) * h * 0.035
            + (k - 0.5) * h * (0.16 + 0.1 * Math.sin(nx * 2.2 + t * 0.00018));
          if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${Math.round(70 + 40 * k)}, ${Math.round(104 + 30 * k)}, 214, ${0.05 + 0.16 * center})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    function loop(t) { draw(t); raf = visible ? requestAnimationFrame(loop) : 0; }
    resize();
    window.addEventListener('resize', () => { resize(); if (reduceMotion) draw(8000); });
    if (reduceMotion) draw(8000);
    else {
      raf = requestAnimationFrame(loop);
      new IntersectionObserver(([en]) => {
        visible = en.isIntersecting;
        if (visible && !raf) raf = requestAnimationFrame(loop);
      }).observe(canvas);
      document.addEventListener('visibilitychange', () => {
        visible = !document.hidden;
        if (visible && !raf) raf = requestAnimationFrame(loop);
      });
    }
  }

  /* ---------------- 제작 프로세스 탭 ---------------- */
  const SIDE = ['대시보드', '제작 상담', '견적·계약', '디자인·제작', '검수·수정', '최종 납품'];
  const ck = (on, t) => `<span class="mock__ck${on ? ' is-on' : ''}">${t}</span>`;
  const STEPS = [
    {
      name: '제작 상담',
      title: '만들고 싶은 결과물을<br>알려주세요.',
      desc: '아이디어와 제작 목적, 참고 자료, 예산과 일정을 확인하고 제작 가능성과 진행 방향을 검토합니다.',
      points: ['아이디어 · 제작 목적 확인', '참고 자료 · 예산 · 일정 확인', '제작 가능성 · 진행 방향 검토'],
      main: `
        <div class="mock__top"><p class="mock__h">제작 문의 내역</p><span class="mock__tag">신규 문의</span></div>
        <dl class="mock__panel">
          <div class="mock__row"><dt>창업 아이템</dt><dd>휴대용 공기질 측정기</dd></div>
          <div class="mock__row"><dt>제작 목적</dt><dd>2라운드 평가용 외형 시제품</dd></div>
          <div class="mock__row"><dt>지원사업</dt><dd>모두의창업 · 1라운드</dd></div>
          <div class="mock__row"><dt>희망 제작 분야</dt><dd class="mock__chips"><span class="mock__tag mock__tag--gray">제품 디자인</span><span class="mock__tag mock__tag--gray">3D 설계</span><span class="mock__tag mock__tag--gray">시제품 제작</span></dd></div>
        </dl>
        <p class="mock__msg mock__msg--in">이번 라운드 안에 디자인과 시제품까지 마무리하고 싶어요.</p>
        <p class="mock__msg">집행 마감일을 기준으로 제작 일정을 역산해 가능한 범위를 정리해 드릴게요.</p>`
    },
    {
      name: '견적 및 계약',
      title: '제작 범위와 조건을<br>확정합니다.',
      desc: '작업 범위, 제작 방식, 비용, 납품 일정, 수정 횟수와 최종 산출물을 명확히 정한 후 계약을 진행합니다.',
      points: ['작업 범위 · 제작 방식 확정', '비용 · 납품 일정 · 수정 횟수 명시', '최종 산출물 정의 후 계약'],
      main: `
        <div class="mock__top"><p class="mock__h">견적 · 계약 검토</p><span class="mock__tag">계약 검토</span></div>
        <div class="mock__grid2">
          <div class="mock__panel">
            <table class="mock__table">
              <thead><tr><th>견적 항목</th><th>금액</th></tr></thead>
              <tbody>
                <tr><td>제품 디자인</td><td>₩2,400,000</td></tr>
                <tr><td>3D 모델링</td><td>₩1,200,000</td></tr>
                <tr><td>시제품 출력 2EA</td><td>₩1,200,000</td></tr>
                <tr class="is-pick"><td>합계</td><td>₩4,800,000</td></tr>
              </tbody>
            </table>
          </div>
          <div class="mock__panel">
            <p class="mock__muted">계약서 체크리스트</p>
            <ul class="mock__check">
              <li>${ck(true, '작업 범위 · 제작 방식')}</li>
              <li>${ck(true, '납품 일정 · 지체 조건')}</li>
              <li>${ck(true, '수정 횟수 3회')}</li>
              <li>${ck(true, '최종 산출물 · 검수 기준')}</li>
              <li>${ck(false, '대금 지급 조건')}<span class="mock__tag mock__tag--gray">확인 중</span></li>
            </ul>
          </div>
        </div>
        <div class="mock__foot"><span class="mock__btn">계약서 확정</span></div>`
    },
    {
      name: '디자인 및 제작',
      title: '본격적인 제작을<br>시작합니다.',
      desc: '확정된 기획과 제작 사양을 바탕으로 디자인, 설계, 제작 및 개발을 진행합니다.',
      points: ['확정 사양 기준 제작', '일정별 진행 현황 공유', '디자인 · 설계 · 제작 · 개발'],
      main: `
        <div class="mock__top"><p class="mock__h">제작 일정</p><span class="mock__tag">제작 중 · 58%</span></div>
        <div class="mock__panel mock__gantt">
          <div class="mock__g"><span>컨셉 디자인</span><div class="mock__g-track"><i class="is-done" data-l="0" data-w="24"></i></div><span class="mock__muted">완료</span></div>
          <div class="mock__g"><span>디자인 확정</span><div class="mock__g-track"><i class="is-done" data-l="20" data-w="24"></i></div><span class="mock__muted">완료</span></div>
          <div class="mock__g"><span>3D 모델링</span><div class="mock__g-track"><i data-l="40" data-w="30"></i></div><span>진행</span></div>
          <div class="mock__g"><span>시제품 출력</span><div class="mock__g-track"><i class="is-wait" data-l="66" data-w="20"></i></div><span class="mock__muted">대기</span></div>
          <div class="mock__g"><span>최종 검수</span><div class="mock__g-track"><i class="is-wait" data-l="84" data-w="16"></i></div><span class="mock__muted">대기</span></div>
        </div>
        <div class="mock__panel"><dl>
          <div class="mock__row"><dt>제작 사양</dt><dd>외형 디자인 확정안 · 3D 모델링 기준</dd></div>
          <div class="mock__row"><dt>다음 일정</dt><dd>3D 모델링 1차 공유</dd></div>
        </dl></div>`
    },
    {
      name: '중간 검수 및 수정',
      title: '제작 과정을 공유하고<br>완성도를 높입니다.',
      desc: '중간 결과물을 공유하고 고객의 피드백을 반영하여 계약 범위 내에서 수정과 보완을 진행합니다.',
      points: ['중간 결과물 공유', '피드백 반영 · 수정', '계약 범위 내 보완'],
      main: `
        <div class="mock__top"><p class="mock__h">중간 검수 · 수정 요청</p><span class="mock__tag">수정 2 / 3회</span></div>
        <div class="mock__panel">
          <p class="mock__muted">2차 시안 공유</p>
          <ul class="mock__check">
            <li>${ck(true, '버튼 위치 하단으로 이동')}<span class="mock__tag mock__tag--mint">반영 완료</span></li>
            <li>${ck(true, '상단 곡률 완만하게 조정')}<span class="mock__tag mock__tag--mint">반영 완료</span></li>
            <li>${ck(false, '컬러 2안 추가 비교')}<span class="mock__tag">반영 중</span></li>
          </ul>
        </div>
        <p class="mock__msg mock__msg--in">2차 시안 좋아요. 컬러만 한 가지 더 비교해 보고 싶어요.</p>
        <p class="mock__msg">계약된 수정 범위 안에서 컬러 2안을 추가해 공유드릴게요.</p>`
    },
    {
      name: '최종 납품',
      title: '완성된 결과물을<br>전달합니다.',
      desc: '최종 검수를 마친 결과물과 계약상 제공되는 원본 파일, 거래 및 검수 관련 증빙자료를 전달합니다.',
      points: ['최종 검수 완료', '결과물 · 원본 파일 전달', '거래 · 검수 증빙자료 전달'],
      main: `
        <div class="mock__top"><p class="mock__h">최종 납품</p><span class="mock__tag mock__tag--mint">납품 완료</span></div>
        <div class="mock__grid2">
          <div class="mock__panel">
            <p class="mock__muted">납품 결과물</p>
            <p class="mock__big">검수 통과</p>
            <dl>
              <div class="mock__row"><dt>디자인</dt><dd>렌더링 12컷</dd></div>
              <div class="mock__row"><dt>설계</dt><dd>3D 원본 파일</dd></div>
              <div class="mock__row"><dt>시제품</dt><dd>2EA</dd></div>
            </dl>
          </div>
          <div class="mock__panel">
            <p class="mock__muted">증빙자료</p>
            <ul class="mock__check">
              <li>${ck(true, '계약서')}<span class="mock__tag mock__tag--mint">완료</span></li>
              <li>${ck(true, '세금계산서')}<span class="mock__tag mock__tag--mint">완료</span></li>
              <li>${ck(true, '거래명세서')}<span class="mock__tag mock__tag--mint">완료</span></li>
              <li>${ck(true, '검수확인서')}<span class="mock__tag mock__tag--mint">완료</span></li>
            </ul>
          </div>
        </div>
        <p class="mock__muted">제출 서류와 양식은 해당 지원사업의 지침을 기준으로 확인합니다.</p>`
    }
  ];

  const tabs = $$('.ptab');
  const tablist = $('.ptabs');
  const panel = $('#ppanel');
  if (tabs.length && panel) {
    const TAB_MS = 7000;
    let cur = 0, timer = 0, startedAt = 0, remaining = TAB_MS, paused = false, userPicked = false;
    tablist.style.setProperty('--tab-dur', `${TAB_MS}ms`);

    function render(i) {
      const s = STEPS[i];
      $('#p-step').textContent = `STEP ${String(i + 1).padStart(2, '0')} · ${s.name}`;
      $('#p-title').innerHTML = s.title; // 상수 문자열
      $('#p-desc').textContent = s.desc;
      const ul = $('#p-points'); ul.textContent = '';
      s.points.forEach(p => ul.appendChild(BW.el('li', { text: p })));
      const cta = $('#p-cta');
      cta.textContent = i === 0 ? '제작 상담 신청하기' : '무료 견적 받기';
      cta.appendChild(icon('ic-arrow', 'arr'));
      cta.setAttribute('href', '#consult');
      const side = SIDE.map((n, k) => `<span class="mock__nav${k === i + 1 ? ' is-on' : ''}">${n}</span>`).join('');
      $('#p-visual').innerHTML = `<div class="mock__side"><span class="mock__side-logo"><svg aria-hidden="true"><use href="#bw-mark"/></svg><span class="wm"><span class="wm__a">Biz</span><span class="wm__b">Way</span></span></span>${side}</div><div class="mock__main">${s.main}</div>`;
      $$('#p-visual [data-w]').forEach(n => { n.style.width = n.dataset.w + '%'; });
      $$('#p-visual [data-l]').forEach(n => { n.style.left = n.dataset.l + '%'; });
      panel.setAttribute('aria-labelledby', `ptab-${i}`);
    }

    function select(i, { focus = false, fromUser = false } = {}) {
      cur = (i + STEPS.length) % STEPS.length;
      tabs.forEach((t, k) => {
        const on = k === cur;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        // 진행 막대 애니메이션 재시작
        const bar = t.querySelector('.ptab__bar i');
        bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      });
      if (focus) tabs[cur].focus();
      if (window.innerWidth <= 760) tabs[cur].scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      if (reduceMotion) render(cur);
      else {
        panel.classList.add('is-switching');
        setTimeout(() => { render(cur); requestAnimationFrame(() => panel.classList.remove('is-switching')); }, 220);
      }
      if (fromUser) userPicked = true;
      schedule(TAB_MS);
    }

    function schedule(ms) {
      clearTimeout(timer);
      if (reduceMotion) { tablist.classList.add('is-static'); return; }
      remaining = ms; startedAt = Date.now();
      if (!paused) timer = setTimeout(() => select(cur + 1), ms);
    }
    function pause() {
      if (paused) return; paused = true; tablist.classList.add('is-paused');
      clearTimeout(timer); remaining -= Date.now() - startedAt;
    }
    function resume() {
      if (!paused) return; paused = false; tablist.classList.remove('is-paused');
      startedAt = Date.now(); timer = setTimeout(() => select(cur + 1), Math.max(remaining, 300));
    }

    tabs.forEach((t, k) => t.addEventListener('click', () => select(k, { fromUser: true })));
    tablist.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); select(cur + 1, { focus: true, fromUser: true }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); select(cur - 1, { focus: true, fromUser: true }); }
      if (e.key === 'Home') { e.preventDefault(); select(0, { focus: true, fromUser: true }); }
      if (e.key === 'End') { e.preventDefault(); select(STEPS.length - 1, { focus: true, fromUser: true }); }
    });
    $('#process').addEventListener('mouseenter', pause);
    $('#process').addEventListener('mouseleave', resume);
    $('#process').addEventListener('focusin', pause);
    // 화면 밖에서는 자동 전환을 멈춘다
    new IntersectionObserver(([en]) => { if (en.isIntersecting) resume(); else pause(); }, { threshold: 0.25 }).observe(panel);
    paused = true;
    tablist.classList.add('is-paused');
    render(0);
    schedule(TAB_MS);
    void userPicked;
  }

  /* ---------------- 제작 포트폴리오 ---------------- */
  // 데이터는 assets/portfolio.json 한 곳에서 관리한다 (화면 코드와 분리).
  // 공개할 프로젝트가 없으면 메뉴·섹션을 숨기고, 히어로 두 번째 버튼은 '제작 분야 살펴보기'를 유지한다.
  const CATS = [
    { id: 'all', label: '전체' },
    { id: 'product-design', label: '제품 디자인' },
    { id: 'prototype', label: '시제품 제작' },
    { id: '3d-design', label: '3D 설계' },
    { id: 'package', label: '패키지 제작' },
    { id: 'web', label: '웹 개발' }
  ];
  const KIND = { client: '고객 프로젝트', self: '자체 제작 프로젝트', collab: '협업 프로젝트' };
  const catLabel = id => (CATS.find(c => c.id === id) || {}).label || '';
  // 공개 조건: 제목·분야·프로젝트 유형이 있고 published가 false가 아닌 항목
  const isPublic = p => p && p.published !== false && p.title && CATS.some(c => c.id === p.category && c.id !== 'all') && KIND[p.kind];
  const list = v => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);

  function pfoCard(p, onOpen) {
    const body = [
      BW.el('p', { class: 'pfo-card__meta' }, [
        BW.el('span', { class: 'pfo-card__cat', text: catLabel(p.category) }),
        BW.el('span', { class: 'pfo-card__kind', text: KIND[p.kind] })
      ]),
      BW.el('h3', { class: 'pfo-card__title', text: p.title })
    ];
    if (p.summary) body.push(BW.el('p', { class: 'pfo-card__desc', text: p.summary }));
    const facts = [['제작 기간', p.period], ['제작 범위', list(p.scope).join(', ')], ['납품물', list(p.deliverables).join(', ')]]
      .filter(r => r[1]).map(([k, v]) => BW.el('div', null, [BW.el('dt', { text: k }), BW.el('dd', { text: v })]));
    if (facts.length) body.push(BW.el('dl', { class: 'pfo-card__facts' }, facts));
    body.push(BW.el('span', { class: 'pfo-card__more' }, ['자세히 보기', icon('ic-arrow', 'arr')]));
    const media = p.image
      ? BW.el('span', { class: 'pfo-card__img' }, [BW.el('img', { src: p.image, alt: `${p.title} 대표 이미지`, loading: 'lazy' })])
      : BW.el('span', { class: 'pfo-card__img pfo-card__img--icon', 'aria-hidden': 'true' }, [icon(SVC_ICON[p.category] || 'ic-design')]);
    const btn = BW.el('button', { class: 'pfo-card', type: 'button', 'data-open': 'pfo-modal', 'aria-haspopup': 'dialog' }, [media, BW.el('span', { class: 'pfo-card__body' }, body)]);
    btn.addEventListener('click', () => onOpen(p));
    return BW.el('li', { 'data-cat': p.category }, [btn]);
  }

  function pfoDetail(p) {
    const box = $('#pfo-modal-body');
    box.textContent = '';
    box.appendChild(BW.el('p', { class: 'pfo-d__meta' }, [
      BW.el('span', { class: 'pfo-card__cat', text: catLabel(p.category) }),
      BW.el('span', { class: 'pfo-card__kind', text: KIND[p.kind] })
    ]));
    box.appendChild(BW.el('h3', { id: 'pfo-m-title', class: 'pfo-d__title', text: p.title }));
    list(p.images && p.images.length ? p.images : p.image).forEach((src, i) => {
      box.appendChild(BW.el('figure', { class: 'pfo-d__img' }, [BW.el('img', { src, alt: `${p.title} 이미지 ${i + 1}`, loading: 'lazy' })]));
    });
    const facts = [['제작 기간', p.period], ['주요 제작 범위', list(p.scope).join(', ')], ['최종 납품물', list(p.deliverables).join(', ')]]
      .filter(r => r[1]).map(([k, v]) => BW.el('div', null, [BW.el('dt', { text: k }), BW.el('dd', { text: v })]));
    if (facts.length) box.appendChild(BW.el('dl', { class: 'pfo-d__facts' }, facts));
    [['프로젝트 개요', p.overview || p.summary], ['제작 목적', p.purpose], ['디자인 및 설계 과정', p.design], ['제작 과정', p.production], ['최종 결과물', p.result], ['비즈웨이 담당 범위', p.role]]
      .filter(r => r[1]).forEach(([k, v]) => {
        box.appendChild(BW.el('h4', { class: 'pfo-d__h', text: k }));
        box.appendChild(BW.el('p', { class: 'pfo-d__p', text: v }));
      });
    const svc = p.category ? `apply.html?service=${encodeURIComponent(p.category)}` : 'apply.html';
    box.appendChild(BW.el('a', { class: 'btn btn--primary btn--block btn--lg pfo-d__cta', href: svc }, ['이 분야 제작 문의하기', icon('ic-arrow', 'arr')]));
  }

  function renderPortfolio(items) {
    const shown = (items || []).filter(isPublic);
    const sec = $('#portfolio');
    if (!sec) return;
    sec.hidden = shown.length === 0;
    $$('[data-portfolio-link]').forEach(a => { a.hidden = shown.length === 0; });
    if (!shown.length) return;
    // 공개 사례가 생기면 히어로 두 번째 버튼을 '제작 사례 보기'로 바꾼다
    const h2 = $('#hero-2nd');
    if (h2) { h2.setAttribute('href', '#portfolio'); h2.querySelector('span').textContent = '제작 사례 보기'; }
    const grid = $('#pfo-list');
    const empty = $('#pfo-empty');
    grid.textContent = '';
    shown.forEach(p => grid.appendChild(pfoCard(p, pfoDetail)));
    const filter = $('#pfo-filter');
    filter.textContent = '';
    CATS.forEach((c, i) => {
      const n = c.id === 'all' ? shown.length : shown.filter(p => p.category === c.id).length;
      const b = BW.el('button', { class: 'pfo-filter__b', type: 'button', 'aria-pressed': String(i === 0) }, [c.label, BW.el('span', { text: String(n) })]);
      b.addEventListener('click', () => {
        $$('.pfo-filter__b', filter).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        let visible = 0;
        $$('#pfo-list > li').forEach(li => { const on = c.id === 'all' || li.dataset.cat === c.id; li.hidden = !on; if (on) visible++; });
        empty.hidden = visible > 0;
      });
      filter.appendChild(b);
    });
  }
  fetch('assets/portfolio.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : { items: [] }))
    .then(d => renderPortfolio(d.items))
    .catch(() => renderPortfolio([]));

  /* ---------------- 라운드별 견적 문의 버튼 → 견적 문의 폼 자동 선택 ---------------- */
  // 비어 있는 칸만 채운다. 이미 고른 값은 덮어쓰지 않는다.
  function preset(sel, value) {
    if (!sel || sel.value) return;
    if (!Array.from(sel.options).some(o => o.value === value)) return;
    sel.value = value;
    const f = sel.closest('.field');
    if (f && f.classList.contains('has-error')) { f.classList.remove('has-error'); const p = f.querySelector('.field__err'); if (p) p.textContent = ''; }
  }
  $$('[data-round]').forEach(btn => btn.addEventListener('click', () => {
    const fill = () => { preset($('#c-program'), '모두의창업'); preset($('#c-round'), btn.dataset.round); };
    fill();
    BW.meta().then(fill); // 선택지를 아직 못 불러왔으면 불러온 뒤 다시 적용
  }));

  /* ---------------- 모바일 하단 고정 견적 문의 버튼 ---------------- */
  const mcta = $('#mcta');
  if (mcta && hero && 'IntersectionObserver' in window) {
    let pastHero = false, atConsult = false;
    const sync = () => mcta.classList.toggle('is-on', pastHero && !atConsult);
    new IntersectionObserver(([en]) => { pastHero = !en.isIntersecting; sync(); }, { threshold: 0.35 }).observe(hero);
    new IntersectionObserver(([en]) => { atConsult = en.isIntersecting; sync(); }, { rootMargin: '0px 0px -10% 0px' }).observe($('#consult'));
    // 입력 중(모바일 키보드가 올라온 상태)에는 버튼을 숨긴다
    document.addEventListener('focusin', e => { if (e.target.matches('input, select, textarea')) mcta.hidden = true; });
    document.addEventListener('focusout', () => { mcta.hidden = false; });
  }

  /* ---------------- 진행 사례 (옆으로 흐르는 띠) ---------------- */
  // 서버가 있으면 관리자에서 공개한 사례, 없으면 assets/defaults.json의 cases를 쓴다.
  // placeholder: true 인 사례는 내용 없이 형식만 보여 준다.
  function caseCard(c, n, hidden) {
    const empty = !!c.placeholder;
    const no = `사례 ${String(n).padStart(2, '0')}`;
    const img = c.image
      ? BW.el('div', { class: 'case__img' }, [BW.el('img', { src: c.image, alt: hidden ? '' : `${c.title} 사진`, loading: 'lazy' })])
      : BW.el('div', { class: 'case__img case__img--empty' }, [BW.el('span', { text: no })]);
    const rows = [['지원 업무', c.tasks], ['진행 과정', c.process], ['결과', c.result, 'is-result']]
      .filter(r => r[1] || (empty && r[0] !== '진행 과정'))
      .map(([k, v, cls]) => BW.el('div', { class: cls || '' }, [BW.el('dt', { text: k }), BW.el('dd', { text: v || '내용 준비 중' })]));
    const attrs = { class: 'case' + (empty ? ' case--empty' : '') };
    if (hidden) { attrs['aria-hidden'] = 'true'; }
    const card = BW.el('article', attrs, [
      img,
      BW.el('p', { class: 'case__tag', text: c.program || '지원사업 · 라운드' }),
      BW.el('h3', { class: 'case__title', text: c.title || '아이템 이름' }),
      BW.el('dl', { class: 'case__dl' }, rows)
    ]);
    if (hidden) card.querySelectorAll('a, button').forEach(n => { n.tabIndex = -1; });
    return card;
  }
  function renderCases(items) {
    const flow = $('#pf-flow');
    const box = $('#pf-list');
    box.textContent = '';
    const show = items.length > 0;
    $('#pf').hidden = !show;
    flow.hidden = !show;
    if (!show) return;
    items.forEach((c, i) => box.appendChild(caseCard(c, i + 1, false)));
    // 끊김 없이 이어지도록 한 벌 더 붙인다 (보조기기에는 숨김)
    const loop = !reduceMotion && items.length > 1;
    flow.classList.toggle('is-static', !loop);
    if (loop) {
      items.forEach((c, i) => box.appendChild(caseCard(c, i + 1, true)));
      box.style.setProperty('--flow-dur', `${Math.max(24, items.length * 8)}s`);
    }
  }
  BW.api('/api/cases')
    .then(d => renderCases(d.items || []))
    .catch(async () => { const d = await BW.defaults(); renderCases((d && d.cases) || []); });

  /* ---------------- FAQ ---------------- */
  function renderFaq(items) {
    const box = $('#faq-list');
    box.textContent = '';
    items.forEach((f, i) => {
      const id = `faq-a-${i}`;
      const btn = BW.el('button', { class: 'faq__q', type: 'button', 'aria-expanded': 'false', 'aria-controls': id, text: f.question });
      const ans = BW.el('div', { class: 'faq__a', id, role: 'region' }, [BW.el('div', null, [BW.el('p', { text: f.answer })])]);
      const item = BW.el('div', { class: 'faq__item' }, [btn, ans]);
      btn.addEventListener('click', () => {
        const open = !item.classList.contains('is-open');
        item.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', String(open));
      });
      box.appendChild(item);
    });
  }
  BW.api('/api/faqs').then(d => renderFaq(d.items || [])).catch(async () => {
    const d = await BW.defaults();
    if (d && d.faqs) renderFaq(d.faqs);
    else $('#faq-list').appendChild(BW.el('p', { text: '질문 목록을 불러오지 못했습니다. 새로고침해 주세요.' }));
  });

  /* ---------------- 무료 제작 견적 문의 ---------------- */
  const form = $('#consult-form');
  const done = $('#consult-done');
  if (form) {
    BW.fillOptions(form);
    BW.bindPhone($('#c-phone'));
    BW.bindCounters(form);
    BW.bindModals();
    const msg = $('#consult-msg');
    const defaultMsg = msg.textContent;
    form.addEventListener('input', e => {
      const f = e.target.closest('.field');
      if (f && f.classList.contains('has-error')) { f.classList.remove('has-error'); const p = f.querySelector('.field__err'); if (p) p.textContent = ''; }
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      BW.clearErrors(form);
      msg.classList.remove('is-error'); msg.textContent = defaultMsg;
      const data = BW.collect(form);
      data.type = 'consult';
      const errors = BW.validateBasics(data, ['name', 'phone', 'email', 'program', 'round']);
      if ((data.message || '').trim().length < 5) errors.message = '제작 문의 내용을 5자 이상 입력해 주세요.';
      if (Object.keys(errors).length) { BW.showErrors(form, errors); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true; btn.textContent = '요청하는 중...';
      try {
        const r = await BW.api('/api/applications', { method: 'POST', body: data });
        $('#consult-receipt').textContent = r.receiptNo;
        form.hidden = true; done.hidden = false; done.focus();
        done.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        form.reset();
      } catch (err) {
        if (BW.isNoServerError(err)) { msg.textContent = BW.NO_SERVER_MSG; msg.classList.add('is-error'); return; }
        if (err.errors && Object.keys(err.errors).length) BW.showErrors(form, err.errors);
        msg.textContent = err.message; msg.classList.add('is-error');
      } finally {
        btn.disabled = false; btn.textContent = '무료 견적 요청하기';
      }
    });
    $('#consult-again').addEventListener('click', () => { done.hidden = true; form.hidden = false; form.querySelector('input').focus(); });
  }

  const y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
})();
