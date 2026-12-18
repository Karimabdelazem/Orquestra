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
  Event/operations preview remains separate; real event-level permissions
  still need the team's service integration. Email delivery/password recovery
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
