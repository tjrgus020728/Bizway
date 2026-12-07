'use strict';
// 관리자 비밀번호를 잊었을 때: 서버 PC에서 `npm run admin:reset [아이디]` 실행
// 임시 비밀번호를 새로 만들어 DATA_DIR/initial-admin-credentials.txt 에 기록하고, 모든 세션을 종료한다.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const { openDatabase } = require('../lib/db');
const sec = require('../lib/security');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
const username = (process.argv[2] || 'admin').trim();
const db = openDatabase(DATA_DIR);
const pw = sec.randomPassword();
const t = new Date().toISOString();
const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
if (existing) {
  db.prepare('UPDATE admins SET password_hash = ?, must_change = 1, updated_at = ? WHERE id = ?').run(sec.hashPassword(pw), t, existing.id);
  db.prepare('DELETE FROM sessions WHERE admin_id = ?').run(existing.id);
} else {
  db.prepare('INSERT INTO admins (username, password_hash, must_change, created_at, updated_at) VALUES (?, ?, 1, ?, ?)').run(username, sec.hashPassword(pw), t, t);
}
const file = path.join(DATA_DIR, 'initial-admin-credentials.txt');
fs.writeFileSync(file, `BizWay 관리자 임시 계정\n아이디: ${username}\n임시 비밀번호: ${pw}\n\n로그인 후 비밀번호를 변경해야 합니다. 변경 후 이 파일은 자동 삭제됩니다.\n`, { mode: 0o600 });
console.log(`임시 비밀번호를 ${file} 에 기록했습니다.`);
db.close();
