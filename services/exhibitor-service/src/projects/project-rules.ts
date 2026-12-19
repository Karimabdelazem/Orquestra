import { ConflictException, ForbiddenException } from '@nestjs/common';
import { AuthUser, Role } from '../common/roles';
import { ProjectStatus } from './project-status';

// Pure business rules (no database) – every rule is unit-tested in test/project-rules.spec.ts.

const EDITABLE: ProjectStatus[] = [ProjectStatus.Draft, ProjectStatus.Rejected];

/** The owner may edit only while the project is a draft or was rejected (to fix it and resubmit). */
export function assertEditable(status: ProjectStatus): void {
  if (!EDITABLE.includes(status)) {
    throw new ConflictException({
      code: 'PROJECT_LOCKED',
      message: `A ${status} project cannot be edited (only draft or rejected projects can)`,
    });
  }
}

const TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  [ProjectStatus.Draft]: [ProjectStatus.Submitted],
  [ProjectStatus.Rejected]: [ProjectStatus.Submitted],
  [ProjectStatus.Submitted]: [ProjectStatus.Approved, ProjectStatus.Rejected],
  [ProjectStatus.Approved]: [ProjectStatus.Published, ProjectStatus.Rejected],
  [ProjectStatus.Published]: [],
};

export function canTransition(from: ProjectStatus, to: ProjectStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: ProjectStatus, to: ProjectStatus): void {
  if (!canTransition(from, to)) {
    throw new ConflictException({
      code: 'INVALID_STATUS_TRANSITION',
      message: `A project cannot go from "${from}" to "${to}"`,
    });
  }
}

export function isAdmin(user?: AuthUser): boolean {
  return !!user?.roles?.includes(Role.Admin);
}

export function isOrganizer(user?: AuthUser): boolean {
  return !!user?.roles?.some((r) => r === Role.Organizer || r === Role.Admin);
}

/** Organizers act only on projects of their own organization; admins act everywhere. */
export function canManage(user: AuthUser | undefined, project: { organizationId?: string | null }): boolean {
  if (user?.eventId && user.eventId !== (project as {eventId?:string}).eventId) return false;
  return isOrganizer(user) && !!user?.organizationId && user.organizationId === project.organizationId;
}

export function assertCanManage(user: AuthUser, project: { organizationId?: string | null }): void {
  if (!canManage(user, project)) {
    throw new ForbiddenException({
      code: 'FORBIDDEN_ORGANIZATION',
      message: 'Only organizers of the event organization can review this project',
    });
  }
}

export function isOwner(user: AuthUser | undefined, project: { ownerId: string }): boolean {
  return !!user && user.sub === project.ownerId && (!user.eventId || user.eventId === (project as {eventId?:string}).eventId);
}

/** Who may see a project: everybody once published; before that only its owner and the event's organizers. */
export function canView(
  user: AuthUser | undefined,
  project: { status: ProjectStatus; ownerId: string; organizationId?: string | null },
): boolean {
  return project.status === ProjectStatus.Published || isOwner(user, project) || canManage(user, project);
}
