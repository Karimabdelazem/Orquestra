import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { SessionStatus } from './schemas/session.schema';
import { localDay } from './session.mapper';

// Everything the checker needs to know about a session. Pure data – no database.
export interface Slot {
  id?: string;
  title?: string;
  room: string;
  speakers: { name: string }[];
  startsAt: Date;
  endsAt: Date;
  status?: string;
}

export interface EventWindow {
  startsAt: Date | string;
  endsAt: Date | string;
  timezone?: string;
}

export interface DelayPlan<T extends Slot> {
  delayed: T;
  shifted: T[]; // following sessions moved by ?cascade=true
}

const MINUTE = 60_000;
const INACTIVE = new Set<string>([SessionStatus.Cancelled]);
const norm = (s: string) => s.trim().toLowerCase();
const time = (d: Date | string) => new Date(d).getTime();

export function overlaps(a: Slot, b: Slot): boolean {
  return time(a.startsAt) < time(b.endsAt) && time(b.startsAt) < time(a.endsAt);
}

export function shift<T extends Slot>(slot: T, minutes: number): T {
  return {
    ...slot,
    startsAt: new Date(time(slot.startsAt) + minutes * MINUTE),
    endsAt: new Date(time(slot.endsAt) + minutes * MINUTE),
  };
}

const brief = (s: Slot) => ({ id: s.id, title: s.title, room: s.room, startsAt: s.startsAt, endsAt: s.endsAt });

// Validates agenda changes: time range, event window, room conflicts, speaker conflicts, delays.
@Injectable()
export class ScheduleConflictChecker {
  /** endsAt > startsAt */
  assertValidRange(slot: Pick<Slot, 'startsAt' | 'endsAt'>): void {
    if (!(time(slot.endsAt) > time(slot.startsAt))) {
      throw new BadRequestException({ code: 'INVALID_TIME_RANGE', message: 'endsAt must be after startsAt' });
    }
  }

  /** The session must fit inside the event's start/end. */
  assertInsideEvent(slot: Slot, event: EventWindow, status: 400 | 409 = 400): void {
    if (time(slot.startsAt) < time(event.startsAt) || time(slot.endsAt) > time(event.endsAt)) {
      const body = {
        code: 'SESSION_OUTSIDE_EVENT',
        message: `"${slot.title ?? 'Session'}" must be between ${new Date(event.startsAt).toISOString()} and ${new Date(event.endsAt).toISOString()}`,
      };
      throw status === 400 ? new BadRequestException(body) : new ConflictException(body);
    }
  }

  /** Same room + overlapping time (cancelled sessions and the session itself are ignored). */
  findRoomConflict(slot: Slot, others: Slot[]): Slot | undefined {
    return others.find(
      (o) => o.id !== slot.id && !INACTIVE.has(o.status ?? '') && norm(o.room) === norm(slot.room) && overlaps(o, slot),
    );
  }

  /** Same speaker (by name) + overlapping time, in any room. */
  findSpeakerConflict(slot: Slot, others: Slot[]): { session: Slot; speaker: string } | undefined {
    const names = new Set(slot.speakers.map((s) => norm(s.name)));
    if (!names.size) return undefined;
    for (const o of others) {
      if (o.id === slot.id || INACTIVE.has(o.status ?? '') || !overlaps(o, slot)) continue;
      const shared = o.speakers.find((s) => names.has(norm(s.name)));
      if (shared) return { session: o, speaker: shared.name };
    }
    return undefined;
  }

  /** Throws 409 SCHEDULE_CONFLICT or SPEAKER_CONFLICT with the conflicting session in the response. */
  assertNoConflicts(slot: Slot, others: Slot[], hint = ''): void {
    const room = this.findRoomConflict(slot, others);
    if (room) {
      throw new ConflictException({
        code: 'SCHEDULE_CONFLICT',
        message: `${slot.room} is already used by "${room.title}" at that time${hint}`,
        conflictingSession: brief(room),
      });
    }
    const speaker = this.findSpeakerConflict(slot, others);
    if (speaker) {
      throw new ConflictException({
        code: 'SPEAKER_CONFLICT',
        message: `${speaker.speaker} is already speaking in "${speaker.session.title}" at that time`,
        conflictingSession: brief(speaker.session),
      });
    }
  }

  /** Full check for a new or edited session. */
  validate(slot: Slot, event: EventWindow, others: Slot[]): void {
    this.assertValidRange(slot);
    this.assertInsideEvent(slot, event);
    this.assertNoConflicts(slot, others);
  }

  /**
   * Delays a session by `minutes`. Without cascade, a delay that creates a conflict → 409.
   * With cascade, the following sessions in the same room on the same day move by the same minutes,
   * then everything that moved is re-checked against the sessions that did not move.
   */
  planDelay<T extends Slot>(
    target: T,
    minutes: number,
    allSessions: T[],
    event: EventWindow,
    cascade: boolean,
  ): DelayPlan<T> {
    const tz = event.timezone ?? 'Africa/Cairo';
    const day = localDay(target.startsAt, tz);
    const following = cascade
      ? allSessions.filter(
          (s) =>
            s.id !== target.id &&
            !INACTIVE.has(s.status ?? '') &&
            s.status !== SessionStatus.Done &&
            norm(s.room) === norm(target.room) &&
            time(s.startsAt) >= time(target.startsAt) &&
            localDay(s.startsAt, tz) === day,
        )
      : [];

    const delayed = shift(target, minutes);
    const shifted = following.map((s) => shift(s, minutes));
    const movedIds = new Set([target.id, ...following.map((s) => s.id)]);
    const unmoved = allSessions.filter((s) => !movedIds.has(s.id));
    const hint = cascade ? '' : ' – use ?cascade=true to push the following sessions in this room';

    for (const moved of [delayed, ...shifted]) {
      this.assertInsideEvent(moved, event, 409);
      this.assertNoConflicts(moved, unmoved, hint);
    }
    return { delayed, shifted };
  }
}
