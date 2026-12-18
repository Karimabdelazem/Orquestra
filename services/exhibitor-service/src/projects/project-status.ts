// Project lifecycle states. The values match the PostgreSQL enum "ProjectStatus"
// (prisma/schema.prisma) and the wire contract used by the frontend.
export const ProjectStatus = {
  Draft: 'draft',
  Submitted: 'submitted',
  Approved: 'approved',
  Rejected: 'rejected',
  Published: 'published',
} as const;

export type ProjectStatus = (typeof ProjectStatus)[keyof typeof ProjectStatus];

/** Commit saved from the last signed GitHub push (stored as JSONB). */
export interface LastCommit {
  sha?: string;
  message?: string;
  author?: string;
  url?: string;
  at?: string;
  branch?: string;
}
