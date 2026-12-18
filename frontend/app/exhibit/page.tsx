// Rendering: SSG — Package 5 (Mazen). The exhibitor guide and the event's categories are the same
// for every visitor and rarely change, so the page is generated once at build time.
import type { Metadata } from 'next';
import { ExhibitView } from '@/components/exhibitions/exhibit-view';
import { PublicShell } from '@/components/exhibitions/public-shell';
import { getCategories } from '@/lib/exhibitions/server';

export const dynamic = 'force-static';
export const metadata: Metadata = { title: 'Exhibit your project' };

export default async function ExhibitPage() {
  const { data: categories } = await getCategories({ revalidate: false });
  return (
    <PublicShell eyebrow="EXHIBIT AT ORQUESTRA" title="Show the work you are proud of." intro="Submit your project, connect GitHub and reach the visitors who care about it.">
      <ExhibitView categories={categories} builtAt={new Date().toUTCString()} />
    </PublicShell>
  );
}
