import { BadRequestException, ConflictException } from '@nestjs/common';
import { overlaps, ScheduleConflictChecker, Slot } from '../services/scheduling-service/src/sessions/schedule-conflict-checker';

const checker = new ScheduleConflictChecker();
// Cairo is UTC+2 → 09:00 local = 07:00Z
const t = (hhmm: string, day = '2026-12-28') => new Date(`${day}T${hhmm}:00+02:00`);
const event = { startsAt: t('09:00'), endsAt: t('17:00', '2026-12-29'), timezone: 'Africa/Cairo' };
const slot = (id: string, room: string, from: string, to: string, speakers: string[] = [], extra: Partial<Slot> = {}): Slot => ({
  id, title: id, room, startsAt: t(from), endsAt: t(to), speakers: speakers.map((name) => ({ name })), status: 'scheduled', ...extra,
});

const catchErr = (fn: () => void): any => { try { fn(); } catch (e) { return e; } throw new Error('expected an error'); };

describe('ScheduleConflictChecker', () => {
  const agenda = [
    slot('keynote', 'Main Hall', '09:30', '10:15', ['Dr. Laila Hassan']),
    slot('pitch-1', 'Main Hall', '10:30', '11:30', ['Omar Fathy']),
    slot('pitch-2', 'Main Hall', '11:30', '12:30'),
    slot('workshop', 'Lab A', '10:00', '11:00', ['Nour Adel']),
    slot('old', 'Lab B', '10:00', '11:00', [], { status: 'cancelled' }),
  ];

  it('overlaps() treats back-to-back sessions as free', () => {
    expect(overlaps(agenda[1], agenda[2])).toBe(false);
    expect(overlaps(slot('x', 'r', '10:00', '10:31'), agenda[1])).toBe(true);
  });

  it('endsAt must be after startsAt → 400', () => {
    expect(catchErr(() => checker.assertValidRange(slot('x', 'Lab A', '10:00', '10:00'))).getResponse().code).toBe('INVALID_TIME_RANGE');
  });

  it('session must be inside the event window → 400', () => {
    const early = slot('x', 'Lab B', '08:00', '09:30');
    const e = catchErr(() => checker.validate(early, event, agenda));
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.getResponse().code).toBe('SESSION_OUTSIDE_EVENT');
  });

  it('same room + overlapping time → 409 SCHEDULE_CONFLICT with the conflicting session (room name is case-insensitive)', () => {
    const e = catchErr(() => checker.validate(slot('new', ' main hall ', '10:00', '10:45'), event, agenda));
    expect(e).toBeInstanceOf(ConflictException);
    expect(e.getResponse()).toMatchObject({ code: 'SCHEDULE_CONFLICT', conflictingSession: { id: 'keynote' } });
  });

  it('cancelled sessions do not block a room; editing a session does not conflict with itself', () => {
    expect(() => checker.validate(slot('new', 'Lab B', '10:00', '11:00'), event, agenda)).not.toThrow();
    expect(() => checker.validate({ ...agenda[0], endsAt: t('10:20') }, event, agenda)).not.toThrow();
  });

  it('same speaker + overlapping time in another room → 409 SPEAKER_CONFLICT', () => {
    const e = catchErr(() => checker.validate(slot('new', 'Lab B', '10:00', '10:20', ['dr. laila hassan']), event, agenda));
    expect(e.getResponse()).toMatchObject({ code: 'SPEAKER_CONFLICT', conflictingSession: { id: 'keynote' } });
  });

  it('a delay that creates a conflict → 409 with a cascade hint', () => {
    const e = catchErr(() => checker.planDelay(agenda[1], 15, agenda, event, false));
    expect(e.getResponse().code).toBe('SCHEDULE_CONFLICT');
    expect(e.getResponse().message).toContain('cascade=true');
  });

  it('a delay without conflict only moves that session', () => {
    const plan = checker.planDelay(agenda[3], 15, agenda, event, false);
    expect(plan.delayed.startsAt).toEqual(t('10:15'));
    expect(plan.shifted).toHaveLength(0);
  });

  it('?cascade=true pushes the following sessions in the same room on the same day', () => {
    const day2 = slot('day2', 'Main Hall', '09:30', '10:00', [], { startsAt: t('09:30', '2026-12-29'), endsAt: t('10:00', '2026-12-29') });
    const plan = checker.planDelay(agenda[0], 15, [...agenda, day2], event, true);
    expect(plan.delayed.startsAt).toEqual(t('09:45'));
    expect(plan.shifted.map((s) => s.id)).toEqual(['pitch-1', 'pitch-2']); // not Lab A, not day 2
    expect(plan.shifted[0].startsAt).toEqual(t('10:45'));
    expect(plan.shifted[1].endsAt).toEqual(t('12:45'));
  });

  it('cascade is still rejected if a moved session hits a speaker conflict elsewhere', () => {
    const busy = slot('panel', 'Lab B', '11:35', '12:00', ['Omar Fathy']);
    const e = catchErr(() => checker.planDelay(agenda[0], 30, [...agenda, busy], event, true));
    expect(e.getResponse().code).toBe('SPEAKER_CONFLICT');
  });

  it('a delay past the end of the event → 409 SESSION_OUTSIDE_EVENT', () => {
    const last = slot('closing', 'Main Hall', '16:30', '17:00', [], { startsAt: t('16:30', '2026-12-29'), endsAt: t('17:00', '2026-12-29') });
    const e = catchErr(() => checker.planDelay(last, 15, [last], event, false));
    expect(e).toBeInstanceOf(ConflictException);
    expect(e.getResponse().code).toBe('SESSION_OUTSIDE_EVENT');
  });
});
