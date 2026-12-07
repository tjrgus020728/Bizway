'use strict';
// 신청서 선택지 — 서버 검증과 화면 표시에서 같은 목록을 사용한다.

const SERVICES = [
  { id: 'product-design', label: '제품 디자인', desc: '제품 외형, 컬러·소재(CMF), 사용성을 고려한 제품 디자인', output: '디자인 시안 · 렌더링' },
  { id: 'prototype', label: '시제품 제작', desc: '3D 프린팅, CNC 가공, 목업 등 검증용 시제품 제작', output: '시제품 · 목업' },
  { id: '3d-design', label: '3D 설계', desc: '시제품과 양산을 위한 3D 모델링 및 도면 작업', output: '3D 모델링 · 도면' },
  { id: 'package', label: '패키지 제작', desc: '패키지 디자인부터 인쇄·제작까지', output: '패키지 디자인 · 인쇄물' },
  { id: 'web', label: '웹 개발', desc: '브랜드 홈페이지, 랜딩페이지, 간단한 웹 서비스 개발', output: '홈페이지 · 랜딩페이지' },
  { id: 'documents', label: '행정서류 관리', desc: '견적서, 계약서, 거래명세서, 결과보고서 작성 지원', output: '집행 서류 · 보고서' },
  { id: 'etc', label: '기타 · 상담 후 결정', desc: '', output: '' }
];

const PROGRAMS = [
  '모두의창업',
  '예비창업패키지',
  '초기창업패키지',
  '창업도약패키지',
  '청년창업사관학교',
  '지자체 · 기타 지원사업',
  '해당 없음 · 준비 중'
];

const ROUNDS = [
  '1라운드',
  '2라운드',
  '파이널 라운드',
  '협약 · 사업 수행 중',
  '선정 전 · 준비 중',
  '해당 없음'
];

const BUDGETS = [
  '500만 원 미만',
  '500만 ~ 1,000만 원',
  '1,000만 ~ 3,000만 원',
  '3,000만 원 이상',
  '미정 · 상담 후 결정'
];

const STATUSES = ['신규 접수', '상담 진행', '견적 확인', '계약 완료', '제작 중', '검수 중', '납품 완료'];
// 대시보드의 "진행 중인 프로젝트" = 계약 이후 제작·검수 단계
const IN_PROGRESS_STATUSES = ['계약 완료', '제작 중', '검수 중'];

const TYPES = { consult: '무료 상담', outsource: '외주 신청' };

module.exports = { SERVICES, PROGRAMS, ROUNDS, BUDGETS, STATUSES, IN_PROGRESS_STATUSES, TYPES };
