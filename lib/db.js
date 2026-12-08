'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function openDatabase(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'bizway.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS applications (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no    TEXT NOT NULL UNIQUE,
      type          TEXT NOT NULL CHECK (type IN ('consult','outsource')),
      name          TEXT NOT NULL,
      phone         TEXT NOT NULL,
      email         TEXT NOT NULL,
      program       TEXT NOT NULL,
      round         TEXT NOT NULL,
      services      TEXT NOT NULL DEFAULT '[]',
      message       TEXT NOT NULL DEFAULT '',
      item_name     TEXT NOT NULL DEFAULT '',
      requirements  TEXT NOT NULL DEFAULT '',
      schedule      TEXT NOT NULL DEFAULT '',
      budget        TEXT NOT NULL DEFAULT '',
      grant_amount  TEXT NOT NULL DEFAULT '',
      reference_url TEXT NOT NULL DEFAULT '',
      status        TEXT NOT NULL DEFAULT '신규 접수',
      consent_privacy  INTEGER NOT NULL DEFAULT 0,
      consent_marketing INTEGER NOT NULL DEFAULT 0,
      consent_at    TEXT NOT NULL,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_app_created ON applications(created_at);

    CREATE TABLE IF NOT EXISTS notes (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      body           TEXT NOT NULL,
      author         TEXT NOT NULL,
      created_at     TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      program     TEXT NOT NULL DEFAULT '',
      image       TEXT NOT NULL DEFAULT '',
      tasks       TEXT NOT NULL DEFAULT '',
      process     TEXT NOT NULL DEFAULT '',
      result      TEXT NOT NULL DEFAULT '',
      published   INTEGER NOT NULL DEFAULT 1,
      sort        INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      question    TEXT NOT NULL,
      answer      TEXT NOT NULL,
      published   INTEGER NOT NULL DEFAULT 1,
      sort        INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      must_change   INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash  TEXT PRIMARY KEY,
      admin_id    INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      expires_at  INTEGER NOT NULL,
      created_at  INTEGER NOT NULL
    );
  `);
  // 이전 버전 DB에 없는 칼럼 추가
  const appCols = db.prepare('PRAGMA table_info(applications)').all().map(c => c.name);
  if (!appCols.includes('grant_amount')) db.exec("ALTER TABLE applications ADD COLUMN grant_amount TEXT NOT NULL DEFAULT ''");
  seedFaqs(db);
  return db;
}

const { DEFAULT_FAQS } = require('./options');

function seedFaqs(db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM faqs').get();
  if (n > 0) return;
  const now = new Date().toISOString();
  const ins = db.prepare('INSERT INTO faqs (question, answer, published, sort, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?)');
  DEFAULT_FAQS.forEach((f, i) => ins.run(f.question, f.answer, (i + 1) * 10, now, now));
}

module.exports = { openDatabase };
