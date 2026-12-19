import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '../../../../packages/transport/src/exhibition-config';

/** The fields of Omar's GET /events/:id that this service relies on (see docs/contracts). */
export interface EventSummary {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  startsAt: string;
  endsAt: string;
  organizationId: string;
}

// INTEGRATION (Package 2 – Omar): asks event-service whether an event exists and is open.
@Injectable()
export class EventsClient {
  private readonly logger = new Logger('EventsClient');
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('EVENTS_SERVICE_URL') ?? 'http://localhost:4003').replace(/\/+$/, '');
    this.timeoutMs = Number(config.get('EVENTS_TIMEOUT_MS') ?? 3000);
  }

  async getEvent(eventId: string): Promise<EventSummary | null> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/events/${encodeURIComponent(eventId)}`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      this.logger.warn(`event-service unreachable: ${(err as Error).message}`);
      throw new ServiceUnavailableException({
        code: 'EVENTS_UNAVAILABLE',
        message: 'The events service is not reachable right now. Please try again in a minute.',
      });
    }
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new ServiceUnavailableException({ code: 'EVENTS_UNAVAILABLE', message: `event-service answered ${res.status}` });
    }
    return (await res.json()) as EventSummary;
  }

  async publicEventIds():Promise<string[]> {
    const ids:string[]=[];
    for(const status of ["published","completed"]) {
      for(let page=1;;page++){
        const r=await fetch(this.baseUrl+"/events?status="+status+"&limit=100&page="+page,{signal:AbortSignal.timeout(this.timeoutMs)}).catch(()=>null);
        if(!r?.ok)throw new ServiceUnavailableException("EVENTS_UNAVAILABLE");
        const result=await r.json() as {data:EventSummary[];meta:{pages:number}};
        ids.push(...result.data.map(event=>event.id));
        if(page>=result.meta.pages)break;
      }
    }
    return ids;
  }

  /** Used before a project is submitted: the event must exist and be published (open for exhibitors). */
  async requirePublishedEvent(eventId: string): Promise<EventSummary> {
    const event = await this.getEvent(eventId);
    if (!event) {
      throw new BadRequestException({ code: 'EVENT_NOT_FOUND', message: `Event ${eventId} does not exist or is not public yet` });
    }
    if (event.status !== 'published') {
      throw new ConflictException({
        code: 'EVENT_NOT_OPEN',
        message: `Event "${event.title}" is ${event.status} – projects can only be submitted to published events`,
      });
    }
    return event;
  }
}
