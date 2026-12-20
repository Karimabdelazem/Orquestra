export type Role = "Organizer" | "Staff" | "Visitor" | "Judge" | "Admin" | "Exhibitor";
export type Catalog = {
  projects:{id:string;name:string}[];
  judges?:{id:string;name:string}[];
  judgeId?:string;
};
export type Demo = Catalog & {
  judgeId: string;
  sessions: { role: Role; token: string }[];
};
type Zone = {
  id: string;
  name: string;
  capacity: number;
  occupied: number;
  waiting: number;
  myPlace: number;
  level: string;
};
type Booth = { id: string; label: string; projectId: string | null };
type Mark = {
  id: string;
  projectId: string;
  evaluation: null | { total: number };
};
type Board = {
  published: boolean;
  items: { projectId: string; rank: number; score: number }[];
};
type Notice = { id: string; kind: string; read: boolean; occurredAt: string };
export type Snapshot = {
  zones: Zone[];
  visit?: { inside:boolean; zoneId:string|null; revision:number };
  halls: { id: string; booths: Booth[] }[];
  notices: Notice[];
  stats?: {
    registered: number;
    inside: number;
    arrived: number;
    evaluations: number;
  };
  ticket?: { id: string; inside: boolean; pass: string };
  board?: Board;
  judging?: {
    closed: boolean;
    items: Mark[];
    criteria: { name: string; weight: number }[];
  };
};
export const base = process.env.NEXT_PUBLIC_ORQ_ORIGIN || "http://127.0.0.1:4000";
export async function api<T>(
  token: string,
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch(base + "/api/v1/" + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.code);
  return data as T;
}
export async function snapshot(token: string, role: Role): Promise<Snapshot> {
  const read = <T>(path: string) => api<T>(token, path);
  const manage = role === "Organizer" || role === "Admin";
  const [zones, halls, notices, stats, passes, judging, board] =
    await Promise.all([
      read<Snapshot["zones"]>("crowd"),
      read<Snapshot["halls"]>("venues"),
      read<Notice[]>("notifications"),
      manage ? read<Snapshot["stats"]>("analytics") : undefined,
      role === "Visitor"
        ? read<{ items: Snapshot["ticket"][] }>("registrations")
        : undefined,
      manage || role === "Judge"
        ? read<Snapshot["judging"]>("judging")
        : undefined,
      read<Board>("awards").catch((e) => {
        if (e.message !== "ROLE_FORBIDDEN") throw e;
        return undefined;
      }),
    ]);
  return {
    zones,
    halls,
    notices,
    stats,
    ticket: passes?.items[0],
    judging,
    board,
  };
}

export type AccountWorkspace = {
  context:Catalog & {organizationId:string;organizationName:string;eventId:string;role:Role;capacity:number;testWorkspace:boolean;eventTitle?:string;eventStatus?:string};
  data:Snapshot;
};
export class WorkspaceError extends Error {
  constructor(public status:number,code:string){super(code);}
}
export function operationsRoot(organizationId:string,eventId?:string){return "/api/identity/ops-workspace/"+encodeURIComponent(organizationId)+(eventId?"/events/"+encodeURIComponent(eventId):"");}
export async function accountApi<T>(organizationId:string,path:string,method="GET",body?:unknown,eventId?:string):Promise<T>{
  let r:Response;
  try{r=await fetch(operationsRoot(organizationId,eventId)+"/"+path,{
    method,cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(30000),
    ...(body!==undefined?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
  });}catch{throw new WorkspaceError(503,"SERVICE_UNAVAILABLE");}
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw new WorkspaceError(r.status,data?.code||data?.message||"SERVICE_UNAVAILABLE");
  return data as T;
}
