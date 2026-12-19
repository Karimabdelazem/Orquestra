import { Session } from './schemas/session.schema';

export interface SessionResponse {
  id: string;
  eventId: string;
  title: string;
  description: string | null;
  speakers: { name: string; title?: string }[];
  room: string;
  track: string | null;
  startsAt: Date;
  endsAt: Date;
  status: string;
  delayMinutes: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function toSessionResponse(s: Session): SessionResponse {
  return {
    id: s.id,
    eventId: s.eventId,
    title: s.title,
    description: s.description ?? null,
    speakers: (s.speakers as {name:string;title?:string}[]).map((sp) => ({ name: sp.name, ...(sp.title ? { title: sp.title } : {}) })),
    room: s.room,
    track: s.track ?? null,
    startsAt: new Date(s.startsAt),
    endsAt: new Date(s.endsAt),
    status: s.status,
    delayMinutes: s.delayMinutes ?? 0,
    createdAt: s.createdAt ?? null,
    updatedAt: s.updatedAt ?? null,
  };
}

/** "YYYY-MM-DD" of a date in a given time zone (used to group the agenda by day). */
export function localDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(date),
  );
}
