// Rendering: ISR — Package 5 (Mazen). Every published project gets a static page (pre-built with
// generateStaticParams, regenerated at most every 60 s). After a GitHub push, exhibitor-service calls
// /api/revalidate (on-demand ISR) so the new commit appears immediately.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectDetailView } from '@/components/exhibitions/project-detail-view';
import { PublicShell } from '@/components/exhibitions/public-shell';
import { getProject, getPublishedProjects, getSimilar } from '@/lib/exhibitions/server';

export const revalidate = 60;
export const dynamicParams = true; // projects published after the build render on their first visit

export async function generateStaticParams() {
  const { data } = await getPublishedProjects({ revalidate: 60 });
  return data.data.map((p) => ({ id: p.id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).id, { revalidate: 60 });
  return { title: project && project !== 'error' ? project.title : 'Project' };
}

export default async function ProjectPage({ params }: Props) {
  const { id } = await params;
  const project = await getProject(id, { revalidate: 60 });
  if (project === null) notFound();
  if (project === 'error') throw new Error('The exhibitions service is not reachable right now.');
  const similar = await getSimilar(id, { revalidate: 60 });
  return (
    <PublicShell>
      <ProjectDetailView project={project} similar={similar.data} generatedAt={new Date().toUTCString()} />
    </PublicShell>
  );
}
