import type {Event} from '@orq-db/event';
export type {Event};
export const EventStatus={Draft:'draft',Published:'published',Cancelled:'cancelled',Completed:'completed'} as const;
export type EventStatus=typeof EventStatus[keyof typeof EventStatus];
export const EventType={Exhibition:'exhibition',Conference:'conference',University:'university',Competition:'competition'} as const;
export type EventType=typeof EventType[keyof typeof EventType];
