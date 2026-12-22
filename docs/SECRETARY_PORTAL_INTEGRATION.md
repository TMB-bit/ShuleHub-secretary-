# Secretary Portal feature integration plan

## Goal
Bring the complete operational feature set from `peramihomartin288-png/mwiseco-secretary` into the ShuleHub Secretary Portal while retaining ShuleHub PIN-only sign-in and school/branch isolation.

## Non-negotiable compatibility and security
- Keep the existing ShuleHub `secretary-pin-auth` login flow. Do not restore email/password or the legacy `mwiseco_admin_session` login.
- Use the authenticated Supabase user session created by PIN authentication and enforce access through memberships/RLS.
- Scope every operational read and write to the active school and branch membership. Never trust a client-supplied school/branch ID without checking membership server-side or via RLS.
- Keep privileged operations in Edge Functions; never ship service-role/secret keys to the browser.
- Preserve existing production data, policies, RPCs, Teacher Portal contracts, and public-read allowlists.
- Do not add Google Translate or translation injection to the UI.
- Payment/subscription behavior must be mapped to ShuleHub plans before enabling; do not copy the legacy billing gate blindly.

## Feature inventory to integrate
1. Dashboard and school/branch context.
2. Student registry and student history/progression.
3. Teacher/staff profiles and teacher/class/subject assignments.
4. Examination setup, mark upload/import, result requests, results viewing and publishing.
5. Timetable builder, Excel import/export, draft autosave and publish workflow.
6. Academic analytics, teacher performance and reports/export.
7. Announcements, events, library and visitor messages.
8. Staff communication and notifications.
9. Exam centres and school settings.
10. Backup/storage usage and exports.
11. Peramiho Assistance, including approval-gated actions and audit history.
12. Payments/subscription integration, after ShuleHub billing contract review.

## Delivery sequence
- Phase A: architecture/schema audit and route/component dependency map (this document).
- Phase B: migrate shared UI, route shell, dashboard and PIN-session-aware auth/context.
- Phase C: migrate academic operations (students, teachers, assignments, exams, results, timetable).
- Phase D: migrate communication and school resources (announcements, events, library, messages, staff communication).
- Phase E: reports, analytics, backup/storage and Peramiho Assistance.
- Phase F: reconcile billing, migrate only compatible database changes, harden RLS/Edge Functions, and verify end-to-end.

## Required verification before declaring completion
- Production schema comparison and migration dry-run/review.
- Build, lint and relevant automated tests.
- Role tests: secretary can access only assigned school/branch; owner-only actions remain owner-only; another school's records are inaccessible.
- PIN login, refresh, logout, rate-limit and reset flows.
- CRUD/import/export tests for each migrated module.
- Teacher Portal compatibility checks for shared timetable/results/teacher data.
- Deployment workflow success and live smoke tests.

## Current audit findings
- The reference repository contains 236 tracked files, including 25+ page components, shared utilities, 80+ SQL migration files (including archived migrations), and multiple Edge Functions.
- The current ShuleHub Secretary Portal is a minimal React/Vite app with PIN login, membership lookup and placeholder service tiles. It does not yet contain the reference feature modules.
- The reference app uses a legacy custom admin-session proxy (`mwiseco_admin_session` / `mwiseco-admin-api`) and subscription gate. These cannot be copied as-is because ShuleHub authenticates Secretaries through Supabase Auth after PIN verification.
- Existing reference migrations must be reconciled against the live ShuleHub schema one by one; applying the whole migration directory blindly is unsafe.
