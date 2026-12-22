# Secretary Portal — Reference Parity Register

## Objective and authority

The implementation reference is `peramihomartin288-png/mwiseco-secretary` (default branch `main`). The ShuleHub Secretary Portal must reproduce the reference product's complete user-facing feature set, workflows, navigation structure, and visual language. This register is the acceptance checklist; a module is not complete merely because a menu tile exists.

Reference snapshot audited on 2026-12-22:
- 236 tracked files in the reference repository.
- 48 active files under `src/` (excluding the historical `src.backup/` tree).
- 31 active page components.
- 10 Supabase Edge Function entrypoints.
- 100 SQL migrations and 19 archived migration files.
- ShuleHub Secretary Portal currently has a small PIN/password-login shell and school membership list; its operational tiles are placeholders.

## Non-negotiable ShuleHub adaptations

These are compatibility boundaries, not permission to omit reference features:
1. Keep ShuleHub Secretary authentication: Secretary enters the owner-created password only (legacy numeric PIN remains accepted where already supported). Do not restore reference email login, Google OAuth, `mwiseco_admin_session`, or the legacy admin API proxy.
2. Use the authenticated Supabase session, active membership, school ID, and branch ID. Every operation must be scoped to the authenticated Secretary's permitted school/branch and protected by RLS or a session-validating Edge Function.
3. Keep owner-only controls owner-only. A Secretary must not gain owner account, credential, billing configuration, or global administration privileges simply because the reference app exposes an admin action.
4. Preserve existing ShuleHub database records, RLS policies, RPCs, Edge Functions, and Teacher Portal contracts. Reconcile every reference migration against the live ShuleHub schema before adapting it; never bulk-apply the reference migration directory.
5. Keep privileged keys server-side. No service-role key or private secret in browser code.
6. Do not add Google Translate, automatic translation injection, or the reference translation service to the ShuleHub UI.
7. Reproduce reference layout, navigation, page hierarchy, responsive behavior, and interactions. ShuleHub branding and the agreed Secretary login are the only expected product-shell adaptations unless the owner approves more.

## Active reference route/page inventory

The following 31 active page components are in the reference `src/` tree and must be accounted for:

| Area | Reference page/component | Required parity |
|---|---|---|
| Access | `pages/Login.tsx` | Adapt the post-login experience to ShuleHub's password-only session; preserve the portal's page composition where compatible. |
| Overview | `pages/Dashboard.tsx` | Dashboard cards, operational summaries, shortcuts, and school context. |
| Students | `pages/StudentsManagement.tsx` | Student registry, search/filter, records, history/progression, and available bulk workflows. |
| Staff | `pages/profiles/ProfilesList.tsx` | Teacher/staff profiles, listing, details, and permitted profile actions. |
| Assignments | `pages/TeacherAssignments.tsx` | Teacher, class/form, subject and student allocation workflows. |
| Exams | `pages/ExaminationManagement.tsx` | Exam setup/management and upload/progress workflow. |
| Result requests | `pages/ResultsRequests.tsx` | Result request creation, review/status, and related allocation workflows. |
| Results | `pages/results/ResultsList.tsx` | Search, view, filter, and manage result records. |
| Result upload | `pages/results/UploadResults.tsx` | Spreadsheet/manual import, validation, preview, and submission. |
| Result detail | `pages/results/ViewResultDetails.tsx` | Detailed student/exam result view. |
| Timetable | `pages/TimetableManagement.tsx` | Timetable builder, slots/streams, draft/autosave, import/export, and publish. |
| Analytics | `pages/AcademicAnalytics.tsx` | Academic performance metrics and comparisons. |
| Teacher performance | `pages/TeacherPerformance.tsx` | Teacher progress/performance and related summaries. |
| Reports hub | `pages/reports/ReportsPage.tsx` | Reports landing and report workflows. |
| Report generator | `pages/reports/ReportGenerator.tsx` | Report generation and filters. |
| Report info | `pages/reports/ReportInfoForm.tsx` | School/report metadata capture. |
| Report preview | `pages/reports/ReportPreview.tsx` | Preview before export/issue. |
| Report results | `pages/reports/ReportResults.tsx` | Results data used by reports. |
| Report list | `pages/reports/ReportListPage.tsx` | Saved/generated report listing. |
| Report export | `pages/reports/ReportExportPage.tsx` | Export/download flows. |
| School reports panel | `pages/reports/SchoolReportsPanel.tsx` | School-level report panel. |
| Announcements | `pages/announcements/AnnouncementsList.tsx` | Create, list, edit, publish, and manage announcements/attachments. |
| Events | `pages/events/EventsList.tsx` | School events management. |
| Library | `pages/library/LibraryList.tsx` | Library/resource records and attachments. |
| Visitor messages | `pages/messages/MessagesList.tsx` | Read and manage messages from visitors/public site. |
| Staff communication | `pages/StaffCommunication.tsx` | Secretary–teacher messaging, notifications, and supported push workflows. |
| Exam centres | `pages/exam_centres/ExamCentresList.tsx` | Exam-centre records and management. |
| Settings | `pages/settings/SettingsForm.tsx` | School settings and supported configuration. |
| Backup/storage | `pages/BackupPage.tsx` | Backup/export and storage usage tools. |
| Payments | `pages/Payments.tsx` | Map supported billing/payment actions to ShuleHub's central billing contract; do not copy legacy subscription enforcement. |
| Peramiho Assistance | `pages/PeramihoAssistance.tsx` | Assistant chat, history, streaming progress, safe data actions, approvals and audit trail. |

