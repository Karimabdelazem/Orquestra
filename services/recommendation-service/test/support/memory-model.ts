// A tiny in-memory stand-in for a Mongoose Model, used ONLY by the tests.
// It supports exactly the operations our services call, so the HTTP tests run without a database.
// The real MongoDB is checked manually against Atlas (see README → "Test against Atlas").
import { Types } from 'mongoose';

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
  if (cond instanceof RegExp) return Array.isArray(actual) ? actual.some((a) => cond.test(String(a))) : cond.test(String(actual ?? ''));
  if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof Types.ObjectId)) {
    return Object.entries(cond).every(([op, v]) => {
      switch (op) {
        case '$in': return (v as any[]).some((x) => (Array.isArray(actual) ? actual.includes(x) : actual === x));
        case '$nin': return !(v as any[]).some((x) => (Array.isArray(actual) ? actual.includes(x) : actual === x));
        case '$ne': return actual !== v;
        case '$gt': return actual !== undefined && cmp(actual, v) > 0;
        case '$gte': return actual !== undefined && cmp(actual, v) >= 0;
        case '$lt': return actual !== undefined && cmp(actual, v) < 0;
        case '$lte': return actual !== undefined && cmp(actual, v) <= 0;
        case '$exists': return (actual !== undefined) === v;
        default: throw new Error(`memory-model: unsupported operator ${op}`);
      }
    });
  }
  const c = cond instanceof Types.ObjectId ? String(cond) : cond;
  if (Array.isArray(actual)) return actual.includes(c);
  return String(actual) === String(c) && (actual === c || typeof actual === typeof c || c === null || actual instanceof Date);
}

export function matches(row: Row, filter: Row = {}): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or') return (cond as Row[]).some((f) => matches(row, f));
    if (key === '$and') return (cond as Row[]).every((f) => matches(row, f));
    return matchValue(get(row, key), cond);
  });
}

class Query<T> implements PromiseLike<T> {
  private sortSpec?: Row;
  private skipN = 0;
  private limitN?: number;
  private isLean = false;

  constructor(private readonly model: MemoryModel, private readonly filter: Row, private readonly single: boolean) {}

  sort(spec: Row) { this.sortSpec = spec; return this; }
  skip(n: number) { this.skipN = n; return this; }
  limit(n: number) { this.limitN = n; return this; }
  select(_s: unknown) { return this; }
  lean() { this.isLean = true; return this; }

  async exec(): Promise<T> {
    let rows = this.model.rows.filter((r) => matches(r, this.filter));
    if (this.sortSpec) {
      const entries = Object.entries(this.sortSpec);
      rows = [...rows].sort((a, b) => {
        for (const [k, dir] of entries) {
          const c = cmp(get(a, k), get(b, k));
          if (c !== 0) return c * (dir === -1 || dir === 'desc' ? -1 : 1);
        }
        return 0;
      });
    }
    rows = rows.slice(this.skipN, this.limitN === undefined ? undefined : this.skipN + this.limitN);
    const out = rows.map((r) => (this.isLean ? structuredClone(r) : this.model.hydrate(r)));
    return (this.single ? out[0] ?? null : out) as T;
  }

  then<A = T, B = never>(ok?: ((v: T) => A | PromiseLike<A>) | null, err?: ((e: any) => B | PromiseLike<B>) | null) {
    return this.exec().then(ok, err);
  }
}

export class MemoryModel {
  rows: Row[] = [];

  /** unique: list of field groups that must be unique, e.g. [['deliveryId'], ['eventId','slug']] */
  constructor(private readonly unique: string[][] = [], private readonly timestamps = true) {}

  hydrate(row: Row) {
    const model = this;
    const doc: Row = structuredClone(row);
    Object.defineProperties(doc, {
      id: { get: () => String(doc._id), enumerable: false },
      set: { value: (changes: Row) => { Object.assign(doc, changes); return doc; }, enumerable: false },
      save: {
        value: async () => {
          const i = model.rows.findIndex((r) => String(r._id) === String(doc._id));
          const plain = { ...structuredClone(stripFns(doc)), ...(model.timestamps ? { updatedAt: new Date() } : {}) };
          model.assertUnique(plain, i);
          if (i >= 0) model.rows[i] = plain; else model.rows.push(plain);
          return doc;
        },
        enumerable: false,
      },
      toObject: { value: () => structuredClone(stripFns(doc)), enumerable: false },
      deleteOne: { value: async () => { model.rows = model.rows.filter((r) => String(r._id) !== String(doc._id)); }, enumerable: false },
    });
    return doc;
  }

  private assertUnique(row: Row, ignoreIndex = -1) {
    for (const fields of this.unique) {
      const clash = this.rows.some(
        (r, i) => i !== ignoreIndex && fields.every((f) => get(r, f) !== undefined && String(get(r, f)) === String(get(row, f))),
      );
      if (clash) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    }
  }

  async create(input: Row) {
    const now = new Date();
    const row: Row = {
      _id: input._id ?? new Types.ObjectId().toHexString(),
      ...structuredClone(input),
      ...(this.timestamps ? { createdAt: input.createdAt ?? now, updatedAt: now } : {}),
    };
    for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];
    this.assertUnique(row);
    this.rows.push(row);
    return this.hydrate(row);
  }

  find(filter: Row = {}) { return new Query<any[]>(this, filter, false); }
  findOne(filter: Row = {}) { return new Query<any>(this, filter, true); }
  findById(id: unknown) { return new Query<any>(this, { _id: String(id) }, true); }

  countDocuments(filter: Row = {}) {
    return { exec: async () => this.rows.filter((r) => matches(r, filter)).length };
  }

  exists(filter: Row = {}) {
    return { exec: async () => { const r = this.rows.find((x) => matches(x, filter)); return r ? { _id: r._id } : null; } };
  }

  findOneAndUpdate(filter: Row, update: Row, opts: { upsert?: boolean } = {}) {
    const model = this;
    const run = async () => {
      const set = update.$set ?? update;
      const inc = update.$inc ?? {};
      const i = model.rows.findIndex((r) => matches(r, filter));
      if (i < 0) {
        if (!opts.upsert) return null;
        const base: Row = Object.fromEntries(Object.entries(filter).filter(([k]) => !k.startsWith('$')));
        const created = await model.create({ ...base, ...set, ...(update.$setOnInsert ?? {}), ...inc });
        return created.toObject();
      }
      const row = model.rows[i];
      Object.assign(row, set);
      for (const [k, v] of Object.entries(inc)) row[k] = (row[k] ?? 0) + (v as number);
      if (model.timestamps) row.updatedAt = new Date();
      return structuredClone(row);
    };
    const q = { lean: () => q, exec: run, then: (a: any, b: any) => run().then(a, b) };
    return q;
  }

  async deleteMany(filter: Row = {}) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !matches(r, filter));
    return { deletedCount: before - this.rows.length };
  }

  aggregate() { throw new Error('memory-model: aggregate not supported'); }
}

function stripFns(doc: Row): Row {
  return Object.fromEntries(Object.entries(doc).filter(([, v]) => typeof v !== 'function'));
}
