import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';

// CUSTOM PIPE (global, runs before validation): trims every string in the request body,
// so "  AI  " and "AI" are the same category and empty-looking titles are rejected.
@Injectable()
export class TrimStringsPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    return metadata.type === 'body' ? this.trim(value) : value;
  }

  private trim(value: unknown): unknown {
    if (typeof value === 'string') return value.trim();
    if (Array.isArray(value)) return value.map((v) => this.trim(v));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.trim(v)]));
    }
    return value;
  }
}