## Shared active source files to reconcile

- `src/App.tsx`: route table, lazy loading, protected routes and access gating.
- `src/components/layout/AppLayout.tsx`: full navigation groups, sidebar, active-page labels, responsive layout and logout.
- `src/hooks/useAuth.ts`: legacy auth must be replaced with ShuleHub session/membership context, not copied.
- `src/lib/supabase.ts`: use ShuleHub's existing environment/client conventions.
- `src/lib/excel.ts`, `src/lib/timetable.ts`, `src/lib/studentSort.ts`: preserve and adapt spreadsheet, timetable and sorting utilities where used.
- `src/components/DownloadAppButton.tsx`: assess and reproduce the install/download affordance if part of the reference shell.
- `src/App.css`, `src/index.css`: reproduce the reference design system and responsive styles, while retaining ShuleHub brand requirements.
- `src/lib/translatePublicText.ts` and translation Edge Function: explicitly excluded from the ShuleHub UI migration.

## Reference Edge Function inventory

Each function must be reviewed for its frontend callers, request/response contract, database objects, privilege level, and security behavior. Adapt functionality to ShuleHub's existing functions/schema rather than copying legacy authentication.

1. `mwiseco-admin-api` — legacy admin API/session proxy; do not port its auth/session model.
2. `mwiseco-mock-test` — mock/test workflows; determine whether a ShuleHub equivalent is required.
3. `mwiseco-payment` — legacy payment integration; map only supported provider behavior to ShuleHub billing.
4. `payment-callback` — payment webhook/callback behavior; reconcile with ShuleHub's central billing/webhook pipeline.
5. `peramiho-assistance` — assistant backend, model interaction, data operations and approvals; port only after security/schema reconciliation.
6. `result-request-admin` — result request workflows; map to ShuleHub result-request and allocation tables/functions.
7. `staff-communication` — staff messages/notifications; preserve compatibility with Teacher Portal.
8. `storage-usage` — storage metrics; map to ShuleHub storage/bucket layout.
9. `translate-public-content` — excluded; no Google Translate or translation injection in ShuleHub UI.
10. `uploadcare-storage` — external storage integration; review provider dependency and map to ShuleHub-approved storage before enabling.

## Migration inventory and database policy

The reference has 100 active SQL migrations plus 19 archived migration files. This count is a repository inventory, not approval to execute them. Build a migration-by-migration reconciliation table before any schema changes. For every migration record:
- source filename and objects changed;
- whether the object already exists in ShuleHub;
- equivalent ShuleHub table/RPC/function, if any;
- RLS, grants, triggers, indexes and security-definer implications;
- whether the behavior is needed by an active reference feature;
- additive adaptation required, data migration risk, and rollback plan;
- validation result against the live ShuleHub schema.

Archived migrations are historical evidence only and must not be applied automatically. Existing ShuleHub tables and contracts take precedence where equivalent functionality already exists.

## Delivery phases

