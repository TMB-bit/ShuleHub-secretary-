# ShuleHub Secretary Portal — Tenant Integration

## Goal

Keep the Secretary portal multi-school and multi-branch by making school identity, data access, communication and permissions derive from the authenticated staff session.

## Authentication and scope

- Keep the ShuleHub staff PIN/password login through `staff-auth`.
- The browser stores the staff token as a session credential; requests send it in `x-staff-token`.
- `staff-auth` validates active staff, school and branch status.
- `staff-data` applies the session's `school_id` and `branch_id` to permitted table operations and enforces role permissions.
- `staff-communication` validates the same staff session and checks conversation membership in the same school and branch.
- Never copy legacy administrator session keys or allow client-supplied tenant IDs to authorize access.

## School identity

- The navigation header reads school name, branch name and logo path from the verified staff session.
- School logos are served from the public `school-logos` bucket using the school's own object path.
- The login screen uses generic ShuleHub identity before a staff account is authenticated.
- School names, district/council, registration numbers and contact details must come from that school's record or be left empty. Do not fill them with example-school data.

## Active modules

Dashboard, announcements, events, library, students, teacher assignments, timetable, result requests, examination workflow, teacher performance, school settings and staff-to-staff communication.

## Deferred legacy modules

Visitor inbox, global profile management, legacy NECTA/report import/export, old exam-centre administration, broad backup/restore, Secretary billing UI and the former school-specific assistant are not linked in navigation. Their prior implementations relied on legacy tables or API/session flows that are not part of the active tenant contract. They must be rebuilt against the current schema and server-side tenant checks before being exposed again.

## Release verification

1. Run the production build and inspect the route bundle.
2. Verify login, refresh, sign-out, rate limiting and expired-session handling.
3. Test read/write isolation with separate schools and branches.
4. Test one-to-one staff communication across the same branch, and confirm cross-branch access is rejected.
5. Confirm the school name, branch and logo shown after login are from the authenticated tenant.
6. Verify all deferred screens redirect to the dashboard rather than rendering legacy data.
