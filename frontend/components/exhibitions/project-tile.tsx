'use client';
import Link from 'next/link';
import { Layers3 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui';
import { categoryLabel } from '@/lib/exhibitions/config';
import { useLocale } from '@/lib/locale';

export interface TileProject {
  id: string;
  title: string;
  summary: string | null;
  category: string;
  tags: string[];
}

export function ProjectArt({ index, label }: { index: number; label: string }) {
  return (
    <div className={`project-art poster-${index % 3}`}>
      <Layers3 size={45} strokeWidth={1} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** One project in the shared project-card style; links to its public ISR page. */
export function ProjectTile({ project, index, status, footer, onView }: { project: TileProject; index: number; status?: ReactNode; footer?: ReactNode; onView?:()=>void }) {
  const { t } = useLocale();
  return (
    <div className="ex-card-link">
      <article className="project-card">
        <ProjectArt index={index} label={t('ORQ / EXHIBITION')} />
        <div className="project-body">
          <div className="summary-row">
            <Badge>{categoryLabel(project.category)}</Badge>
            {status}
          </div>
          <h3><Link href={`/projects/${project.id}`} onClick={onView}>{project.title}</Link></h3>
          {project.summary && <p>{project.summary}</p>}
          <div className="ex-tags">{project.tags.slice(0, 4).map((tag) => <span key={tag} className="ex-tag"><bdi>#{tag}</bdi></span>)}</div>
          {footer}
        </div>
      </article>
    </div>
  );
}
