'use client';
import Link from 'next/link';
import { ArrowUpRight, GitCommitHorizontal } from 'lucide-react';
import { Badge, Panel } from '@/components/ui';
import { categoryLabel, timeAgo } from '@/lib/exhibitions/config';
import type { ApiProject, RecommendationItem } from '@/lib/exhibitions/types';
import { useLocale } from '@/lib/locale';
import { ProjectArt, ProjectTile } from './project-tile';

export function ProjectDetailView({ project, similar, generatedAt }: { project: ApiProject; similar: RecommendationItem[]; generatedAt: string }) {
  const { t } = useLocale();
  const c = project.lastCommit;
  return (
    <div className="ex-page">
      <Link href="/projects" className="text-link">← {t('All projects')}</Link>
      <div className="ex-detail">
        <div className="stack">
          <ProjectArt index={project.title.length} label={categoryLabel(project.category)} />
          <div>
            <div className="eyebrow">{categoryLabel(project.category)}</div>
            <h1>{project.title}</h1>
            <p className="ex-lead">{project.summary}</p>
          </div>
          {project.description && <p>{project.description}</p>}
          <div className="ex-tags">{project.tags.map((tag) => <span key={tag} className="ex-tag"><bdi>#{tag}</bdi></span>)}</div>
        </div>
        <div className="stack">
          <Panel title="Latest commit">
            <span className={`ex-live ${project.webhookConnected ? 'on' : ''}`}><i />{project.webhookConnected ? t('Live from GitHub') : t('Not connected yet')}</span>
            {c ? (
              <div className="stack">
                <p className="ex-commit"><GitCommitHorizontal size={16} aria-hidden="true" /> “{c.message}”</p>
                <p className="meta">{c.author} · <code>{c.sha}</code> · {c.branch} · {timeAgo(c.at)}</p>
                <p className="meta">{project.pushCount} {t('pushes received')}</p>
                {c.url && <a className="text-link" href={c.url} target="_blank" rel="noreferrer">{t('View on GitHub')} <ArrowUpRight size={14} /></a>}
              </div>
            ) : (
              <p>{t('No pushes received yet.')}</p>
            )}
          </Panel>
          <Panel title="Team">
            <ul className="stack" style={{ margin: 0, paddingInlineStart: 18 }}>
              {project.teamMembers.map((m) => <li key={m.name}><strong>{m.name}</strong>{m.role ? ` · ${m.role}` : ''}</li>)}
            </ul>
            <div className="actions">
              {project.githubRepoUrl && <a className="btn outline" href={project.githubRepoUrl} target="_blank" rel="noreferrer">{t('Repository')}</a>}
              {project.demoUrl && <a className="btn primary" href={project.demoUrl} target="_blank" rel="noreferrer">{t('Live demo')}</a>}
              <Badge tone="positive">{t('Published')}</Badge>
            </div>
          </Panel>
        </div>
      </div>
      {similar.length > 0 && (
        <section className="stack">
          <h2>{t('Similar projects')}</h2>
          <div className="project-grid">
            {similar.map((s, i) => (
              <ProjectTile key={s.project.id} project={s.project} index={i} footer={<ul className="ex-reasons"><li>{s.reasons[0]}</li></ul>} />
            ))}
          </div>
        </section>
      )}
      <p className="ex-built">{t('Page generated')} {generatedAt} · ISR</p>
    </div>
  );
}
