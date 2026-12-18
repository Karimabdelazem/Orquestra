export type Role = "Organizer" | "Staff" | "Visitor" | "Judge";
export type Demo = {
  projects: { id: string; name: string }[];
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
export const base = "http://127.0.0.1:4000";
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
  const manage = role === "Organizer";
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
