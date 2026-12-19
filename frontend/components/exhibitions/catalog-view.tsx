'use client';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Empty } from '@/components/ui';
import { categoryLabel } from '@/lib/exhibitions/config';
import type { ApiCategory, ApiProject } from '@/lib/exhibitions/types';
import { useLocale } from '@/lib/locale';
import { ProjectTile } from './project-tile';

/**
 * Filters run in the browser over the list the server rendered, so the ISR page itself stays
 * static and cacheable while search and category chips still react instantly.
 */
export function CatalogView({ projects, categories, unavailable, onView }: { projects: ApiProject[]; categories: ApiCategory[]; unavailable?: boolean; onView?:(id:string)=>void }) {
  const { t } = useLocale();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const slugs = useMemo(() => (categories.length ? categories.map((c) => c.slug) : [...new Set(projects.map((p) => p.category))].sort()), [categories, projects]);
  const nameOf = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? categoryLabel(slug);
  const shown = projects.filter(
    (p) => (category === 'all' || p.category === category) && `${p.title} ${p.summary} ${p.tags.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <div className="ex-page">
      {unavailable && <div className="empty">{t('The exhibitions service is not reachable right now.')}</div>}
      <div className="toolbar">
        <label className="search">
          <Search size={17} aria-hidden="true" />
          <input placeholder={t('Search projects')} aria-label={t('Search projects')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="chips" role="group" aria-label={t('Category filter')}>
        {['all', ...slugs].map((s) => (
          <button key={s} className={`chip ${category === s ? 'chosen' : ''}`} aria-pressed={category === s} onClick={() => setCategory(s)}>
            {s === 'all' ? `${t('All')} (${projects.length})` : nameOf(s)}
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="project-grid">{shown.map((p, i) => <ProjectTile key={p.id} project={p} index={i} onView={onView?()=>onView(p.id):undefined}/>)}</div>
      ) : (
        <Empty>{t('No matching projects.')}</Empty>
      )}
    </div>
  );
}
