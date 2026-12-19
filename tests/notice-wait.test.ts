import {randomUUID} from "node:crypto";
import type {Actor} from "../packages/shared-contracts/src";
import {noticeChanged,noticeCursor,waitForNotice} from "../services/notification-service/src/notice-wait";

function actor():Actor{return {organizationId:randomUUID(),eventId:randomUUID(),sub:randomUUID(),role:"Visitor",capacity:100,published:true,projects:[],judgeIds:[]};}
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));

test("long poll wakes only on a visible revision and honors the deadline",async()=>{
  const a=actor(),b=actor(),abort=new AbortController();
  let rows:unknown[]=[];
  let reads=0,done=false;
  const pending=waitForNotice(a,noticeCursor(rows),async()=>{reads++;return rows;},abort.signal,250).then(result=>{done=true;return result;});
  await tick();
  noticeChanged(b);
  await tick();
  expect(reads).toBe(1);
  noticeChanged(a);
  await tick();
  expect(reads).toBe(2);
  expect(done).toBe(false);
  rows=[{id:"one",read:false}];noticeChanged(a);
  expect(await pending).toEqual({cursor:noticeCursor(rows)});
  const start=Date.now();
  expect(await waitForNotice(a,noticeCursor(rows),async()=>rows,abort.signal,25)).toEqual({cursor:noticeCursor(rows)});
  expect(Date.now()-start).toBeGreaterThanOrEqual(20);
});
test("long poll rejects invalid cursor, enforces limits and releases aborted requests",async()=>{
  const a=actor(),abort=new AbortController(),cursor=noticeCursor([]);
  await expect(waitForNotice(a,"bad",async()=>[],abort.signal)).rejects.toThrow("INVALID_CURSOR");
  const jobs=Array.from({length:3},()=>waitForNotice(a,cursor,async()=>[],abort.signal).catch(e=>e.message));
  await expect(waitForNotice(a,cursor,async()=>[],abort.signal)).rejects.toThrow("POLL_LIMIT");
  abort.abort();
  expect(await Promise.all(jobs)).toEqual(["POLL_CANCELLED","POLL_CANCELLED","POLL_CANCELLED"]);
  expect(await waitForNotice(a,undefined,async()=>[],new AbortController().signal)).toEqual({cursor});
});
