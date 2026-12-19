import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

// The part of event-service's stable GET /events/:id response that scheduling needs.
export interface EventSummary {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  organizationId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
}

// HTTP client for event-service. 3 s timeout; if event-service is down → 503 EVENTS_UNAVAILABLE.
@Injectable()
export class EventsClient {
  private readonly logger = new Logger('EventsClient');
  private readonly baseUrl: string;
  static readonly TIMEOUT_MS = 3000;

  constructor() { this.baseUrl = 'http://127.0.0.1:4003'; }

  /** Forwards the caller's Authorization header so organizers can schedule their own draft events. */
  async getEvent(eventId: string, authorization?: string): Promise<EventSummary> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/events/${encodeURIComponent(eventId)}`, {
        headers: authorization ? { authorization } : {},
        signal: AbortSignal.timeout(EventsClient.TIMEOUT_MS), redirect: "error", cache: "no-store",
      });
    } catch (err) {
      this.logger.warn(`event-service unreachable: ${(err as Error).message}`);
      throw this.unavailable();
    }
    if (res.status === 404 || res.status === 400) {
      throw new NotFoundException({ code: 'EVENT_NOT_FOUND', message: `Event ${eventId} not found` });
    }
    if (!res.ok) {
      this.logger.warn(`event-service answered ${res.status}`);
      throw this.unavailable();
    }
    return (await res.json()) as EventSummary;
  }

  private unavailable() {
    return new ServiceUnavailableException({
      code: 'EVENTS_UNAVAILABLE',
      message: 'event-service is not reachable right now, try again in a moment',
    });
  }
}
