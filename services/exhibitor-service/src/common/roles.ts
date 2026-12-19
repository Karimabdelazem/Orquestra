// Mirror of the five roles in the Orquestra documentation. Move to packages/shared-contracts.
export enum Role {
  Staff = 'staff',
  Admin = 'admin',
  Organizer = 'organizer',
  Visitor = 'visitor',
  Exhibitor = 'exhibitor',
  Judge = 'judge',
}

export interface AuthUser {
  sub: string; // user id
  email?: string;
  roles: Role[];
  organizationId?: string;
  eventId?: string;
}
