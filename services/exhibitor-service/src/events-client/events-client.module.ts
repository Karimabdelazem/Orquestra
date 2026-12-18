import { Module } from '@nestjs/common';
import { EventsClient } from './events.client';

@Module({ providers: [EventsClient], exports: [EventsClient] })
export class EventsClientModule {}
