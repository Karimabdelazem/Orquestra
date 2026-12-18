// On-demand ISR for Package 5 – called by exhibitor-service right after a GitHub push webhook,
// so the static /projects/[id] page shows the new commit immediately (instead of within 60 s).
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || req.headers.get('x-revalidate-secret') !== secret) {
    return NextResponse.json({ code: 'INVALID_REVALIDATE_SECRET', message: 'Not allowed' }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { paths?: unknown };
  const paths = Array.isArray(body.paths)
    ? body.paths.filter(
        (p): p is string =>
          typeof p === 'string' &&
          /^\/projects(\/(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-f0-9]{24}))?$/i.test(p),
      )
    : [];
  paths.forEach((p) => revalidatePath(p));
  return NextResponse.json({ revalidated: paths, at: new Date().toISOString() });
}