### Phase 1 — source-to-target parity audit
- Freeze this reference snapshot and enumerate every active route, component, utility, function, and migration.
- Inspect each active page's imports, child components, hooks, data tables, RPCs, and Edge Function calls.
- Inspect the ShuleHub schema, RLS, functions, auth and Teacher Portal contracts.
- Mark every feature as: not started, in progress, implemented, or verified. Do not label a feature complete based on a placeholder.

### Phase 2 — shared shell and visual parity
- Rebuild the reference navigation/layout and page shell in ShuleHub.
- Preserve the ShuleHub password-only login and session handling.
- Implement school/branch context switching only where the user's memberships authorize it.
- Reproduce responsive behavior and shared design components.

### Phase 3 — academic workflows
- Students/history/progression.
- Staff profiles and teacher/class/subject assignments.
- Exams, result requests, marks import, results list/details/publishing.
- Timetable builder, import/export, draft/autosave and publish.
- Analytics, teacher performance and all report subpages.

### Phase 4 — communication and school resources
- Announcements, events, library, visitor messages.
- Staff communication, notifications and supported push behavior.
- Exam centres and school settings.

### Phase 5 — operations and assistant
- Backup/storage/export.
- Peramiho Assistance chat/history/streaming and approval-based actions.
- Payments mapped to the ShuleHub billing model.
- Reconcile each required Edge Function with ShuleHub's security model.

### Phase 6 — parity verification and release
- Compare every reference route and workflow against the ShuleHub implementation.
- Run build, lint, tests, RLS/isolation checks, role checks, import/export tests, and Teacher Portal compatibility tests.
- Run staging smoke tests before production deployment.
- Verify deployed URL and real user workflows; report any unverified item as pending.

## Acceptance rule

The project is not complete until every active reference page, navigation entry, feature workflow, and required backend behavior has a matching ShuleHub implementation and a recorded verification result. A build passing alone is not feature parity.


## Implementation status (updated 2026-12-22)

This status is based on code committed to `feat/secretary-reference-parity`; it is not a production-release claim.

| Reference area | Current status | Evidence / remaining work |
|---|---|---|
| Reference inventory and acceptance register | Implemented | This document. |
| Responsive portal shell and grouped navigation | Implemented in branch | `src/App.jsx`, `src/style.css`; visual comparison still required. |
| Password-only ShuleHub authentication | Preserved | Existing `secretary-pin-auth` flow retained. |
| School/branch membership context | Implemented in branch | Active memberships loaded; selector shown when multiple assignments exist. |
| Dashboard | First migration slice implemented | Live counts and recent student list use ShuleHub's school/branch-scoped tables. |
| Students | List + create/edit slice | History, progression, bulk import, advanced filters and end-to-end role tests remain. |
| Teachers/profiles | List + create/edit slice | Account linking, complete profile workflows and performance views remain. |
| Classes | List + create/edit slice | Academic-year and level-specific workflows remain. |
| Subjects | List + create/edit slice | Curriculum catalogue selection and complete assignment flows remain. |
| Exams | List + create/edit slice | Full reference exam setup and upload progress workflow remain. |
| Results | Scoped list only | Import, validation, request allocation, publishing, detail views and report logic remain. |
| Timetable | Scoped list only | Builder, activity slots, streams, draft autosave, Excel import/export and publish remain. |
| Attendance | Scoped list only | Attendance marking and class/student workflows remain. |
| Teacher-subject assignments | Scoped list only | Full assignment workflow remains. |
| Announcements, events, library, visitor messages, staff communication | Not migrated | ShuleHub currently has no equivalent public tables in the inspected schema; reconcile required schema and backend first. |
| Exam centres, analytics, teacher performance, reports | Not migrated | Requires feature/data-contract mapping and parity implementation. |
| Backup/storage | Not migrated | Requires storage bucket and safe export review. |
| Peramiho Assistance | Not migrated | Requires approval/audit backend and security review. |
| Payments | Not migrated | Must map to ShuleHub central billing; legacy subscription gates are excluded. |
| Reference Edge Functions and SQL migrations | Not migrated | Individual contract and schema reconciliation required; no reference migrations were blindly applied. |
| Production deployment and live smoke tests | Pending | Draft PR build only; no production merge/deploy is claimed. |

