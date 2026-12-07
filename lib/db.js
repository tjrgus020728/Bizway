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
  seedFaqs(db);
  return db;
}

const DEFAULT_FAQS = [
  ['비즈웨이는 다른 외주 플랫폼과 어떻게 다른가요?',
   '일반 외주 플랫폼은 업체와 창업자를 연결하는 데서 역할이 끝나는 경우가 많습니다. 비즈웨이는 정부지원사업 참여 창업자를 기준으로 업체 선정과 비교견적, 제작 일정·검수 관리, 사업비 집행에 필요한 행정서류 작성까지 한 흐름으로 함께 진행합니다. 지원사업의 일정과 집행 방식을 고려해 외주를 설계한다는 점이 가장 큰 차이입니다.'],
  ['모두의창업 선정자만 이용할 수 있나요?',
   '아닙니다. 비즈웨이는 모두의창업 참여자를 중심으로 서비스를 설계했지만, 예비·초기창업패키지 등 다른 정부지원사업 참여자나 지원사업을 준비 중인 창업자도 이용하실 수 있습니다. 상담 신청 시 참여 중인 지원사업과 진행 단계를 알려주시면 그에 맞춰 안내드립니다.'],
  ['외주 신청은 어떻게 진행되나요?',
   '홈페이지에서 무료 상담 또는 외주 신청서를 작성하시면 담당자가 내용을 확인한 뒤 연락드립니다. 이후 상담 → 업체 매칭 → 견적·계약 → 제작 관리 → 서류 관리 → 검수·납품 순서로 진행되며, 단계마다 진행 상황을 공유해 드립니다.'],
  ['정부지원금으로 외주비를 결제할 수 있나요?',
   '외주비를 정부지원금(사업비)으로 집행할 수 있는지는 각 지원사업의 운영 지침과 전담기관의 판단에 따라 달라집니다. 비즈웨이는 해당 사업의 지침을 함께 확인하고, 집행 가능한 항목과 절차에 맞춰 견적·계약·증빙 서류를 준비할 수 있도록 돕습니다. 최종 집행 승인 여부는 전담기관이 결정하므로, 진행 전 반드시 사업 지침을 기준으로 확인합니다.'],
  ['어떤 종류의 외주를 신청할 수 있나요?',
   '제품 디자인, 시제품 제작, 3D 설계, 패키지 제작, 웹 개발과 행정서류 관리를 신청하실 수 있습니다. 목록에 없는 작업이 필요하시면 \'기타 · 상담 후 결정\'을 선택해 주세요. 상담을 통해 진행 가능 여부와 적합한 방법을 안내드립니다.'],
  ['사업비 집행에 필요한 행정서류도 지원하나요?',
   '네. 견적서, 계약서, 거래명세서, 결과보고서 등 실제 거래와 사업비 집행에 필요한 서류 작성을 지원합니다. 다만 지원사업마다 요구하는 서류와 양식이 다르므로, 해당 사업의 지침과 전담기관 안내를 기준으로 준비합니다.'],
  ['제작 결과물이 만족스럽지 않으면 어떻게 하나요?',
   '계약 단계에서 과업 범위, 수정 횟수, 검수 기준을 미리 정하고, 제작 중간에 검수를 진행해 문제를 조기에 확인합니다. 결과물이 합의한 기준에 맞지 않으면 계약 조건에 따라 수정을 요청하며, 비즈웨이가 창업자와 업체 사이에서 조율을 돕습니다.'],
  ['기존에 거래하던 외주업체도 이용할 수 있나요?',
   '네. 이미 거래 중인 업체가 있다면 그 업체와의 프로젝트 관리와 행정서류 작업만 따로 신청하실 수 있습니다. 해당 업체로 사업비 집행이 가능한지는 지원사업 지침에 따라 함께 확인합니다.'],
  ['서비스 이용 비용은 어떻게 결정되나요?',
   '상담은 무료입니다. 이용 비용은 외주 범위와 제작 난이도, 프로젝트 관리 및 서류 지원 범위에 따라 달라지며, 상담 후 견적으로 안내드립니다. 업체 제작비와 비즈웨이 서비스 비용은 견적 단계에서 구분해 투명하게 안내드립니다.']
];

function seedFaqs(db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM faqs').get();
  if (n > 0) return;
  const now = new Date().toISOString();
  const ins = db.prepare('INSERT INTO faqs (question, answer, published, sort, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?)');
  DEFAULT_FAQS.forEach(([q, a], i) => ins.run(q, a, (i + 1) * 10, now, now));
}

module.exports = { openDatabase };
