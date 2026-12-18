// A tiny in-memory stand-in for the PrismaClient delegate methods used by exhibitor-service,
// used ONLY by the HTTP tests so they run without a database. It supports the query subset our
// services call (where/match ops, orderBy, skip/take, upsert, increment, unique constraints).
// The real PostgreSQL behaviour is verified against PostgreSQL 18 (see README).
import { randomUUID } from 'crypto';

type Row = Record<string, any>;

function get(obj: Row, path: string): any {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}

function cmp(a: any, b: any): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === undefined || x === null) return -1;
  if (y === undefined || y === null) return 1;
  return x < y ? -1 : 1;
}

function matchValue(actual: any, cond: any): boolean {
  if (cond === null) return actual === null || actual === undefined;
  if (cond instanceof Date) return actual instanceof Date ? actual.getTime() === cond.getTime() : actual === cond;
  if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
    const ci = cond.mode === 'insensitive';
    return Object.entries(cond).every(([op, v]) => {
      switch (op) {
        case 'equals':
          return matchValue(actual, v);
        case 'not':
          return !matchValue(actual, v);
        case 'in':
          return (v as any[]).some((x) => matchValue(actual, x));
        case 'notIn':
          return !(v as any[]).some((x) => matchValue(actual, x));
        case 'lt':
          return actual != null && cmp(actual, v) < 0;
        case 'lte':
          return actual != null && cmp(actual, v) <= 0;
        case 'gt':
          return actual != null && cmp(actual, v) > 0;
        case 'gte':
          return actual != null && cmp(actual, v) >= 0;
        case 'contains': {
          const text = String(actual ?? '');
          const needle = String(v);
          return ci ? text.toLowerCase().includes(needle.toLowerCase()) : text.includes(needle);
        }
        case 'startsWith': {
          const text = String(actual ?? '');
          const needle = String(v);
          return ci ? text.toLowerCase().startsWith(needle.toLowerCase()) : text.startsWith(needle);
        }
        case 'mode':
          return true;
        case 'has':
          return Array.isArray(actual) && actual.includes(v);
        case 'hasSome':
          return Array.isArray(actual) && (v as any[]).some((x) => actual.includes(x));
        default:
          throw new Error(`memory-prisma: unsupported operator ${op}`);
      }
    });
  }
  return actual === cond;
}

export function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Row[]).some((w) => matches(row, w));
    if (key === 'AND') return (cond as Row[]).every((w) => matches(row, w));
    if (key === 'NOT') return !(Array.isArray(cond) ? cond : [cond]).some((w) => matches(row, w));
    return matchValue(get(row, key), cond);
  });
}

const uniqueError = () => Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
const notFoundError = () => Object.assign(new Error('Record not found'), { code: 'P2025' });

export class MemoryDelegate {
  rows: Row[] = [];

  /** unique: list of field groups that must be unique, e.g. [['deliveryId'], ['eventId','slug']] */
  constructor(
    private readonly defaults: () => Row,
    private readonly unique: string[][],
    private readonly timestamps = true,
  ) {}

  private project(row: Row, select?: Row): Row {
    if (!select) return structuredClone(row);
    const out: Row = {};
    for (const [k, v] of Object.entries(select)) if (v) out[k] = structuredClone(row[k]);
    return out;
  }

  private assertUnique(row: Row, ignoreIndex = -1) {
    for (const fields of this.unique) {
      const clash = this.rows.some(
        (r, i) =>
          i !== ignoreIndex &&
          fields.every((f) => get(r, f) !== undefined && get(r, f) !== null) &&
          fields.every((f) => String(get(r, f)) === String(get(row, f))),
      );
      if (clash) throw uniqueError();
    }
  }

  private apply(where: Row | undefined, orderBy: Row | Row[] | undefined, skip?: number, take?: number, select?: Row): Row[] {
    let out = this.rows.filter((r) => matches(r, where));
    if (orderBy) {
      const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
      out = [...out].sort((a, b) => {
        for (const spec of specs) {
          for (const [k, dir] of Object.entries(spec)) {
            const c = cmp(get(a, k), get(b, k));
            if (c !== 0) return c * (dir === 'desc' ? -1 : 1);
          }
        }
        return 0;
      });
    }
    if (skip) out = out.slice(skip);
    if (take !== undefined) out = out.slice(0, take);
    return out.map((r) => this.project(r, select));
  }

