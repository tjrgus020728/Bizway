'use strict';
// 신청서 선택지와 기본 FAQ는 public/assets/defaults.json 한 곳에서 관리한다.
// (서버 검증, 화면 표시, 서버 없이 띄우는 GitHub Pages 버전이 같은 파일을 사용)
const defaults = require('../public/assets/defaults.json');

const SERVICES = defaults.services;
const PROGRAMS = defaults.programs;
const ROUNDS = defaults.rounds;
const BUDGETS = defaults.budgets;
const GRANTS = defaults.grants;
const STATUSES = defaults.statuses;
const DEFAULT_FAQS = defaults.faqs;
// 대시보드의 "진행 중인 프로젝트" = 계약 이후 제작·검수 단계
const IN_PROGRESS_STATUSES = ['계약 완료', '제작 중', '검수 중'];

const TYPES = { consult: '무료 상담', outsource: '외주 신청' };

module.exports = { SERVICES, PROGRAMS, ROUNDS, BUDGETS, GRANTS, STATUSES, IN_PROGRESS_STATUSES, TYPES, DEFAULT_FAQS };
