# CGMA #12642 통합 후보 — 운영 전환 보류 (2026-12-17)

Base: cheonggye-market main adec223cf9a3d3ac27d7811cce5d3a1354e8c352
Task: ai/chatgpt/cgma-10460-roster-participation 66157f8

## 검증 범위
- 최신 홈페이지 일정 연동과 축소된 더보기, 총회 출석 QR, 역할별 기존 공개 신청 및 참석 관리 UI를 유지하면서 정회원 확인/심사, 신규 가입비·연회비 확인, 별도의 계정 승인, 자료 확인을 통합.
- 대상 코드 테스트 55/55 통과. 전체 로컬 Node 테스트 333/344 통과, 실패 11개는 최신 main에도 동일하게 존재(기준 305/319, 14 실패).
- 격리된 Playwright/Chrome 합성 자료만 사용하여 320/360/390/768/1280px, 회장/임원/회원/익명, 정회원 조회·심사, 특별 참여 및 회비 확인, 자료의 승인·미승인·오래된 공개본, 홈페이지 메뉴/회의 opt-in 검증 통과. 실데이터·실운영 쓰기 없음.

## RELEASE BLOCKER — DRAFT / DO NOT MERGE OR DEPLOY
- 20261215_cgma_assembly_2026_role_priority_reports.sql의 최종 read/context 정의가 20261201*_verified/materials 정의를 덮어쓴다. 현재 합성 UI는 플래그가 없는 운영 호환 모드와 명시된 제한 모드 모두 통과했으나, 전체 마이그레이션을 실행한 DB에서 rosterParticipationVersion / rosterParticipationPaused / materialsReleaseVersion을 실제로 제공하는 검증은 아직 없다.
- 20261202 공개 RSVP, 20261209 write/attendance set/add/merge와 20261214 QR checkin은 더 최신 사용자 요청에 따른 현행 동작이다. 검증 모드가 켜졌을 때 이름만으로 확인된 본인/점포 및 납부 확인을 우회하거나, 정회원 전용 자료를 직접 노출하거나, 미확인 참석에 기념품을 지급하지 못하도록 최종 DB 함수와 권한을 함께 조정하고 격리된 전체 순서 SQL 테스트를 추가해야 한다.
- 공개 신청/QR 운영을 유지하는 기존 모드와 정회원 검증 시의 승인 절차는 구분할 것. 운영 플래그를 추정하여 활성화하지 말 것; 이미 있는 출석/기념품/회비 데이터는 삭제 또는 재발급 금지.
- 기존 CI 실패 11개 및 중앙 #10660 Supabase Local CI baseline failure도 확인할 것. #12643 중앙 CI는 24개 성공, 스테이징 관련 2개 skipped; 실운영 스테이징 검증은 아직 없음.
- CGMA owner PR #238은 draft 유지. EKODI 중앙 #12642와 #10660/#12643 통합 경계 검증 후만 운영 전환.