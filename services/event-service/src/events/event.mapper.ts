import { Event } from './schemas/event.schema';

// The STABLE response of GET /events/:id (see docs/contracts/package-2-event-planning.md).
// Mazen's exhibitor-service and Registration rely on these names – only ever ADD fields.
export interface EventResponse {
  id: string;
  title: string;
  slug: string;
  status: string;
  type: string;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  organizationId: string;
  capacity: number;
  venueName: string | null;
  coverImageUrl: string | null;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  // extra (optional for consumers)
  description: string | null;
  publishedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function toEventResponse(e: Event): EventResponse {
  return {
    id: e.id,
    title: e.title,
    slug: e.slug,
    status: e.status,
    type: e.type,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    timezone: e.timezone ?? 'Africa/Cairo',
    organizationId: e.organizationId,
    capacity: e.capacity,
    venueName: e.venueName ?? null,
    coverImageUrl: e.coverImageUrl ?? null,
    registrationOpensAt: e.registrationOpensAt ?? null,
    registrationClosesAt: e.registrationClosesAt ?? null,
    description: e.description ?? null,
    publishedAt: e.publishedAt ?? null,
    createdAt: e.createdAt ?? null,
    updatedAt: e.updatedAt ?? null,
  };
}
