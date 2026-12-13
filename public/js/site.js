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
        if (en.isIntersecting) links.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === '#' + en.target.id));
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

  /* ---------------- 이용 프로세스 탭 ---------------- */
  const SIDE = ['대시보드', '상담 신청', '업체 매칭', '견적·계약', '제작 관리', '서류 관리', '검수·납품'];
  const ck = (on, t) => `<span class="mock__ck${on ? ' is-on' : ''}">${t}</span>`;
  const STEPS = [
    {
      title: '필요한 것을 남기면<br>담당자가 사업화 범위를 정리합니다.',
      desc: '참여 중인 지원사업과 진행 라운드, 필요한 외주를 남겨 주시면 현재 단계에서 해야 할 일과 일정을 정리해 드립니다.',
      points: ['지원사업 · 진행 라운드 확인', '필요한 외주 범위 정리', '남은 집행 일정 확인'],
      cta: ['상담 신청하기', '#consult'],
      main: `
        <div class="mock__top"><p class="mock__h">상담 접수 내역</p><span class="mock__tag">신규 접수</span></div>
        <dl class="mock__panel">
          <div class="mock__row"><dt>창업 아이템</dt><dd>휴대용 공기질 측정기</dd></div>
          <div class="mock__row"><dt>지원사업</dt><dd>모두의창업</dd></div>
          <div class="mock__row"><dt>진행 라운드</dt><dd>1라운드</dd></div>
          <div class="mock__row"><dt>희망 서비스</dt><dd class="mock__chips"><span class="mock__tag mock__tag--gray">제품 디자인</span><span class="mock__tag mock__tag--gray">시제품 제작</span><span class="mock__tag mock__tag--gray">행정서류 관리</span></dd></div>
        </dl>
        <p class="mock__msg mock__msg--in">이번 라운드 안에 디자인과 시제품까지 마무리하고 싶어요.</p>
        <p class="mock__msg">집행 마감일을 기준으로 일정을 역산해 범위를 정리해 드릴게요.</p>`
    },
    {
      title: '아이템에 맞는<br>전문 외주업체를 선별합니다.',
      desc: '제작 분야와 포트폴리오, 일정·예산 조건을 비교해 적합한 업체를 추천합니다. 최종 선택은 창업자가 합니다.',
      points: ['분야별 전문업체 선별', '포트폴리오 · 납기 비교', '창업자 최종 선택'],
      main: `
        <div class="mock__top"><p class="mock__h">업체 매칭 · 제품 디자인</p><span class="mock__tag">후보 3곳</span></div>
        <div class="mock__panel">
          <table class="mock__table">
            <thead><tr><th>업체</th><th>분야 적합도</th><th>예상 납기</th><th>상태</th></tr></thead>
            <tbody>
              <tr class="is-pick"><td>A 디자인 스튜디오</td><td><div class="mock__bar"><i data-w="92"></i></div></td><td>4주</td><td><span class="mock__tag">추천</span></td></tr>
              <tr><td>B 산업디자인</td><td><div class="mock__bar"><i data-w="78"></i></div></td><td>5주</td><td><span class="mock__tag mock__tag--gray">검토</span></td></tr>
              <tr><td>C 프로덕트랩</td><td><div class="mock__bar"><i data-w="70"></i></div></td><td>3주</td><td><span class="mock__tag mock__tag--gray">검토</span></td></tr>
            </tbody>
          </table>
        </div>
        <div class="mock__panel"><dl>
          <div class="mock__row"><dt>선정 기준</dt><dd>유사 제품 포트폴리오 · 집행 마감 내 납기</dd></div>
          <div class="mock__row"><dt>확인 사항</dt><dd>사업자 등록 · 세금계산서 발행 가능 여부</dd></div>
        </dl></div>
        <div class="mock__foot"><span class="mock__btn">업체 선택</span></div>`
    },
    {
      title: '비교견적과 계약 조건을<br>한 번에 검토합니다.',
      desc: '업체별 견적을 같은 기준으로 비교하고 과업 범위, 납기, 수정 횟수, 검수 조건을 계약서에 담습니다.',
      points: ['같은 기준의 비교견적', '과업 범위 · 수정 횟수 명시', '지원사업 지침 기준 검토'],
      main: `
        <div class="mock__top"><p class="mock__h">견적 비교 · 계약 검토</p><span class="mock__tag">계약 검토</span></div>
        <div class="mock__grid2">
          <div class="mock__panel">
            <table class="mock__table">
              <thead><tr><th>업체</th><th>견적 금액</th><th>수정</th></tr></thead>
              <tbody>
                <tr class="is-pick"><td>A 스튜디오</td><td>₩4,800,000</td><td>3회</td></tr>
                <tr><td>B 산업디자인</td><td>₩5,200,000</td><td>2회</td></tr>
                <tr><td>C 프로덕트랩</td><td>₩4,300,000</td><td>1회</td></tr>
              </tbody>
            </table>
          </div>
          <div class="mock__panel">
            <p class="mock__muted">계약서 체크리스트</p>
            <ul class="mock__check">
              <li>${ck(true, '과업 범위 명시')}</li>
              <li>${ck(true, '납기 · 지체 조건')}</li>
              <li>${ck(true, '수정 횟수 3회')}</li>
              <li>${ck(true, '검수 기준')}</li>
              <li>${ck(false, '대금 지급 조건')}<span class="mock__tag mock__tag--gray">확인 중</span></li>
            </ul>
          </div>
        </div>
        <div class="mock__foot"><span class="mock__btn">계약서 확정</span></div>`
    },
    {
      title: '제작 일정과 중간 검수를<br>대신 챙깁니다.',
      desc: '업체와의 소통 창구를 하나로 모으고, 일정별 진행 상황과 중간 결과물을 확인해 수정 요청까지 관리합니다.',
      points: ['일정별 진행 현황 공유', '중간 검수 · 수정 요청', '업체 소통 창구 일원화'],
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
          <div class="mock__row"><dt>중간 검수</dt><dd>2차 시안 수정 요청 2건 반영 완료</dd></div>
          <div class="mock__row"><dt>다음 일정</dt><dd>3D 모델링 1차 공유</dd></div>
        </dl></div>`
    },
    {
      title: '사업비 집행에 필요한 서류를<br>함께 준비합니다.',
      desc: '견적서, 계약서, 거래명세서, 검수확인서 등 거래 단계에 맞춰 공급자 서류를 발행하고, 제출할 증빙을 정리합니다.',
      points: ['단계별 필요 서류 정리', '공급자 서류 발행', '지원사업 지침 기준 확인'],
      main: `
        <div class="mock__top"><p class="mock__h">행정서류</p><span class="mock__tag">3 / 5 준비</span></div>
        <div class="mock__panel">
          <div class="mock__bar"><i data-w="60"></i></div>
          <ul class="mock__check">
            <li>${ck(true, '견적서')}<span class="mock__tag mock__tag--mint">완료</span></li>
            <li>${ck(true, '계약서')}<span class="mock__tag mock__tag--mint">완료</span></li>
            <li>${ck(true, '거래명세서')}<span class="mock__tag mock__tag--mint">완료</span></li>
            <li>${ck(false, '세금계산서 (업체 발행)')}<span class="mock__tag">발행 예정</span></li>
            <li>${ck(false, '검수확인서')}<span class="mock__tag mock__tag--gray">납품 시 발행</span></li>
          </ul>
        </div>
        <p class="mock__muted">제출 서류와 양식은 해당 지원사업의 지침을 기준으로 확인합니다.</p>`
    },
    {
      title: '기준에 맞는지 확인하고<br>납품까지 마무리합니다.',
      desc: '계약 때 정한 검수 기준으로 결과물을 확인하고, 최종 파일과 서류를 정리해 납품을 완료합니다.',
      points: ['계약 기준 최종 검수', '결과물 · 원본 파일 인계', '결과보고 자료 정리'],
      main: `
        <div class="mock__top"><p class="mock__h">검수 · 납품</p><span class="mock__tag mock__tag--mint">납품 완료</span></div>
        <div class="mock__grid2">
          <div class="mock__panel">
            <p class="mock__muted">최종 검수</p>
            <ul class="mock__check">
              <li>${ck(true, '외형 · 치수 확인')}</li>
              <li>${ck(true, '요구 기능 구현')}</li>
              <li>${ck(true, '수정 요청 반영')}</li>
              <li>${ck(true, '원본 파일 인계')}</li>
            </ul>
          </div>
          <div class="mock__panel">
            <p class="mock__muted">납품 결과물</p>
            <p class="mock__big">검수 통과</p>
            <dl>
              <div class="mock__row"><dt>디자인</dt><dd>렌더링 12컷</dd></div>
              <div class="mock__row"><dt>설계</dt><dd>3D 원본 파일</dd></div>
              <div class="mock__row"><dt>시제품</dt><dd>2EA</dd></div>
            </dl>
          </div>
        </div>
        <div class="mock__foot"><span class="mock__btn">결과보고 자료 정리</span></div>`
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
      $('#p-step').textContent = `STEP ${String(i + 1).padStart(2, '0')}`;
      $('#p-title').innerHTML = s.title; // 상수 문자열
      $('#p-desc').textContent = s.desc;
      const ul = $('#p-points'); ul.textContent = '';
      s.points.forEach(p => ul.appendChild(BW.el('li', { text: p })));
      const cta = $('#p-cta');
      cta.textContent = i === 0 ? '상담 신청하기' : '무료 상담 신청';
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

  /* ---------------- 외주 서비스 목록 (API 기준 갱신) ---------------- */
  BW.meta().then(m => {
    if (!m) return;
    const list = $('#svc-list');
    list.textContent = '';
    m.services.filter(s => s.id !== 'etc').forEach((s, i) => {
      list.appendChild(BW.el('li', { class: 'svc' }, [
        BW.el('a', { href: `apply.html?service=${encodeURIComponent(s.id)}` }, [
          BW.el('span', { class: 'svc__icon', 'aria-hidden': 'true' }, [icon(SVC_ICON[s.id] || 'ic-doc')]),
          BW.el('span', { class: 'svc__no', text: String(i + 1).padStart(2, '0') }),
          BW.el('span', { class: 'svc__name', text: s.label }),
          BW.el('span', { class: 'svc__desc', text: s.desc }),
          BW.el('span', { class: 'svc__go' }, ['신청하기', icon('ic-arrow', 'arr')])
        ])
      ]));
    });
  });

  /* ---------------- 라운드별 상담 버튼 → 상담 폼 자동 선택 ---------------- */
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

  /* ---------------- 모바일 하단 고정 상담 버튼 ---------------- */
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

  /* ---------------- 무료 상담 신청 ---------------- */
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
      if ((data.message || '').trim().length < 5) errors.message = '상담 내용을 5자 이상 입력해 주세요.';
      if (Object.keys(errors).length) { BW.showErrors(form, errors); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true; btn.textContent = '신청하는 중...';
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
        btn.disabled = false; btn.textContent = '무료 상담 신청하기';
      }
    });
    $('#consult-again').addEventListener('click', () => { done.hidden = true; form.hidden = false; form.querySelector('input').focus(); });
  }

  const y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
})();
