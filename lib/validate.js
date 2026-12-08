'use strict';
const { SERVICES, PROGRAMS, ROUNDS, BUDGETS, GRANTS, STATUSES } = require('./options');

const SERVICE_IDS = SERVICES.map(s => s.id);

// 제어문자 제거 + 양끝 공백 제거. 줄바꿈은 multiline일 때만 유지.
function clean(v, { multiline = false } = {}) {
  if (v === undefined || v === null) return '';
  let s = String(v).normalize('NFC');
  s = multiline ? s.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return s.replace(/\r\n?/g, '\n').trim();
}

function normalizePhone(v) {
  const digits = String(v || '').replace(/[^0-9]/g, '');
  if (/^01[016789]\d{7,8}$/.test(digits)) {
    return digits.length === 11 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (/^0\d{8,10}$/.test(digits)) {
    if (digits.startsWith('02')) return digits.length === 9 ? `02-${digits.slice(2, 5)}-${digits.slice(5)}` : `02-${digits.slice(2, 6)}-${digits.slice(6)}`;
    return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return null;
}

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function validUrl(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch { return false; }
}

/**
 * 신청서(상담/외주) 검증. partial=true면 관리자 수정용(보낸 필드만 검사).
 * 반환: { value, errors } — errors는 { field: message }
 */
function validateApplication(input, { partial = false } = {}) {
  const errors = {};
  const out = {};
  const has = k => !partial || Object.prototype.hasOwnProperty.call(input, k);
  const type = partial ? input.type : input.type;

  if (!partial) {
    if (type !== 'consult' && type !== 'outsource') errors.type = '신청 유형이 올바르지 않습니다.';
    else out.type = type;
  }

  if (has('name')) {
    const name = clean(input.name);
    if (name.length < 2 || name.length > 30) errors.name = '성함을 2~30자로 입력해 주세요.';
    else if (/[<>{}\[\]\\\/=;]/.test(name)) errors.name = '성함에 사용할 수 없는 문자가 있습니다.';
    else out.name = name;
  }
  if (has('phone')) {
    const phone = normalizePhone(input.phone);
    if (!phone) errors.phone = '연락처를 정확히 입력해 주세요. (예: 010-1234-5678)';
    else out.phone = phone;
  }
  if (has('email')) {
    const email = clean(input.email).toLowerCase();
    if (email.length > 100 || !EMAIL_RE.test(email)) errors.email = '이메일 주소를 정확히 입력해 주세요.';
    else out.email = email;
  }
  if (has('program')) {
    if (!PROGRAMS.includes(input.program)) errors.program = '참여 지원사업을 선택해 주세요.';
    else out.program = input.program;
  }
  if (has('round')) {
    if (!ROUNDS.includes(input.round)) errors.round = '현재 진행 라운드를 선택해 주세요.';
    else out.round = input.round;
  }
  if (has('services')) {
    const list = Array.isArray(input.services) ? [...new Set(input.services)] : [];
    if (list.length === 0) errors.services = '희망 외주 서비스를 하나 이상 선택해 주세요.';
    else if (list.some(s => !SERVICE_IDS.includes(s))) errors.services = '서비스 선택값이 올바르지 않습니다.';
    else out.services = list;
  }

  const effectiveType = partial ? null : type;

  if (has('message')) {
    const message = clean(input.message, { multiline: true });
    if (message.length > 2000) errors.message = '상담 내용은 2,000자 이내로 입력해 주세요.';
    else if (effectiveType === 'consult' && message.length < 5) errors.message = '상담 내용을 5자 이상 입력해 주세요.';
    else out.message = message;
  }
  if (has('item_name')) {
    const v = clean(input.item_name);
    if (v.length > 60) errors.item_name = '창업 아이템명은 60자 이내로 입력해 주세요.';
    else if (effectiveType === 'outsource' && v.length < 1) errors.item_name = '창업 아이템명을 입력해 주세요.';
    else out.item_name = v;
  }
  if (has('requirements')) {
    const v = clean(input.requirements, { multiline: true });
    if (v.length > 3000) errors.requirements = '제작 요구사항은 3,000자 이내로 입력해 주세요.';
    else if (effectiveType === 'outsource' && v.length < 10) errors.requirements = '제작 요구사항을 10자 이상 입력해 주세요.';
    else out.requirements = v;
  }
  if (has('schedule')) {
    const v = clean(input.schedule);
    if (v.length > 40) errors.schedule = '희망 일정은 40자 이내로 입력해 주세요.';
    else out.schedule = v;
  }
  if (has('budget')) {
    const v = clean(input.budget);
    if (v && !BUDGETS.includes(v)) errors.budget = '예산 범위 선택값이 올바르지 않습니다.';
    else out.budget = v;
  }
  if (has('grant')) {
    const v = clean(input.grant);
    if (v && !GRANTS.includes(v)) errors.grant = '지원금 규모 선택값이 올바르지 않습니다.';
    else out.grant = v;
  }
  if (has('reference_url')) {
    const v = clean(input.reference_url);
    if (v && (v.length > 300 || !validUrl(v))) errors.reference_url = 'http:// 또는 https://로 시작하는 주소를 입력해 주세요.';
    else out.reference_url = v;
  }
  if (partial && has('status')) {
    if (!STATUSES.includes(input.status)) errors.status = '진행 상태가 올바르지 않습니다.';
    else out.status = input.status;
  }
  if (!partial) {
    if (input.consent_privacy !== true) errors.consent_privacy = '개인정보 수집 및 이용에 동의해 주세요.';
    out.consent_marketing = input.consent_marketing === true;
  }
  return { value: out, errors };
}

function validateCase(input) {
  const errors = {};
  const out = {};
  const title = clean(input.title);
  if (title.length < 1 || title.length > 80) errors.title = '창업 아이템명을 1~80자로 입력해 주세요.';
  out.title = title;
  for (const [k, max] of [['program', 60], ['tasks', 1000], ['process', 2000], ['result', 1000]]) {
    const v = clean(input[k], { multiline: k !== 'program' });
    if (v.length > max) errors[k] = `${max}자 이내로 입력해 주세요.`;
    out[k] = v;
  }
  const image = clean(input.image);
  if (image && !/^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(image)) errors.image = '이미지 경로가 올바르지 않습니다.';
  out.image = image;
  out.published = input.published === false ? 0 : 1;
  out.sort = Number.isInteger(input.sort) ? Math.max(-9999, Math.min(9999, input.sort)) : 0;
  return { value: out, errors };
}

function validateFaq(input) {
  const errors = {};
  const question = clean(input.question);
  const answer = clean(input.answer, { multiline: true });
  if (question.length < 2 || question.length > 200) errors.question = '질문을 2~200자로 입력해 주세요.';
  if (answer.length < 2 || answer.length > 3000) errors.answer = '답변을 2~3,000자로 입력해 주세요.';
  return {
    value: {
      question, answer,
      published: input.published === false ? 0 : 1,
      sort: Number.isInteger(input.sort) ? Math.max(-9999, Math.min(9999, input.sort)) : 0
    },
    errors
  };
}

module.exports = { clean, normalizePhone, validateApplication, validateCase, validateFaq };