  async create({ data }: { data: Row }): Promise<Row> {
    const row: Row = { ...this.defaults(), ...structuredClone(data) };
    for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];
    this.assertUnique(row);
    this.rows.push(row);
    return structuredClone(row);
  }

  async findMany(args: { where?: Row; orderBy?: Row | Row[]; skip?: number; take?: number; select?: Row } = {}): Promise<Row[]> {
    return this.apply(args.where, args.orderBy, args.skip, args.take, args.select);
  }

  async findFirst(args: { where?: Row; select?: Row } = {}): Promise<Row | null> {
    const row = this.rows.find((r) => matches(r, args.where));
    return row ? this.project(row, args.select) : null;
  }

  async findUnique(args: { where?: Row; select?: Row }): Promise<Row | null> {
    return this.findFirst(args);
  }

  async count(args: { where?: Row } = {}): Promise<number> {
    return this.rows.filter((r) => matches(r, args.where)).length;
  }

  private applyUpdate(row: Row, data: Row): Row {
    const next = structuredClone(row);
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && 'increment' in v) {
        next[k] = (next[k] ?? 0) + Number((v as { increment: number }).increment);
      } else {
        next[k] = structuredClone(v);
      }
    }
    if (this.timestamps) next.updatedAt = new Date();
    return next;
  }

  async update({ where, data }: { where: Row; data: Row }): Promise<Row> {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) throw notFoundError();
    const row = this.applyUpdate(this.rows[i], data);
    this.assertUnique(row, i);
    this.rows[i] = row;
    return structuredClone(row);
  }

  async upsert({ where, create, update }: { where: Row; create: Row; update: Row }): Promise<Row> {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) return this.create({ data: create });
    const row = this.applyUpdate(this.rows[i], update);
    this.assertUnique(row, i);
    this.rows[i] = row;
    return structuredClone(row);
  }

  async delete({ where }: { where: Row }): Promise<Row> {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) throw notFoundError();
    const [removed] = this.rows.splice(i, 1);
    return structuredClone(removed);
  }

  async deleteMany({ where }: { where?: Row } = {}): Promise<{ count: number }> {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !matches(r, where));
    return { count: before - this.rows.length };
  }
}

export interface MemoryPrismaModels {
  project: MemoryDelegate;
  delivery: MemoryDelegate;
  category: MemoryDelegate;
  exhibitor: MemoryDelegate;
}

/** Fresh in-memory Prisma stand-in + the fake client object passed to overrideProvider(PrismaService). */
export function createMemoryPrisma() {
  const now = () => new Date();
  const project = new MemoryDelegate(
    () => ({
      id: randomUUID(),
      organizationId: null,
      description: null,
      tags: [],
      teamMembers: [],
      githubRepoUrl: null,
      demoUrl: null,
      coverImageUrl: null,
      status: 'draft',
      reviewNote: null,
      reviewedBy: null,
      submittedAt: null,
      publishedAt: null,
      webhookSecret: null,
      lastCommit: null,
      lastActivityAt: null,
      pushCount: 0,
      createdAt: now(),
      updatedAt: now(),
    }),
    [['id']],
  );
  const delivery = new MemoryDelegate(() => ({ id: randomUUID(), receivedAt: now() }), [['id'], ['deliveryId']], false);
  const category = new MemoryDelegate(() => ({ id: randomUUID(), description: null, createdAt: now(), updatedAt: now() }), [['id'], ['eventId', 'slug']]);
  const exhibitor = new MemoryDelegate(
    () => ({ id: randomUUID(), organizationId: null, bio: null, website: null, logoUrl: null, contactEmail: null, createdAt: now(), updatedAt: now() }),
    [['id'], ['userId']],
  );
  const client = {
    project,
    webhookDelivery: delivery,
    category,
    exhibitor,
    ping: async () => true,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(client),
    $connect: async () => undefined,
    $disconnect: async () => undefined,
  };
  const models: MemoryPrismaModels = { project, delivery, category, exhibitor };
  return { client, models };
}
