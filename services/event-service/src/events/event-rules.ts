import { BadRequestException, ConflictException } from '@nestjs/common';
import { EventStatus } from './schemas/event.schema';

// Pure business rules of an event. No database here, so every rule is easy to unit-test.

export interface EventDates {
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  registrationOpensAt?: Date | null;
  registrationClosesAt?: Date | null;
}

/** endsAt > startsAt · registration window valid and closes before the event starts · capacity ≥ 1 */
export function assertValidEventDates(e: EventDates): void {
  const starts = new Date(e.startsAt).getTime();
  const ends = new Date(e.endsAt).getTime();
  if (!(ends > starts)) {
    throw new BadRequestException({ code: 'INVALID_EVENT_DATES', message: 'endsAt must be after startsAt' });
  }
  if(e.registrationOpensAt && new Date(e.registrationOpensAt).getTime()>starts)
    throw new BadRequestException({code:'INVALID_REGISTRATION_WINDOW',message:'Registration must open before the event'});
  if (e.registrationClosesAt && new Date(e.registrationClosesAt).getTime() > starts) {
    throw new BadRequestException({
      code: 'INVALID_REGISTRATION_WINDOW',
      message: 'registrationClosesAt must be on or before startsAt',
    });
  }
  if (
    e.registrationOpensAt &&
    e.registrationClosesAt &&
    new Date(e.registrationOpensAt).getTime() >= new Date(e.registrationClosesAt).getTime()
  ) {
    throw new BadRequestException({
      code: 'INVALID_REGISTRATION_WINDOW',
      message: 'registrationOpensAt must be before registrationClosesAt',
    });
  }
  if (!Number.isInteger(e.capacity) || e.capacity < 1) {
    throw new BadRequestException({ code: 'INVALID_CAPACITY', message: 'capacity must be at least 1' });
  }
}

/** Capacity is frozen once registration has opened (people may already be registered). */
export function assertCapacityChangeAllowed(
  current: { capacity: number; registrationOpensAt?: Date | null },
  newCapacity: number | undefined,
  now: Date = new Date(),
): void {
  if (newCapacity === undefined || newCapacity === current.capacity) return;
  if (current.registrationOpensAt && new Date(current.registrationOpensAt).getTime() <= now.getTime()) {
    throw new ConflictException({
      code: 'CAPACITY_LOCKED',
      message: 'Capacity cannot change once registration has opened',
    });
  }
}

/** Allowed status flow: draft → published → cancelled | completed. Nothing else. */
const ALLOWED_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  [EventStatus.Draft]: [EventStatus.Published],
  [EventStatus.Published]: [EventStatus.Cancelled, EventStatus.Completed],
  [EventStatus.Cancelled]: [],
  [EventStatus.Completed]: [],
};

export function canTransition(from: EventStatus, to: EventStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: EventStatus, to: EventStatus): void {
  if (!canTransition(from, to)) {
    throw new ConflictException({
      code: 'INVALID_STATUS_TRANSITION',
      message: `An event cannot go from "${from}" to "${to}"`,
    });
  }
}

/** Only draft and published events can be edited. */
export function assertEditable(status: EventStatus): void {
  if (status !== EventStatus.Draft && status !== EventStatus.Published) {
    throw new ConflictException({ code: 'EVENT_NOT_EDITABLE', message: `A ${status} event can no longer be edited` });
  }
}

/** "Deep Minds 2026!" → "deep-minds-2026" */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100) || 'event'
  );
}
