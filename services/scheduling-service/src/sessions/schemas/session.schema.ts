import type {Session} from '@orq-db/scheduling';
export type {Session};
export const SessionStatus={Scheduled:'scheduled',Live:'live',Delayed:'delayed',Cancelled:'cancelled',Done:'done'} as const;
export type SessionStatus=typeof SessionStatus[keyof typeof SessionStatus];
