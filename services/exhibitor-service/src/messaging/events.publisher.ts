import { Injectable } from "@nestjs/common";
import { message } from "../../../../packages/transport/src/events";
import { Payload, Topic } from "../../../../packages/shared-contracts/src";
import type { Prisma } from "@orq-db/exhibitor";
export type ProjectPublishedData=Payload;
@Injectable()
export class EventsPublisher {
  envelope(type:Topic,data:Payload) {const row=message(type,data);return {id:row.id,payload:row.payload as unknown as Prisma.InputJsonValue};}
}
