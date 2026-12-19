import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Role } from '../services/exhibitor-service/src/common/roles';
import { assertCanManage, assertEditable, canTransition, canView } from '../services/exhibitor-service/src/projects/project-rules';
import { ProjectStatus as S } from '../services/exhibitor-service/src/projects/project-status';

describe('project rules', () => {
  it('only draft and rejected projects are editable', () => {
    expect(() => assertEditable(S.Draft)).not.toThrow();
    expect(() => assertEditable(S.Rejected)).not.toThrow();
    for (const s of [S.Submitted, S.Approved, S.Published]) expect(() => assertEditable(s)).toThrow(ConflictException);
  });

  it('follows draft → submitted → approved → published (and reject paths)', () => {
    expect(canTransition(S.Draft, S.Submitted)).toBe(true);
    expect(canTransition(S.Submitted, S.Approved)).toBe(true);
    expect(canTransition(S.Submitted, S.Rejected)).toBe(true);
    expect(canTransition(S.Rejected, S.Submitted)).toBe(true);
    expect(canTransition(S.Approved, S.Published)).toBe(true);
    expect(canTransition(S.Draft, S.Published)).toBe(false); // cannot publish a draft
    expect(canTransition(S.Submitted, S.Published)).toBe(false); // must be approved first
    expect(canTransition(S.Published, S.Draft)).toBe(false);
  });

  it('organizers and admins are scoped to the selected organization and event', () => {
    const p = { organizationId: 'org-a',eventId:'event-a' };
    expect(() => assertCanManage({ sub: 'o', roles: [Role.Organizer], organizationId: 'org-a' }, p)).not.toThrow();
    expect(() => assertCanManage({ sub: 'o', roles: [Role.Organizer], organizationId: 'org-b' }, p)).toThrow(ForbiddenException);
    expect(() => assertCanManage({ sub: 'x', roles: [Role.Exhibitor], organizationId: 'org-a' }, p)).toThrow(ForbiddenException);
    expect(() => assertCanManage({ sub:'a',roles:[Role.Admin],organizationId:'org-a',eventId:'event-a' }, p)).not.toThrow();
    expect(() => assertCanManage({ sub:'a',roles:[Role.Admin],organizationId:'org-a',eventId:'event-b' }, p)).toThrow(ForbiddenException);
  });

  it('drafts are visible only to the owner and the organizers', () => {
    const draft = { status: S.Draft, ownerId: 'me', organizationId: 'org-a' };
    expect(canView(undefined, draft)).toBe(false);
    expect(canView({ sub: 'me', roles: [Role.Exhibitor] }, draft)).toBe(true);
    expect(canView({ sub: 'other', roles: [Role.Exhibitor] }, draft)).toBe(false);
    expect(canView(undefined, { ...draft, status: S.Published })).toBe(true);
  });
});
