# ShuleHub Secretary Portal — Tenant Scope Register

## Core rule

Every Secretary operation must be bound to the active staff session, school and branch. The browser must not choose an arbitrary `school_id` or `branch_id` and rely on that value for authorization. The `staff-auth`, `staff-data` and `staff-communication` Edge Functions resolve those values from the verified staff session.

## Features currently exposed in the portal

- Dashboard and current school/branch identity.
- Announcements, events and library records.
- Student registry and school/branch-scoped student history.
- Teacher and class assignments.
- Timetable management.
- Result requests and the current examination/mark workflow.
- Teacher performance information backed by the active result workflow.
- Secretary-to-staff text conversations through `staff-communication`.
- School settings that use the active tenant record.

## Deferred screens

The following older screens are intentionally not exposed until their data model and server APIs are reimplemented for the current tenant schema:

- Visitor inbox, because the legacy `messages` table is not part of the current staff data contract.
- Global profile administration, because the legacy `profiles` table has no school or branch columns.
- Old NECTA imports and printed report-card screens, because their legacy result/report tables and API routes are not present in the current schema.
- Legacy exam-centre administration where no tenant-scoped centre table is available.
- Cross-table backup/restore until its table allowlist and restore process are tenant-aware.
- Secretary self-service payment screen until a school-owner/tenant billing endpoint is available.
- The former school-specific assistant screen until approval, audit and staff-session authorization are rebuilt.

Do not re-enable a deferred screen by changing its labels alone. It must use an available table/API and enforce school and branch scope before being linked from the navigation.

## Identity and branding

- The authenticated Secretary header uses the school name and branch returned with the verified staff session.
- The logo is read from the current school's `logo_path` in the public `school-logos` bucket.
- The shared sign-in screen uses neutral ShuleHub branding because the school is not known until staff authentication succeeds.
- No school name, council, exam-centre number, email address or website address is hard-coded as a default in the tenant portal.

## Release checks

- Build the portal and verify all route imports resolve.
- Test Secretary login and session refresh.
- Test two schools and two branches; verify list/read/write operations remain isolated.
- Verify text conversations are limited to staff in the same school and branch.
- Verify displayed school name, branch and logo change with the signed-in tenant.
- Verify the navigation does not expose deferred legacy screens.
