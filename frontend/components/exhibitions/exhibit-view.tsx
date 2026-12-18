'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Empty } from '@/components/ui';
import type { ApiCategory } from '@/lib/exhibitions/types';
import { useLocale } from '@/lib/locale';

const STEPS = [
  ['Create your profile', 'Sign in as an exhibitor and tell visitors who your team is.'],
  ['Add your project', 'Title, summary, category, tags, team and your GitHub repository.'],
  ['Connect GitHub', 'Paste the webhook URL and secret into your repository. Every push appears live.'],
  ['Submit for review', 'Organizers approve it or send it back with a note.'],
  ['Go live', 'Published projects appear in the catalog and in visitors’ recommendations.'],
] as const;

export function ExhibitView({ categories, builtAt }: { categories: ApiCategory[]; builtAt: string }) {
  const { t } = useLocale();
  return (
    <div className="ex-page">
      <div className="actions">
        <Link className="btn primary" href="/workspace/exhibitions">{t('Submit project')} <ArrowUpRight size={16} /></Link>
        <Link className="btn outline" href="/projects">{t('Browse the catalog')}</Link>
      </div>
      <section className="stack">
        <h2>{t('How it works')}</h2>
        <div className="ex-steps">
          {STEPS.map(([title, text], i) => (
            <div className="ex-step" key={title}><b>0{i + 1}</b><strong>{t(title)}</strong><p>{t(text)}</p></div>
          ))}
        </div>
      </section>
      <section className="stack">
        <h2>{t('Categories')}</h2>
        {categories.length ? (
          <div className="project-grid">
            {categories.map((c) => (
              <div className="ex-step" key={c.id}><strong>{c.name}</strong>{c.description && <p>{c.description}</p>}</div>
            ))}
          </div>
        ) : (
          <Empty>{t('Categories will be announced soon.')}</Empty>
        )}
      </section>
      <p className="ex-built">{t('Built at')} {builtAt} · SSG</p>
    </div>
  );
}
