# Identity — platform administration (Hotfix 011)

## Upgrade the existing Neon dev databases

Stop npm run dev with Ctrl+C. Apply the Hotfix 011 installer from the
Orquestra-Team root. The installer checks existing file hashes and stops before
writing if another team member modified an affected file. No new dependencies
or connection strings are required.

```powershell
node tools/neon-auth.mjs deploy
node tools/neon-organizations.mjs deploy
node tools/neon-auth.mjs bootstrap-admin
npm run dev
```

At bootstrap, enter the intended administrator email, then enter and confirm
a private password (12–128 characters). No password is stored in source or
configuration. A matching existing account is promoted and its password reset;
its previous sessions are revoked. Only one platform administrator can exist.
Re-running the same command deliberately rotates that administrator's password.
The command is available only through the local CLI, using the verified dev DB;
there is no public bootstrap endpoint. Do not share the password or commit it.

The Auth migration adds platformRole (Visitor by default) and deletedAt. The
Organizations migration preserves existing organizations and membership records,
downgrades all legacy organization roles to Visitor, and deletes old invitations.
This revokes authority previously granted through self-service organizations.
Admin can reassign membership roles and issue new codes from the website.

## Website workflow

- Public registration always creates a Visitor account. Login routes the
  platform Admin to /admin and other accounts to /account.
- Admin /admin has Users and Organizations & invitations tabs.
- Users: search/select, create a Visitor account, edit name/email, optionally
  reset password, delete account, assign an organization and role directly.
  The Admin account cannot be deleted or edited through these user-management
  actions. Change the admin password via the private CLI.
- Deletion is logical: account is disabled and its sessions revoked atomically.
  The email remains reserved, and historical membership IDs remain for other
  services; inactive memberships are marked in the organization team list and
  can be removed by Admin.
- Organizations & invitations: create or rename any organization, generate a
  24-hour one-time invite for an organization and role, revoke unused codes,
  edit or remove members. Admin has authority even for old organizations.
- A Visitor signs in to /account and enters a code under Join an organization.
  Existing members can use a new code to change roles. A used/expired/revoked
  code is rejected. Role grants are scoped to the organization, never global.
- All administrative checks are enforced in the services, not only in React.
  Auth is authoritative for platformRole; Organizations validates the live
  session with Auth, and is authoritative for organization membership.
  Admin cannot be created via registration, an invite or the CRUD API.
- Frontend uses the existing same-origin cookie BFF and identity gateway.
  See the Hotfix 012 section below for the authenticated operations workspace; real event-level permissions still need the team's service integration. Email delivery/password recovery
  are not included. Codes can be copied and shared privately.

## Manual test

1. Login as Admin and create/find an organization (e.g. MSA).
2. Register a different email in incognito. Check that no Create Organization,
   invite controls or Admin panel are visible.
3. Generate a Judge invite as Admin and redeem as the Visitor. Verify Judge
   membership only in that organization. Reusing the code must fail.
4. Use Users to upgrade the account to Organizer or Staff in an organization.
   Refresh the other browser and check the new organization role.
5. Create, edit and delete a spare test user via Users. Verify password change
   and deletion revoke sessions. Confirm the deleted account cannot login.
6. Test Arabic/English and mobile layout.

## Authenticated operations (Hotfix 012)

After Hotfix 012, the organization's **Open operations** button opens
`/operations/<organizationId>`. The original mock workspace and private
local-demo link remain isolated legacy previews. The new workspace is enabled
only by the unified development runner; no extra connection strings, schema
migrations or new dependencies are required.

The API gateway revalidates the account session and the current organization
role for **every** workspace request, via Organizations and Auth. The gateway
issues a short-lived, server-only signed scope credential for the existing
operations services. It never returns that credential to the browser. HTTP
writes retain the existing authorization checks, organization/event scoping
and service validation. The browser gets a single role-filtered snapshot via
its existing HttpOnly cookies; no role dropdown or browser-generated role
claims. A deleted/demoted account is denied on its next request, even with a
previously valid session. A request already in flight can finish.

### Scope and ownership

The four remaining services (Event Planning and Exhibitions packages) are
not in the inspected baseline. This patch deliberately does not implement
another Events or Projects database. The gateway uses a distinct deterministic
test event UUID per organization, three sample project IDs, capacity 100,
and published status for **development testing only**. Operations records
are real persisted rows in the ten-service development stack, scoped to that
test event; they are not actual planned events and are not automatically
migrated to future real events. Replace the test context resolver with an
approved event/catalog API contract when the other packages are available.
Actual event-level participation policy, publication/capacity rules and the
real project/eligible-judge catalog remain integration requirements.

A role is membership-scoped. Admin can enter any organization; Organizer
can manage event operations but not create organizations or issue membership
invitations; Staff checks passes; Judge sees assigned scorecards; Visitor
can reserve their own pass, join a queue and view published results; Exhibitor
can view available floor-plan/results and notifications. The server derives
the actor and role; an account without membership gets 404. Judge selection
comes from the organization's Judge membership roster. Admin should remove
inactive memberships left by deleted users before assigning them; an inactive
account cannot log in or submit scores. The real workspace uses manual refresh
(and refresh after writes) rather than exposing operations JWTs to Socket.IO.
The legacy private demo continues its existing socket behavior.

### Test from the website

1. Login as Admin; in Organizations & invitations select MSA and open
   operations. Create a hall and confirm it remains after refresh.
2. Invite different test accounts as Visitor, Staff, Organizer, and Judge.
   Open the same organization from each account, in separate browser sessions.
3. A Visitor should see My pass, reserve a pass, and copy its code.
   Staff should see Scanner and can check that pass in/out; hall changes
   are denied. Organizer can manage halls/booths and see metrics.
4. Organizer assigns a sample project to the organization Judge. Judge can
   submit the scorecard. Organizer publishes results. Visitor refreshes
   and sees published results only.
5. Create another organization. Log in as a member only of MSA and try its
   operations URL; access must be rejected.
6. Change a user's role or remove them in Admin, then refresh their workspace.
   A stale browser cannot perform privileged operations after demotion.
