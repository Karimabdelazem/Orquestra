import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// CUSTOM PIPE: rejects malformed PostgreSQL UUIDs before they reach the service layer.
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ParseUuidPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new BadRequestException({ code: 'INVALID_ID', message: `"${value}" is not a valid id` });
    }
    return value;
  }
}
