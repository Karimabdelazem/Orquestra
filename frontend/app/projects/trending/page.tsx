// Rendering: SSR — Package 5 (Mazen). "Trending now" changes with every view and like, so it is
// rendered on the server for each request and never cached (always fresh, still SEO-friendly HTML).
import type { Metadata } from 'next';
import { PublicShell } from '@/components/exhibitions/public-shell';
import { TrendingView } from '@/components/exhibitions/trending-view';
import { getTrending } from '@/lib/exhibitions/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Trending projects' };

export default async function TrendingPage() {
  const trending = await getTrending({ noStore: true });
  return (
    <PublicShell eyebrow="LIVE RANKING" title="Trending now" intro="The most viewed and liked projects in the last 24 hours.">
      <TrendingView items={trending.data} unavailable={!trending.ok} renderedAt={new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })} />
    </PublicShell>
  );
}
