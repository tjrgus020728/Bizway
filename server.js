'use strict';
/**
 * BizWay 웹앱 서버 — 외부 의존성 없음 (Node.js 22.13+ 내장 http, sqlite, crypto 사용)
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

loadEnvFile(path.join(__dirname, '.env'));

const { openDatabase } = require('./lib/db');
const sec = require('./lib/security');
const { validateApplication, validateCase, validateFaq } = require('./lib/validate');
const OPTIONS = require('./lib/options');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const COOKIE_SECURE = PROD || process.env.COOKIE_SECURE === '1';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8시간
const SESSION_COOKIE = 'bw_sid';

const db = openDatabase(DATA_DIR);
bootstrapAdmin();

// ---------------------------------------------------------------- 유틸
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

function nowIso() { return new Date().toISOString(); }

function clientIp(req) {
  if (TRUST_PROXY) {
    const fwd = req.headers['x-forwarded-for'];
    if (fwd) return String(fwd).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://cdn.jsdelivr.net",
    "font-src 'self' https://cdn.jsdelivr.net",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ].join('; ')
};

function send(res, status, body, headers = {}) {
  const h = { ...SECURITY_HEADERS, ...headers };
  if (PROD) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  res.writeHead(status, h);
  res.end(body);
}

function json(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
}

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers['content-type'] || '');
    if (!type.startsWith('application/json')) return reject(new HttpError(415, 'JSON 형식으로 요청해 주세요.'));
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, '요청 크기가 너무 큽니다.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        resolve(data);
      } catch { reject(new HttpError(400, '요청 형식이 올바르지 않습니다.')); }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sessionCookie(token, maxAgeSec) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${COOKIE_SECURE ? '; Secure' : ''}`;
}

// ---------------------------------------------------------------- 관리자 계정 초기화
function bootstrapAdmin() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM admins').get();
  if (n > 0) return;
  const t = nowIso();
  const envUser = (process.env.ADMIN_USERNAME || '').trim();
  const envPw = process.env.ADMIN_PASSWORD || '';
  if (envUser && envPw) {
    const err = sec.passwordPolicyError(envPw);
    if (err) { console.error(`[BizWay] ADMIN_PASSWORD 오류: ${err}`); process.exit(1); }
    db.prepare('INSERT INTO admins (username, password_hash, must_change, created_at, updated_at) VALUES (?, ?, 0, ?, ?)')
      .run(envUser, sec.hashPassword(envPw), t, t);
    console.log(`[BizWay] 관리자 계정 "${envUser}"을(를) 환경변수로 생성했습니다. .env에서 ADMIN_PASSWORD를 지워 주세요.`);
    return;
  }
  const pw = sec.randomPassword();
  db.prepare('INSERT INTO admins (username, password_hash, must_change, created_at, updated_at) VALUES (?, ?, 1, ?, ?)')
    .run('admin', sec.hashPassword(pw), t, t);
  const file = path.join(DATA_DIR, 'initial-admin-credentials.txt');
  fs.writeFileSync(file, `BizWay 초기 관리자 계정\n아이디: admin\n임시 비밀번호: ${pw}\n\n첫 로그인 후 비밀번호를 변경해야 합니다. 변경 후 이 파일은 자동 삭제됩니다.\n`, { mode: 0o600 });
  console.log(`[BizWay] 초기 관리자 계정을 만들었습니다. 임시 비밀번호는 ${file} 파일을 확인하세요.`);
}

// ---------------------------------------------------------------- 인증
const loginLimiter = new sec.RateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const submitLimiter = new sec.RateLimiter({ windowMs: 10 * 60 * 1000, max: 5 });

function getSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || token.length > 100) return null;
  const row = db.prepare(`SELECT s.token_hash, s.expires_at, a.id, a.username, a.must_change
    FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ?`).get(sec.tokenHash(token));
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(row.token_hash);
    return null;
  }
  return { tokenHash: row.token_hash, admin: { id: row.id, username: row.username, mustChange: !!row.must_change } };
}

function requireAdmin(req, { allowMustChange = false } = {}) {
  const s = getSession(req);
  if (!s) throw new HttpError(401, '로그인이 필요합니다.');
  if (s.admin.mustChange && !allowMustChange) throw new HttpError(403, '임시 비밀번호를 먼저 변경해 주세요.', { mustChange: true });
  return s;
}

// 상태 변경 요청에 대한 CSRF 방어: SameSite=Strict 쿠키 + 커스텀 헤더 + Origin 확인
function checkCsrf(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  if (req.headers['x-bizway-request'] !== '1') throw new HttpError(403, '허용되지 않은 요청입니다.');
  const origin = req.headers.origin;
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch { throw new HttpError(403, '허용되지 않은 요청입니다.'); }
    const expected = (TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host;
    if (host !== expected) throw new HttpError(403, '허용되지 않은 요청입니다.');
  }
}

setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 30 * 60 * 1000).unref();

// ---------------------------------------------------------------- 직렬화
function serializeApp(r) {
  return {
    id: r.id, receiptNo: r.receipt_no, type: r.type, typeLabel: OPTIONS.TYPES[r.type],
    name: r.name, phone: r.phone, email: r.email, program: r.program, round: r.round,
    services: JSON.parse(r.services || '[]'), message: r.message, item_name: r.item_name,
    requirements: r.requirements, schedule: r.schedule, budget: r.budget, grant: r.grant_amount, reference_url: r.reference_url,
    status: r.status, consentPrivacy: !!r.consent_privacy, consentMarketing: !!r.consent_marketing,
    consentAt: r.consent_at, createdAt: r.created_at, updatedAt: r.updated_at
  };
}
const serializeCase = r => ({ id: r.id, title: r.title, program: r.program, image: r.image, tasks: r.tasks, process: r.process, result: r.result, published: !!r.published, sort: r.sort, updatedAt: r.updated_at });
const serializeFaq = r => ({ id: r.id, question: r.question, answer: r.answer, published: !!r.published, sort: r.sort });

function makeReceiptNo() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `BW-${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ---------------------------------------------------------------- 이미지 업로드
function saveImage(dataUrl) {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'PNG, JPG, WEBP 이미지만 업로드할 수 있습니다.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw new HttpError(413, '이미지는 5MB 이하만 업로드할 수 있습니다.');
  // 실제 파일 시그니처 확인
  const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  const ext = isPng ? 'png' : isJpg ? 'jpg' : isWebp ? 'webp' : null;
  if (!ext) throw new HttpError(400, '이미지 파일 형식을 확인할 수 없습니다.');
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}

function removeUpload(urlPath) {
  const m = /^\/uploads\/([a-f0-9-]{36}\.(png|jpg|webp))$/.exec(urlPath || '');
  if (m) fs.rm(path.join(UPLOAD_DIR, m[1]), { force: true }, () => {});
}

// ---------------------------------------------------------------- API 라우트
const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '(\\d+)'; }) + '$');
  routes.push({ method, re, keys, handler });
}

// 공개 API
route('GET', '/api/meta', (req, res) => {
  json(res, 200, { services: OPTIONS.SERVICES, programs: OPTIONS.PROGRAMS, rounds: OPTIONS.ROUNDS, budgets: OPTIONS.BUDGETS, grants: OPTIONS.GRANTS, statuses: OPTIONS.STATUSES });
}, true);

route('GET', '/api/faqs', (req, res) => {
  const rows = db.prepare('SELECT * FROM faqs WHERE published = 1 ORDER BY sort ASC, id ASC').all();
  json(res, 200, { items: rows.map(r => ({ id: r.id, question: r.question, answer: r.answer })) });
});

route('GET', '/api/cases', (req, res) => {
  const rows = db.prepare('SELECT * FROM cases WHERE published = 1 ORDER BY sort ASC, id DESC').all();
  json(res, 200, { items: rows.map(serializeCase).map(({ published, sort, ...c }) => c) });
});

route('POST', '/api/applications', async (req, res) => {
  if (req.headers['x-bizway-request'] !== '1') throw new HttpError(403, '허용되지 않은 요청입니다.');
  const ip = clientIp(req);
  const rl = submitLimiter.check(ip);
  if (rl.limited) throw new HttpError(429, `신청이 너무 잦습니다. ${Math.ceil(rl.retryAfter / 60)}분 후 다시 시도해 주세요.`);
  const body = await readBody(req);
  // 스팸 방지용 숨김 필드 — 사람이 채울 일이 없다
  if (body.website) { submitLimiter.hit(ip); return json(res, 200, { ok: true, receiptNo: makeReceiptNo() }); }
  const { value, errors } = validateApplication(body);
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  submitLimiter.hit(ip);
  const t = nowIso();
  const receipt = makeReceiptNo();
  db.prepare(`INSERT INTO applications
    (receipt_no, type, name, phone, email, program, round, services, message, item_name, requirements, schedule, budget, grant_amount, reference_url,
     status, consent_privacy, consent_marketing, consent_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '신규 접수', 1, ?, ?, ?, ?)`).run(
    receipt, value.type, value.name, value.phone, value.email, value.program, value.round, JSON.stringify(value.services),
    value.message || '', value.item_name || '', value.requirements || '', value.schedule || '', value.budget || '', value.grant || '', value.reference_url || '',
    value.consent_marketing ? 1 : 0, t, t, t);
  json(res, 201, { ok: true, receiptNo: receipt });
});

// 관리자 인증
route('POST', '/api/admin/login', async (req, res) => {
  const ip = clientIp(req);
  const rl = loginLimiter.check(ip);
  if (rl.limited) throw new HttpError(429, `로그인 시도가 너무 많습니다. ${Math.ceil(rl.retryAfter / 60)}분 후 다시 시도해 주세요.`);
  const body = await readBody(req, 4096);
  const username = String(body.username || '').trim().slice(0, 50);
  const password = String(body.password || '').slice(0, 200);
  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(username);
  const ok = sec.verifyPassword(password, admin ? admin.password_hash : sec.DUMMY_HASH) && !!admin;
  if (!ok) {
    loginLimiter.hit(ip);
    throw new HttpError(401, '아이디 또는 비밀번호가 올바르지 않습니다.');
  }
  loginLimiter.clear(ip);
  const token = sec.newToken();
  db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(sec.tokenHash(token), admin.id, Date.now() + SESSION_TTL_MS, Date.now());
  json(res, 200, { ok: true, admin: { username: admin.username, mustChange: !!admin.must_change } },
    { 'Set-Cookie': sessionCookie(token, SESSION_TTL_MS / 1000) });
});

route('POST', '/api/admin/logout', (req, res) => {
  const s = getSession(req);
  if (s) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(s.tokenHash);
  json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
});

route('GET', '/api/admin/me', (req, res) => {
  const s = requireAdmin(req, { allowMustChange: true });
  json(res, 200, { admin: { username: s.admin.username, mustChange: s.admin.mustChange } });
});

route('POST', '/api/admin/password', async (req, res) => {
  const s = requireAdmin(req, { allowMustChange: true });
  const body = await readBody(req, 4096);
  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(s.admin.id);
  if (!sec.verifyPassword(String(body.current || ''), admin.password_hash)) throw new HttpError(400, '현재 비밀번호가 올바르지 않습니다.');
  const next = String(body.next || '');
  const err = sec.passwordPolicyError(next);
  if (err) throw new HttpError(422, err);
  if (next === body.current) throw new HttpError(422, '새 비밀번호는 현재 비밀번호와 달라야 합니다.');
  db.prepare('UPDATE admins SET password_hash = ?, must_change = 0, updated_at = ? WHERE id = ?').run(sec.hashPassword(next), nowIso(), admin.id);
  // 다른 세션은 모두 종료
  db.prepare('DELETE FROM sessions WHERE admin_id = ? AND token_hash <> ?').run(admin.id, s.tokenHash);
  fs.rm(path.join(DATA_DIR, 'initial-admin-credentials.txt'), { force: true }, () => {});
  json(res, 200, { ok: true });
});

// 대시보드
route('GET', '/api/admin/stats', (req, res) => {
  requireAdmin(req);
  const count = (sql, ...a) => db.prepare(sql).get(...a).n;
  const inProg = OPTIONS.IN_PROGRESS_STATUSES;
  const byStatus = {};
  for (const st of OPTIONS.STATUSES) byStatus[st] = count('SELECT COUNT(*) AS n FROM applications WHERE status = ?', st);
  const recent = db.prepare('SELECT * FROM applications ORDER BY created_at DESC LIMIT 8').all().map(serializeApp);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  json(res, 200, {
    total: count('SELECT COUNT(*) AS n FROM applications'),
    consult: count("SELECT COUNT(*) AS n FROM applications WHERE type = 'consult'"),
    outsource: count("SELECT COUNT(*) AS n FROM applications WHERE type = 'outsource'"),
    inProgress: count(`SELECT COUNT(*) AS n FROM applications WHERE status IN (${inProg.map(() => '?').join(',')})`, ...inProg),
    completed: byStatus['납품 완료'],
    newThisWeek: count('SELECT COUNT(*) AS n FROM applications WHERE created_at >= ?', weekAgo),
    byStatus, recent
  });
});

// 신청 관리
route('GET', '/api/admin/applications', (req, res, { query }) => {
  requireAdmin(req);
  const where = [];
  const args = [];
  const q = String(query.get('q') || '').trim().slice(0, 50);
  if (q) {
    const digits = q.replace(/[^0-9]/g, '');
    where.push(`(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR receipt_no LIKE ? ESCAPE '\\' OR item_name LIKE ? ESCAPE '\\'${digits.length >= 3 ? " OR REPLACE(phone,'-','') LIKE ?" : ''})`);
    const like = `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`;
    args.push(like, like, like, like);
    if (digits.length >= 3) args.push(`%${digits}%`);
  }
  const type = query.get('type');
  if (type === 'consult' || type === 'outsource') { where.push('type = ?'); args.push(type); }
  const program = query.get('program');
  if (program && OPTIONS.PROGRAMS.includes(program)) { where.push('program = ?'); args.push(program); }
  const status = query.get('status');
  if (status && OPTIONS.STATUSES.includes(status)) { where.push('status = ?'); args.push(status); }
  const service = query.get('service');
  if (service && OPTIONS.SERVICES.some(s => s.id === service)) { where.push('services LIKE ?'); args.push(`%"${service}"%`); }
  const sql = `SELECT * FROM applications ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 500`;
  json(res, 200, { items: db.prepare(sql).all(...args).map(serializeApp) });
});

route('GET', '/api/admin/applications/:id', (req, res, { params }) => {
  requireAdmin(req);
  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(params.id);
  if (!row) throw new HttpError(404, '신청 내역을 찾을 수 없습니다.');
  const notes = db.prepare('SELECT id, body, author, created_at FROM notes WHERE application_id = ? ORDER BY created_at DESC').all(params.id);
  json(res, 200, { item: serializeApp(row), notes });
});

route('PATCH', '/api/admin/applications/:id', async (req, res, { params }) => {
  requireAdmin(req);
  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(params.id);
  if (!row) throw new HttpError(404, '신청 내역을 찾을 수 없습니다.');
  const body = await readBody(req);
  const { value, errors } = validateApplication(body, { partial: true });
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  const cols = ['name', 'phone', 'email', 'program', 'round', 'services', 'message', 'item_name', 'requirements', 'schedule', 'budget', 'grant', 'reference_url', 'status'];
  const COLUMN = { grant: 'grant_amount' };
  const sets = [];
  const args = [];
  for (const c of cols) if (c in value) { sets.push(`${COLUMN[c] || c} = ?`); args.push(c === 'services' ? JSON.stringify(value[c]) : value[c]); }
  if (sets.length) {
    sets.push('updated_at = ?'); args.push(nowIso());
    db.prepare(`UPDATE applications SET ${sets.join(', ')} WHERE id = ?`).run(...args, params.id);
  }
  json(res, 200, { item: serializeApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(params.id)) });
});

route('DELETE', '/api/admin/applications/:id', (req, res, { params }) => {
  requireAdmin(req);
  const r = db.prepare('DELETE FROM applications WHERE id = ?').run(params.id);
  if (!r.changes) throw new HttpError(404, '신청 내역을 찾을 수 없습니다.');
  json(res, 200, { ok: true });
});

route('POST', '/api/admin/applications/:id/notes', async (req, res, { params }) => {
  const s = requireAdmin(req);
  if (!db.prepare('SELECT id FROM applications WHERE id = ?').get(params.id)) throw new HttpError(404, '신청 내역을 찾을 수 없습니다.');
  const body = await readBody(req);
  const text = String(body.body || '').replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (text.length < 1 || text.length > 2000) throw new HttpError(422, '메모는 1~2,000자로 입력해 주세요.');
  const t = nowIso();
  const r = db.prepare('INSERT INTO notes (application_id, body, author, created_at) VALUES (?, ?, ?, ?)').run(params.id, text, s.admin.username, t);
  json(res, 201, { note: { id: Number(r.lastInsertRowid), body: text, author: s.admin.username, created_at: t } });
});

route('DELETE', '/api/admin/notes/:id', (req, res, { params }) => {
  requireAdmin(req);
  db.prepare('DELETE FROM notes WHERE id = ?').run(params.id);
  json(res, 200, { ok: true });
});

// 성공 사례
route('GET', '/api/admin/cases', (req, res) => {
  requireAdmin(req);
  json(res, 200, { items: db.prepare('SELECT * FROM cases ORDER BY sort ASC, id DESC').all().map(serializeCase) });
});
route('POST', '/api/admin/cases', async (req, res) => {
  requireAdmin(req);
  const { value, errors } = validateCase(await readBody(req));
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  const t = nowIso();
  const r = db.prepare('INSERT INTO cases (title, program, image, tasks, process, result, published, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(value.title, value.program, value.image, value.tasks, value.process, value.result, value.published, value.sort, t, t);
  json(res, 201, { item: serializeCase(db.prepare('SELECT * FROM cases WHERE id = ?').get(r.lastInsertRowid)) });
});
route('PATCH', '/api/admin/cases/:id', async (req, res, { params }) => {
  requireAdmin(req);
  const prev = db.prepare('SELECT * FROM cases WHERE id = ?').get(params.id);
  if (!prev) throw new HttpError(404, '사례를 찾을 수 없습니다.');
  const { value, errors } = validateCase(await readBody(req));
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  db.prepare('UPDATE cases SET title=?, program=?, image=?, tasks=?, process=?, result=?, published=?, sort=?, updated_at=? WHERE id=?')
    .run(value.title, value.program, value.image, value.tasks, value.process, value.result, value.published, value.sort, nowIso(), params.id);
  if (prev.image && prev.image !== value.image) removeUpload(prev.image);
  json(res, 200, { item: serializeCase(db.prepare('SELECT * FROM cases WHERE id = ?').get(params.id)) });
});
route('DELETE', '/api/admin/cases/:id', (req, res, { params }) => {
  requireAdmin(req);
  const prev = db.prepare('SELECT * FROM cases WHERE id = ?').get(params.id);
  if (!prev) throw new HttpError(404, '사례를 찾을 수 없습니다.');
  db.prepare('DELETE FROM cases WHERE id = ?').run(params.id);
  removeUpload(prev.image);
  json(res, 200, { ok: true });
});
route('POST', '/api/admin/uploads', async (req, res) => {
  requireAdmin(req);
  const body = await readBody(req, 7.5 * 1024 * 1024);
  json(res, 201, { url: saveImage(body.dataUrl) });
});

// FAQ
route('GET', '/api/admin/faqs', (req, res) => {
  requireAdmin(req);
  json(res, 200, { items: db.prepare('SELECT * FROM faqs ORDER BY sort ASC, id ASC').all().map(serializeFaq) });
});
route('POST', '/api/admin/faqs', async (req, res) => {
  requireAdmin(req);
  const { value, errors } = validateFaq(await readBody(req));
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  const t = nowIso();
  const r = db.prepare('INSERT INTO faqs (question, answer, published, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(value.question, value.answer, value.published, value.sort, t, t);
  json(res, 201, { item: serializeFaq(db.prepare('SELECT * FROM faqs WHERE id = ?').get(r.lastInsertRowid)) });
});
route('PATCH', '/api/admin/faqs/:id', async (req, res, { params }) => {
  requireAdmin(req);
  if (!db.prepare('SELECT id FROM faqs WHERE id = ?').get(params.id)) throw new HttpError(404, 'FAQ를 찾을 수 없습니다.');
  const { value, errors } = validateFaq(await readBody(req));
  if (Object.keys(errors).length) throw new HttpError(422, '입력값을 확인해 주세요.', { errors });
  db.prepare('UPDATE faqs SET question=?, answer=?, published=?, sort=?, updated_at=? WHERE id=?')
    .run(value.question, value.answer, value.published, value.sort, nowIso(), params.id);
  json(res, 200, { item: serializeFaq(db.prepare('SELECT * FROM faqs WHERE id = ?').get(params.id)) });
});
route('DELETE', '/api/admin/faqs/:id', (req, res, { params }) => {
  requireAdmin(req);
  db.prepare('DELETE FROM faqs WHERE id = ?').run(params.id);
  json(res, 200, { ok: true });
});

// ---------------------------------------------------------------- 정적 파일
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json'
};

function serveFile(res, file, req) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const ext = path.extname(file).toLowerCase();
    const isHtml = ext === '.html';
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      // 업로드 이미지는 UUID 파일명이라 장기 캐시, 나머지는 매번 재검증(배포 직후 바로 반영)
      'Cache-Control': file.startsWith(UPLOAD_DIR) ? 'public, max-age=2592000, immutable' : isHtml ? 'no-cache' : 'public, max-age=0, must-revalidate',
      'Last-Modified': st.mtime.toUTCString()
    };
    if (req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(st.mtime.toUTCString())) {
      return send(res, 304, null, headers);
    }
    const h = { ...SECURITY_HEADERS, ...headers };
    if (PROD) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    res.writeHead(200, h);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function notFound(res) {
  const file = path.join(PUBLIC_DIR, '404.html');
  fs.readFile(file, (err, buf) => send(res, 404, err ? 'Not Found' : buf, { 'Content-Type': 'text/html; charset=utf-8' }));
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return notFound(res); }
  if (rel.includes('\0')) return notFound(res);
  if (rel.startsWith('/uploads/')) {
    const name = rel.slice('/uploads/'.length);
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(name)) return notFound(res);
    return serveFile(res, path.join(UPLOAD_DIR, name), req);
  }
  if (rel === '/admin') { send(res, 301, '', { Location: '/admin/' }); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return notFound(res);
  serveFile(res, file, req);
}

// ---------------------------------------------------------------- 서버
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  try {
    if (pathname.startsWith('/api/')) {
      if (pathname.startsWith('/api/admin/')) checkCsrf(req);
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(pathname);
        if (!m) continue;
        const params = {};
        r.keys.forEach((k, i) => { params[k] = Number(m[i + 1]); });
        await r.handler(req, res, { params, query: url.searchParams });
        return;
      }
      throw new HttpError(404, '요청한 API를 찾을 수 없습니다.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method Not Allowed');
    serveStatic(req, res, pathname);
  } catch (err) {
    if (err instanceof HttpError) {
      const headers = err.status === 429 ? { 'Retry-After': '600' } : {};
      return json(res, err.status, { error: err.message, ...(err.extra || {}) }, headers);
    }
    console.error('[BizWay] 서버 오류', err);
    json(res, 500, { error: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[BizWay] http://localhost:${PORT} 에서 실행 중 (${PROD ? 'production' : 'development'})`);
});

function shutdown() { server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); }
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
