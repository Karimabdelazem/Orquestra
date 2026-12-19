import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  assertCapacityChangeAllowed,
  assertEditable,
  assertTransition,
  assertValidEventDates,
  canTransition,
  slugify,
} from '../services/event-service/src/events/event-rules';
import { EventStatus } from '../services/event-service/src/events/schemas/event.schema';

const d = (s: string) => new Date(s);
const base = { startsAt: d('2027-01-10T08:00:00Z'), endsAt: d('2027-01-10T16:00:00Z'), capacity: 100 };

describe('Event business rules', () => {
  it('accepts a valid event', () => {
    expect(() => assertValidEventDates({ ...base, registrationOpensAt: d('2027-01-01'), registrationClosesAt: d('2027-01-10T08:00:00Z') })).not.toThrow();
  });

  it('endsAt must be after startsAt', () => {
    expect(() => assertValidEventDates({ ...base, endsAt: base.startsAt })).toThrow(BadRequestException);
    expect(() => assertValidEventDates({ ...base, endsAt: d('2027-01-09') })).toThrow(BadRequestException);
  });

  it('registrationClosesAt must be ≤ startsAt', () => {
    expect(() => assertValidEventDates({ ...base, registrationClosesAt: d('2027-01-10T08:00:01Z') })).toThrow(BadRequestException);
  });

  it('registration must open before it closes', () => {
    expect(() => assertValidEventDates({ ...base, registrationOpensAt: d('2027-01-05'), registrationClosesAt: d('2027-01-04') })).toThrow(BadRequestException);
  });

  it('capacity must be ≥ 1', () => {
    expect(() => assertValidEventDates({ ...base, capacity: 0 })).toThrow(BadRequestException);
  });

  it('capacity cannot change once registration has opened', () => {
    const now = d('2027-01-05');
    const opened = { capacity: 100, registrationOpensAt: d('2027-01-01') };
    expect(() => assertCapacityChangeAllowed(opened, 120, now)).toThrow(ConflictException);
    expect(() => assertCapacityChangeAllowed(opened, 100, now)).not.toThrow(); // same value is fine
    expect(() => assertCapacityChangeAllowed(opened, undefined, now)).not.toThrow();
    expect(() => assertCapacityChangeAllowed({ capacity: 100, registrationOpensAt: d('2027-01-06') }, 120, now)).not.toThrow();
    expect(() => assertCapacityChangeAllowed({ capacity: 100 }, 120, now)).not.toThrow();
  });

  it('status flow is draft → published → cancelled | completed only', () => {
    expect(canTransition(EventStatus.Draft, EventStatus.Published)).toBe(true);
    expect(canTransition(EventStatus.Published, EventStatus.Cancelled)).toBe(true);
    expect(canTransition(EventStatus.Published, EventStatus.Completed)).toBe(true);
    expect(canTransition(EventStatus.Draft, EventStatus.Cancelled)).toBe(false);
    expect(canTransition(EventStatus.Draft, EventStatus.Completed)).toBe(false);
    expect(canTransition(EventStatus.Cancelled, EventStatus.Published)).toBe(false);
    expect(canTransition(EventStatus.Completed, EventStatus.Published)).toBe(false);
    expect(() => assertTransition(EventStatus.Cancelled, EventStatus.Completed)).toThrow(ConflictException);
  });

  it('only draft and published events are editable', () => {
    expect(() => assertEditable(EventStatus.Draft)).not.toThrow();
    expect(() => assertEditable(EventStatus.Published)).not.toThrow();
    expect(() => assertEditable(EventStatus.Cancelled)).toThrow(ConflictException);
    expect(() => assertEditable(EventStatus.Completed)).toThrow(ConflictException);
  });

  it('slugify makes URL-safe slugs', () => {
    expect(slugify('Deep Minds 2026!')).toBe('deep-minds-2026');
    expect(slugify('  Café & Code  ')).toBe('cafe-code');
    expect(slugify('مؤتمر')).toBe('event');
  });
});
