'use client';
import { Empty } from '@/components/ui';
import type { RecommendationItem } from '@/lib/exhibitions/types';
import { useLocale } from '@/lib/locale';
import { ProjectTile } from './project-tile';

export function TrendingView({ items, renderedAt, unavailable }: { items: RecommendationItem[]; renderedAt: string; unavailable: boolean }) {
  const { t } = useLocale();
  return (
    <div className="ex-page">
      {unavailable && <div className="empty">{t('The exhibitions service is not reachable right now.')}</div>}
      {items.length ? (
        <div className="project-grid">
          {items.map((item, i) => (
            <ProjectTile
              key={item.project.id}
              project={item.project}
              index={i}
              status={<span className="ex-rank">#{i + 1}</span>}
              footer={<ul className="ex-reasons">{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            />
          ))}
        </div>
      ) : (
        !unavailable && <Empty>{t('No matching projects.')}</Empty>
      )}
      <p className="ex-built">{t('Rendered on the server at')} {renderedAt} · SSR</p>
    </div>
  );
}
