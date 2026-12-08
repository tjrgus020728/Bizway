/* BizWay 외주 신청 (3단계) */
(function () {
  'use strict';
  const BW = window.BW;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const form = $('#apply-form');
  const panels = $$('.apply__step');
  const stepEls = $$('.steps__i');
  const prev = $('#a-prev'), next = $('#a-next'), submit = $('#a-submit');
  const msg = $('#apply-msg');
  let step = 0;
  let services = [];

  const pre = new URLSearchParams(location.search).get('service');

  BW.fillOptions(form);
  BW.bindPhone($('#a-phone'));
  BW.bindCounters(form);
  BW.bindModals();

  BW.meta().then(m => {
    if (BW.noServer) $('#apply-notice').hidden = false;
    if (!m) { msg.textContent = '서비스 목록을 불러오지 못했습니다. 새로고침해 주세요.'; msg.classList.add('is-error'); return; }
    services = m.services;
    const box = $('#svc-pick');
    m.services.forEach((s, i) => {
      const input = BW.el('input', { type: 'checkbox', name: 'services', value: s.id });
      if (pre === s.id) input.checked = true;
      box.appendChild(BW.el('label', { class: 'svc-pick__i' }, [
        input,
        BW.el('span', { class: 'svc-pick__box' }, [
          BW.el('span', { class: 'svc-pick__no', text: String(i + 1).padStart(2, '0') }),
          BW.el('span', { class: 'svc-pick__name', text: s.label }),
          s.desc ? BW.el('span', { class: 'svc-pick__desc', text: s.desc }) : BW.el('span', { class: 'svc-pick__desc', text: '목록에 없는 작업이나 범위가 정해지지 않은 경우' })
        ])
      ]));
    });
  });

  function go(n) {
    step = n;
    panels.forEach((p, i) => { p.hidden = i !== n; });
    stepEls.forEach((s, i) => { s.classList.toggle('is-on', i <= n); s.classList.toggle('is-cur', i === n); });
    prev.hidden = n === 0;
    next.hidden = n === panels.length - 1;
    submit.hidden = n !== panels.length - 1;
    msg.textContent = ''; msg.classList.remove('is-error');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const first = panels[n].querySelector('input:not([type=checkbox]), textarea, select');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 300);
  }

  function checkStep(n) {
    const data = BW.collect(form);
    const errors = {};
    if (n === 0 && data.services.length === 0) errors.services = '희망 외주 서비스를 하나 이상 선택해 주세요.';
    if (n === 1) {
      if (!data.item_name.trim()) errors.item_name = '창업 아이템명을 입력해 주세요.';
      if (data.requirements.trim().length < 10) errors.requirements = '제작 요구사항을 10자 이상 입력해 주세요.';
      if (data.reference_url && !/^https?:\/\/\S+$/i.test(data.reference_url.trim())) errors.reference_url = 'http:// 또는 https://로 시작하는 주소를 입력해 주세요.';
    }
    if (n === 2) Object.assign(errors, BW.validateBasics(data, ['name', 'phone', 'email', 'program', 'round']));
    delete errors.services; if (n === 0 && data.services.length === 0) errors.services = '희망 외주 서비스를 하나 이상 선택해 주세요.';
    if (n !== 2) delete errors.consent_privacy;
    return errors;
  }

  form.addEventListener('input', e => {
    const f = e.target.closest('.field');
    if (f && f.classList.contains('has-error')) { f.classList.remove('has-error'); const p = f.querySelector('.field__err'); if (p) p.textContent = ''; }
  });
  form.addEventListener('change', e => {
    if (e.target.name === 'services') { const p = form.querySelector('.field__err[data-for="services"]'); p.textContent = ''; }
    if (e.target.name === 'consent_privacy') { const p = form.querySelector('.field__err[data-for="consent_privacy"]'); p.textContent = ''; }
  });

  next.addEventListener('click', () => {
    BW.clearErrors(form);
    const errors = checkStep(step);
    if (Object.keys(errors).length) { BW.showErrors(form, errors); return; }
    go(step + 1);
  });
  prev.addEventListener('click', () => { BW.clearErrors(form); go(step - 1); });

  // Enter 키로 중간 단계에서 제출되지 않도록
  form.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && step < panels.length - 1) { e.preventDefault(); next.click(); }
  });

  // 서버 오류 필드가 어느 단계인지
  const FIELD_STEP = { services: 0, item_name: 1, requirements: 1, schedule: 1, budget: 1, reference_url: 1 };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    BW.clearErrors(form);
    const errors = checkStep(2);
    if (Object.keys(errors).length) { BW.showErrors(form, errors); return; }
    const data = BW.collect(form);
    data.type = 'outsource';
    submit.disabled = true; submit.textContent = '신청하는 중...';
    try {
      const r = await BW.api('/api/applications', { method: 'POST', body: data });
      $('#apply-receipt').textContent = r.receiptNo;
      $('#apply-services').textContent = data.services.map(id => (services.find(s => s.id === id) || {}).label || id).join(', ');
      form.hidden = true;
      $('.steps').hidden = true;
      $('.apply__head').hidden = true;
      const done = $('#apply-done');
      done.hidden = false; done.focus();
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (BW.isNoServerError(err)) { msg.textContent = BW.NO_SERVER_MSG; msg.classList.add('is-error'); return; }
      const errs = err.errors || {};
      const keys = Object.keys(errs);
      if (keys.length) {
        const target = Math.min(...keys.map(k => FIELD_STEP[k] ?? 2));
        if (target !== step) go(target);
        setTimeout(() => BW.showErrors(form, errs), 50);
      }
      msg.textContent = err.message; msg.classList.add('is-error');
    } finally {
      submit.disabled = false; submit.textContent = '외주 신청하기';
    }
  });

  go(0);
})();
