// Rendering: ISR — Package 5 (Mazen). The public catalog is identical for every visitor and only
// changes when an organizer publishes a project: served as static HTML, regenerated at most every 60 s.
import type { Metadata } from 'next';
import { CatalogView } from '@/components/exhibitions/catalog-view';
import { PublicShell } from '@/components/exhibitions/public-shell';
import { getCategories, getPublishedProjects } from '@/lib/exhibitions/server';

export const revalidate = 60;
export const metadata: Metadata = { title: 'Project catalog' };

export default async function ProjectsPage() {
  const [projects, categories] = await Promise.all([getPublishedProjects({ revalidate: 60 }), getCategories({ revalidate: 60 })]);
  return (
    <PublicShell eyebrow="ORQUESTRA EXHIBITIONS" title="Project catalog" intro="Published student projects. Filter by category or search.">
      <CatalogView projects={projects.data.data} categories={categories.data} unavailable={!projects.ok} />
    </PublicShell>
  );
}
