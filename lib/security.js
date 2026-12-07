'use strict';
const crypto = require('node:crypto');

// ---- 비밀번호 해시 (scrypt) ----
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

function verifyPassword(password, stored) {
  try {
    const [alg, N, r, p, saltB64, keyB64] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const expected = Buffer.from(keyB64, 'base64');
    const key = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

// 존재하지 않는 계정에도 같은 시간을 쓰도록 하는 더미 해시
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

function passwordPolicyError(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return '비밀번호는 10자 이상이어야 합니다.';
  if (pw.length > 128) return '비밀번호가 너무 깁니다.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return '비밀번호는 영문과 숫자를 모두 포함해야 합니다.';
  return null;
}

function randomPassword() {
  // 혼동되는 문자를 뺀 16자
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.randomBytes(16);
  for (const b of bytes) out += chars[b % chars.length];
  return out.slice(0, 8) + '7' + out.slice(8, 15);
}

// ---- 세션 ----
function newToken() {
  return crypto.randomBytes(32).toString('base64url');
}
function tokenHash(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// ---- 간단한 메모리 기반 속도 제한 ----
class RateLimiter {
  constructor({ windowMs, max }) {
    this.windowMs = windowMs;
    this.max = max;
    this.hits = new Map();
    setInterval(() => this.sweep(), 60_000).unref();
  }
  sweep() {
    const now = Date.now();
    for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
  }
  check(key) {
    const now = Date.now();
    const v = this.hits.get(key);
    if (!v || v.reset < now) return { limited: false };
    return { limited: v.count >= this.max, retryAfter: Math.ceil((v.reset - now) / 1000) };
  }
  hit(key) {
    const now = Date.now();
    let v = this.hits.get(key);
    if (!v || v.reset < now) { v = { count: 0, reset: now + this.windowMs }; this.hits.set(key, v); }
    v.count += 1;
    return v.count;
  }
  clear(key) { this.hits.delete(key); }
}

module.exports = { hashPassword, verifyPassword, DUMMY_HASH, passwordPolicyError, randomPassword, newToken, tokenHash, RateLimiter };
