/* BizWay 홈페이지 */
(function () {
  'use strict';
  const BW = window.BW;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const sections = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) links.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(s => spy.observe(s));
  }

  /* ---------------- 등장 애니메이션 ---------------- */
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

  /* ---------------- 외주 서비스 목록 (API 기준 갱신) ---------------- */
  BW.meta().then(m => {
    if (!m) return;
    const list = $('#svc-list');
    list.textContent = '';
    m.services.filter(s => s.id !== 'etc').forEach(s => {
      list.appendChild(BW.el('li', { class: 'svc reveal is-in' }, [
        BW.el('a', { href: `apply.html?service=${encodeURIComponent(s.id)}` }, [
          BW.el('span', { class: 'svc__name', text: s.label }),
          BW.el('span', { class: 'svc__desc', text: s.desc }),
          BW.el('span', { class: 'svc__go', text: '신청하기' })
        ])
      ]));
    });
  });

  /* ---------------- 포트폴리오 ---------------- */
  function renderCases(items) {
    const box = $('#pf-list');
    box.textContent = '';
    // 공개할 사례가 없으면 포트폴리오 영역을 통째로 숨긴다 (빈 틀을 보여주지 않음)
    $('#pf').hidden = !items.length;
    if (!items.length) return;
    items.forEach(c => {
      const img = c.image
        ? BW.el('div', { class: 'case__img' }, [BW.el('img', { src: c.image, alt: `${c.title} 제품 사진`, loading: 'lazy' })])
        : BW.el('div', { class: 'case__img case__img--empty', text: '이미지 준비 중' });
      const rows = [['지원 업무', c.tasks], ['진행 과정', c.process], ['최종 성과', c.result, 'is-result']]
        .filter(r => r[1])
        .map(([k, v, cls]) => BW.el('div', { class: cls || '' }, [BW.el('dt', { text: k }), BW.el('dd', { text: v })]));
      box.appendChild(BW.el('article', { class: 'case reveal is-in' }, [
        img,
        c.program ? BW.el('p', { class: 'case__tag', text: c.program }) : null,
        BW.el('h3', { class: 'case__title', text: c.title }),
        BW.el('dl', { class: 'case__dl' }, rows)
      ]));
    });
  }
  BW.api('/api/cases').then(d => renderCases(d.items || [])).catch(() => renderCases([]));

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
