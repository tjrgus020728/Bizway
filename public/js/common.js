/* BizWay 공통 — 창업자용 페이지(홈, 제작 견적 요청)에서 함께 사용 */
(function () {
  'use strict';

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', 'X-BizWay-Request': '1' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin'
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      const err = new Error(data.error || '요청을 처리하지 못했습니다.');
      err.status = res.status; err.errors = data.errors || {};
      throw err;
    }
    return data;
  }

  // 서버 없이(GitHub Pages 등) 열렸을 때 쓰는 기본 데이터
  let defaultsPromise;
  function defaults() {
    if (!defaultsPromise) defaultsPromise = fetch('assets/defaults.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
    return defaultsPromise;
  }

  let metaPromise;
  function meta() {
    if (!metaPromise) metaPromise = api('/api/meta').catch(() => { BW.noServer = true; return defaults(); });
    return metaPromise;
  }

  // 신청 API에 닿지 못한 경우(서버 없는 미리보기 배포)인지
  function isNoServerError(err) {
    return BW.noServer || !err.status || err.status === 404 || err.status === 405;
  }
  const NO_SERVER_MSG = '온라인 견적 문의 기능을 준비하고 있습니다. 지금은 전화(010-6804-8123) 또는 이메일(skfrn123456@naver.com)로 문의해 주세요.';

  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (children || []).forEach(c => c && n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }

  // select[data-options], .chips[data-options] 채우기
  async function fillOptions(root, preselectServices) {
    const m = await meta();
    if (!m) return;
    root.querySelectorAll('select[data-options]').forEach(sel => {
      const list = m[sel.dataset.options] || [];
      list.forEach(v => sel.appendChild(el('option', { value: v, text: v })));
    });
    root.querySelectorAll('.chips[data-options="services"]').forEach(box => {
      box.textContent = '';
      m.services.forEach(s => {
        const input = el('input', { type: 'checkbox', name: 'services', value: s.id });
        if (preselectServices && preselectServices.includes(s.id)) input.checked = true;
        box.appendChild(el('label', { class: 'chip' }, [input, el('span', { text: s.label })]));
      });
    });
  }

  function formatPhone(v) {
    const d = v.replace(/[^0-9]/g, '').slice(0, 11);
    if (d.startsWith('02')) {
      if (d.length <= 2) return d;
      if (d.length <= 5) return `${d.slice(0, 2)}-${d.slice(2)}`;
      if (d.length <= 9) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
      return `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6, 10)}`;
    }
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
    if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  }

  function bindPhone(input) {
    input.addEventListener('input', () => { input.value = formatPhone(input.value); });
  }

  function bindCounters(root) {
    root.querySelectorAll('[data-count]').forEach(span => {
      const ta = document.getElementById(span.dataset.count);
      if (!ta) return;
      const upd = () => { span.textContent = ta.value.length.toLocaleString(); };
      ta.addEventListener('input', upd); upd();
    });
  }

  // 클라이언트 측 1차 검증 (서버에서 다시 검증함)
  const rules = {
    name: v => (v.trim().length < 2 || v.trim().length > 30) ? '성함을 2~30자로 입력해 주세요.' : '',
    phone: v => /^(01[016789]\d{7,8}|0\d{8,10})$/.test(v.replace(/[^0-9]/g, '')) ? '' : '연락처를 정확히 입력해 주세요. (예: 010-1234-5678)',
    email: v => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v.trim()) ? '' : '이메일 주소를 정확히 입력해 주세요.',
    program: v => v ? '' : '참여 지원사업을 선택해 주세요.',
    round: v => v ? '' : '현재 진행 라운드를 선택해 주세요.'
  };

  function clearErrors(form) {
    form.querySelectorAll('.field__err').forEach(p => { p.textContent = ''; });
    form.querySelectorAll('.has-error').forEach(f => f.classList.remove('has-error'));
  }

  function showErrors(form, errors) {
    let first = null;
    Object.keys(errors).forEach(k => {
      const p = form.querySelector(`.field__err[data-for="${k}"]`);
      if (p) {
        p.textContent = errors[k];
        const field = p.closest('.field');
        if (field) field.classList.add('has-error');
        if (!first) first = p;
      }
    });
    if (first) {
      const target = first.closest('.field') || first;
      const focusable = target.querySelector('input, select, textarea');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 350);
    }
  }

  function collect(form) {
    const fd = new FormData(form);
    const out = {};
    for (const [k, v] of fd.entries()) {
      if (k === 'services') continue;
      out[k] = typeof v === 'string' ? v : '';
    }
    out.services = fd.getAll('services');
    out.consent_privacy = !!form.querySelector('[name="consent_privacy"]')?.checked;
    out.consent_marketing = !!form.querySelector('[name="consent_marketing"]')?.checked;
    return out;
  }

  function validateBasics(data, fields) {
    const errors = {};
    fields.forEach(f => { if (rules[f]) { const e = rules[f](data[f] || ''); if (e) errors[f] = e; } });
    if (!data.services || data.services.length === 0) errors.services = '희망 제작 분야를 하나 이상 선택해 주세요.';
    if (!data.consent_privacy) errors.consent_privacy = '개인정보 수집 및 이용에 동의해 주세요.';
    return errors;
  }

  // 모달
  function bindModals() {
    let lastFocus = null;
    document.addEventListener('click', e => {
      const opener = e.target.closest('[data-open]');
      if (opener) {
        const m = document.getElementById(opener.dataset.open);
        if (m) { lastFocus = opener; m.hidden = false; m.querySelector('button, a')?.focus(); }
      }
      if (e.target.closest('[data-close]') || e.target.classList.contains('modal')) {
        const m = e.target.closest('.modal');
        if (m) { m.hidden = true; lastFocus?.focus(); }
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach(m => { m.hidden = true; lastFocus?.focus(); });
    });
  }

  const BW = window.BW = { api, meta, defaults, isNoServerError, NO_SERVER_MSG, noServer: false, el, fillOptions, bindPhone, bindCounters, clearErrors, showErrors, collect, validateBasics, bindModals };
})();
