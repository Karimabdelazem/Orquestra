import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// CUSTOM PIPE: event ids are owned by Omar's event-service. They are either a 24-char hex id
// or a readable seed id like "evt-deepminds-2026". Anything else → 400 INVALID_EVENT_ID.
export const EVENT_ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

@Injectable()
export class ParseEventIdPipe implements PipeTransform<string | undefined, string | undefined> {
  constructor(private readonly optional = false) {}

  transform(value: string | undefined): string | undefined {
    if ((value === undefined || value === '') && this.optional) return undefined;
    if (typeof value === 'string' && value.length <= 80 && EVENT_ID_PATTERN.test(value)) return value;
    throw new BadRequestException({ code: 'INVALID_EVENT_ID', message: `"${value}" is not a valid event id` });
  }
}
