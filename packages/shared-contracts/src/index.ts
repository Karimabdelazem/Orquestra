export const ports = {
  events: 4003,
  schedules: 4004,
  registrations: 4005,
  checkins: 4006,
  venues: 4007,
  crowd: 4008,
  exhibitors: 4009,
  recommendations: 4010,
  judging: 4011,
  awards: 4012,
  notifications: 4013,
  analytics: 4014,
  audit: 4015,
} as const;
export type Route = keyof typeof ports;
export type Role =
  "Visitor" | "Staff" | "Judge" | "Organizer" | "Admin" | "Exhibitor";
export type Scope = { organizationId: string; eventId: string };
export type Project = { id: string; name: string };
export type Actor = Scope & {
  sub: string;
  role: Role;
  capacity: number;
  published: boolean;
  projects: Project[];
  judgeIds: string[];
};
export type Hall = { id: string; name: string; capacity: number };
export type Action = "entry" | "exit" | "zone-enter" | "zone-exit";
export const producers = {
  "project.published": "exhibitor-service",
  "event.published": "event-service",
  "event.updated": "event-service",
  "event.cancelled": "event-service",
  "registration.confirmed": "registration-service",
  "registration.cancelled": "registration-service",
  "visitor.checked_in": "checkin-service",
  "visitor.checked_out": "checkin-service",
  "visitor.zone_entered": "checkin-service",
  "visitor.zone_exited": "checkin-service",
  "evaluation.submitted": "judging-service",
  "awards.published": "awards-service",
} as const;
export type Topic = keyof typeof producers;
export const subscriptions: Partial<Record<Route, Topic[]>> = {
  audit: Object.keys(producers) as Topic[],
  recommendations: ["project.published","event.published","event.updated","event.cancelled"],
  registrations: ["visitor.checked_out"],
  crowd: [
    "visitor.zone_entered",
    "visitor.zone_exited",
    "visitor.checked_out",
    "registration.cancelled",
  ],
  analytics: [
    "registration.confirmed",
    "registration.cancelled",
    "visitor.checked_in",
    "visitor.checked_out",
    "evaluation.submitted",
  ],
  notifications: [
    "event.published",
    "registration.confirmed",
    "registration.cancelled",
    "visitor.checked_in",
    "visitor.checked_out",
    "awards.published",
  ],
  awards: ["evaluation.submitted"],
};
export type Payload = Scope & {
  title?: string;
  summary?: string;
  category?: string;
  tags?: string[];
  coverImageUrl?: string | null;
  publishedAt?: string;
  startsAt?: string;
  endsAt?: string;
  capacity?: number;
  status?: string;
  visitorId?: string;
  registrationId?: string;
  scanId?: string;
  zoneId?: string;
  leaseId?: string;
  revision?: number;
  evaluationId?: string;
  projectId?: string;
  total?: number;
};
export type Message = {
  messageId: string;
  type: Topic;
  version: 1;
  producer: string;
  occurredAt: string;
  data: Payload;
};
